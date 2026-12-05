"""CA propia de la plataforma (§6 del doc) — firma los certificados cliente
X.509 que usan los dispositivos para mTLS contra EMQX. Nunca genera la clave
privada del dispositivo: eso lo hace el device localmente, acá solo se firma
su CSR.

La clave privada de la CA vive en un volumen Docker aparte (`ca_data`, ver
docker-compose.yml), nunca en el repo ni en un bind-mount del código.
"""

import datetime
import ipaddress
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID

from app.config import get_settings

CA_COMMON_NAME = "Plataforma QR — CA de dispositivos"
CA_VALIDITY_DAYS = 3650
DEVICE_CERT_VALIDITY_DAYS = 365
EMQX_SERVER_COMMON_NAME = "emqx"
EMQX_CERT_VALIDITY_DAYS = 3650


def _ca_dir() -> Path:
    path = Path(get_settings().ca_data_dir)
    path.mkdir(parents=True, exist_ok=True)
    return path


def _ca_key_path() -> Path:
    return _ca_dir() / "ca-key.pem"


def _ca_cert_path() -> Path:
    return _ca_dir() / "ca-cert.pem"


def _emqx_key_path() -> Path:
    return _ca_dir() / "emqx-key.pem"


def _emqx_cert_path() -> Path:
    return _ca_dir() / "emqx-cert.pem"


def ensure_ca() -> tuple[rsa.RSAPrivateKey, x509.Certificate]:
    """Genera la CA la primera vez que hace falta; después solo la carga
    del disco. Idempotente — seguro de llamar en cada arranque."""
    key_path, cert_path = _ca_key_path(), _ca_cert_path()

    if key_path.exists() and cert_path.exists():
        key = serialization.load_pem_private_key(key_path.read_bytes(), password=None)
        assert isinstance(key, rsa.RSAPrivateKey)
        cert = x509.load_pem_x509_certificate(cert_path.read_bytes())
        return key, cert

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    subject = issuer = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, CA_COMMON_NAME)])
    now = datetime.datetime.now(datetime.UTC)

    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now)
        .not_valid_after(now + datetime.timedelta(days=CA_VALIDITY_DAYS))
        .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
        .add_extension(
            x509.KeyUsage(
                digital_signature=True,
                key_cert_sign=True,
                crl_sign=True,
                content_commitment=False,
                key_encipherment=False,
                data_encipherment=False,
                key_agreement=False,
                encipher_only=False,
                decipher_only=False,
            ),
            critical=True,
        )
        .sign(key, hashes.SHA256())
    )

    # 0600: la clave privada de la CA es el secreto más sensible de todo el
    # sistema — quien la tenga puede emitir un certificado de dispositivo
    # válido para cualquier empresa.
    key_path.write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    key_path.chmod(0o600)
    cert_path.write_bytes(cert.public_bytes(serialization.Encoding.PEM))

    return key, cert


def get_ca_cert_pem() -> str:
    """El certificado PÚBLICO de la CA — esto sí se distribuye: EMQX lo usa
    para verificar certificados de dispositivo, y los devices lo pueden usar
    para verificar el server cert del broker."""
    _, cert = ensure_ca()
    return cert.public_bytes(serialization.Encoding.PEM).decode()


def _emqx_san_entries() -> list[x509.GeneralName]:
    """"emqx"/"localhost" alcanzan para tráfico DENTRO del docker network
    (mqtt-bridge, el simulador), pero un device real (la Pi) conecta por la
    IP pública del VPS — sin esa IP en el SAN, la verificación TLS del
    cliente falla con "IP address mismatch", aunque el handshake contra
    "emqx"/"localhost" ande perfecto (encontrado de verdad: curl/openssl
    contra el VPS andaban bien, pero la Pi fallaba). `EMQX_PUBLIC_HOST`
    acepta una lista separada por comas (ej. IP vieja + dominio nuevo, para
    no romper devices ya enrolados mientras se migra) — cada valor se
    agrega como IPAddress SAN si parsea como IP, si no como DNSName."""
    entries: list[x509.GeneralName] = [x509.DNSName("emqx"), x509.DNSName("localhost")]
    hosts = [h.strip() for h in get_settings().emqx_public_host.split(",") if h.strip()]
    for host in hosts:
        if host in ("emqx", "localhost"):
            continue
        try:
            entries.append(x509.IPAddress(ipaddress.ip_address(host)))
        except ValueError:
            entries.append(x509.DNSName(host))
    return entries


