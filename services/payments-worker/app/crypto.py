"""Copia mínima de api-core/app/core/crypto.py — descifra
companies.efipay_client_secret_encrypted para poder llamar a la API de Efí
Pay con las credenciales reales de la empresa. Misma key (APP_ENCRYPTION_KEY,
del .env compartido), mismo algoritmo (Fernet) — tiene que coincidir exacto
con lo que usó api-core para cifrar, si no `decrypt_secret` tira InvalidToken."""

from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken

from app.config import settings


@lru_cache
def _fernet() -> Fernet:
    if not settings.app_encryption_key:
        raise RuntimeError("APP_ENCRYPTION_KEY no está configurada")
    return Fernet(settings.app_encryption_key.encode())


def decrypt_secret(ciphertext: str) -> str:
    try:
        return _fernet().decrypt(ciphertext.encode()).decode()
    except InvalidToken as exc:
        raise ValueError("No se pudo descifrar el secreto — ¿cambió APP_ENCRYPTION_KEY?") from exc
