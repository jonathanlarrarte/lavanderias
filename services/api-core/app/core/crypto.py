"""Cifrado a nivel de aplicación para credenciales de terceros que la
plataforma necesita poder DESCIFRAR después (a diferencia de una API key
propia, que solo se hashea — ver ApiKey.key_hash). Caso de uso: cada
empresa tiene su propia cuenta de Efí Pay (son ellas las recaudadoras, no
la plataforma — ver Company.efipay_*), así que el client_secret/webhook
token de cada una vive cifrado en la misma fila de `companies`, y se
descifra solo al momento de llamar a la API de Efí Pay o validar un
webhook entrante.

Fernet (AES-128-CBC + HMAC-SHA256, del propio paquete `cryptography`) en
vez de algo casero: ya es una dependencia transitiva del proyecto (via
python-jose[cryptography]) y no requiere manejar IV/padding a mano.
"""

from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken

from app.config import get_settings


@lru_cache
def _fernet() -> Fernet:
    key = get_settings().app_encryption_key
    if not key:
        raise RuntimeError(
            "APP_ENCRYPTION_KEY no está configurada — hace falta para cifrar/descifrar "
            "credenciales de empresa (ej. Efí Pay). Generar una con "
            "`python -c \"from cryptography.fernet import Fernet; "
            'print(Fernet.generate_key().decode())"`'
        )
    return Fernet(key.encode())


def encrypt_secret(plaintext: str) -> str:
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt_secret(ciphertext: str) -> str:
    try:
        return _fernet().decrypt(ciphertext.encode()).decode()
    except InvalidToken as exc:
        # Casi siempre significa que APP_ENCRYPTION_KEY cambió después de
        # cifrar esto — no hay forma de recuperar el valor original sin la
        # key vieja.
        raise ValueError("No se pudo descifrar el secreto — ¿cambió APP_ENCRYPTION_KEY?") from exc
