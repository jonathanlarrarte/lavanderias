"""Subset mínimo de api-core/app/efipay.py — esta tarea solo necesita
CONSULTAR el estado de un pago ya creado (`check_transaction_status`), no
generar uno nuevo. Mismas credenciales por empresa (nunca una cuenta de la
plataforma), ver companies.efipay_*."""

from typing import Any

import httpx

from app.config import settings
from app.crypto import decrypt_secret


def _auth_header(client_id: str, client_secret_encrypted: str) -> str:
    secret = decrypt_secret(client_secret_encrypted).strip()
    # Token completo "id|clave" tal como lo da Efí: va sin anteponer nada.
    if "|" in secret:
        return f"Bearer {secret}"
    return f"Bearer {client_id}|{secret}"


async def check_transaction_status(
    payment_id: str, *, efipay_client_id: str, efipay_client_secret_encrypted: str
) -> str | None:
    """POST /api/v1/payment/transaction-status/{payment_id} — devuelve
    `data.status` ("Aprobada", etc.) o None si la consulta falla. Mismo
    endpoint que usa el polling de GET /checkout/{qr_token} en api-core;
    acá se llama desde un cron en vez de desde el navegador del cliente,
    para no depender de que la pestaña del checkout siga abierta."""
    headers = {"Authorization": _auth_header(efipay_client_id, efipay_client_secret_encrypted)}
    async with httpx.AsyncClient(base_url=settings.efipay_base_url, timeout=10) as client:
        try:
            resp = await client.post(
                f"/api/v1/payment/transaction-status/{payment_id}", headers=headers
            )
        except httpx.HTTPError:
            return None
        if resp.status_code != 200:
            return None
        data: dict[str, Any] = resp.json()
        status = data.get("data", {}).get("status")
        return status if isinstance(status, str) else None