def ensure_emqx_server_cert() -> None:
    """Certificado de SERVIDOR para el listener TLS/mTLS de EMQX (§6),
    firmado por la misma CA que emite los certs de cliente de los
    dispositivos — así ambos lados verifican contra un único `ca-cert.pem`.
    Idempotente; pensado para correr una vez en el arranque, antes de que
    EMQX levante su listener SSL (ver el servicio `ca-bootstrap` en
    docker-compose.yml)."""
    if _emqx_cert_path().exists() and _emqx_key_path().exists():
        return

    ca_key, ca_cert = ensure_ca()
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    now = datetime.datetime.now(datetime.UTC)

    cert = (
        x509.CertificateBuilder()
        .subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, EMQX_SERVER_COMMON_NAME)]))
        .issuer_name(ca_cert.subject)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now)
        .not_valid_after(now + datetime.timedelta(days=EMQX_CERT_VALIDITY_DAYS))
        .add_extension(
            x509.SubjectAlternativeName(_emqx_san_entries()),
            critical=False,
        )
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(
            x509.KeyUsage(
                digital_signature=True,
                key_encipherment=True,
                content_commitment=False,
                data_encipherment=False,
                key_agreement=False,
                key_cert_sign=False,
                crl_sign=False,
                encipher_only=False,
                decipher_only=False,
            ),
            critical=True,
        )
        .add_extension(
            x509.ExtendedKeyUsage([x509.oid.ExtendedKeyUsageOID.SERVER_AUTH]), critical=False
        )
        .sign(ca_key, hashes.SHA256())
    )

    _emqx_key_path().write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    # 0644, no 0600 como la clave de la CA: el proceso de EMQX corre con otro
    # UID dentro de su propio container y necesita poder leerla desde el
    # volumen compartido. Es la clave de un cert de servidor, no la de la CA.
    _emqx_key_path().chmod(0o644)
    _emqx_cert_path().write_bytes(cert.public_bytes(serialization.Encoding.PEM))


def sign_device_csr(csr_pem: str, *, device_id: str) -> str:
    """Firma el CSR que mandó el dispositivo (su clave privada nunca sale de
    ahí) y devuelve el certificado cliente en PEM. El CN del cert es el
    device_id — EMQX puede usarlo para ACLs por certificado más adelante."""
    ca_key, ca_cert = ensure_ca()
    csr = x509.load_pem_x509_csr(csr_pem.encode())

    if not csr.is_signature_valid:
        raise ValueError("CSR con firma inválida")

    now = datetime.datetime.now(datetime.UTC)
    cert = (
        x509.CertificateBuilder()
        .subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, device_id)]))
        .issuer_name(ca_cert.subject)
        .public_key(csr.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now)
        .not_valid_after(now + datetime.timedelta(days=DEVICE_CERT_VALIDITY_DAYS))
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(
            x509.KeyUsage(
                digital_signature=True,
                key_encipherment=True,
                content_commitment=False,
                data_encipherment=False,
                key_agreement=False,
                key_cert_sign=False,
                crl_sign=False,
                encipher_only=False,
                decipher_only=False,
            ),
            critical=True,
        )
        .add_extension(
            x509.ExtendedKeyUsage([x509.oid.ExtendedKeyUsageOID.CLIENT_AUTH]), critical=False
        )
        .sign(ca_key, hashes.SHA256())
    )

    return cert.public_bytes(serialization.Encoding.PEM).decode()
