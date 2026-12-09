"""Integración con Efí Pay (pasarela de pago del cliente final — pivot desde
Mercado Pago, ver README). A diferencia de MP, Efí Pay no tiene un checkout
100% hosteado al que simplemente redirigís con una preference ya armada:
`generate-payment` con `checkout_type: "redirect"` es lo más parecido —
genera un pago y devuelve una URL hosteada por Efí (nunca vemos datos de
tarjeta/PSE del cliente, los recolecta esa página), confirmado contra la
API real de pruebas (docs: https://efipay.co/docs/1.0/generate-transaction).

Auth: el token que se genera desde el dashboard de Efí Pay (formato
`{id}|{secret}`, mismo formato que un personal access token de Laravel
Sanctum) se usa DIRECTO como Bearer token — no hay ningún endpoint de
intercambio OAuth de por medio, confirmado probando contra la API real.

Cada EMPRESA es su propia recaudadora — no hay una cuenta de la plataforma
que cobre por todas. Todo acá recibe un `Company` con sus propias
credenciales (Company.efipay_*, client_secret/webhook_token cifrados, ver
app/core/crypto.py) en vez de leer un único set de credenciales globales.
"""

import hashlib
import hmac
from dataclasses import dataclass

import httpx

from app.config import get_settings
from app.core.crypto import decrypt_secret
from app.models import Company


def is_configured(company: Company) -> bool:
    return bool(
        company.efipay_client_id
        and company.efipay_client_secret_encrypted
        and company.efipay_office_id
    )


def _auth_header(company: Company) -> str:
    assert company.efipay_client_secret_encrypted is not None
    secret = decrypt_secret(company.efipay_client_secret_encrypted).strip()
    # El panel de Efí entrega el token completo como "id|clave": si así se
    # pegó, va tal cual (anteponerle el client_id da 401 Unauthenticated).
    if "|" in secret:
        return f"Bearer {secret}"
    return f"Bearer {company.efipay_client_id}|{secret}"


@dataclass
class RedirectPayment:
    payment_id: str
    url: str


async def create_redirect_payment(
    *,
    company: Company,
    description: str,
    precio_centavos: int,
    reference: str,
    approved_url: str,
    rejected_url: str,
    pending_url: str,
    webhook_url: str,
) -> RedirectPayment:
    """POST /api/v1/payment/generate-payment, checkout_type=redirect —
    devuelve la URL del checkout hosteado. `reference` viaja en
    advanced_options.references y vuelve intacto en el payload del webhook
    (dentro de checkout.advanced_option.references) — es lo que usamos para
    encontrar la PaymentSession correspondiente al procesar el webhook,
    ver app/api/v1/webhooks.py. `payment_id` se guarda en la sesión para
    poder consultar check_transaction_status() como respaldo del webhook
    (ver esa función)."""
    settings = get_settings()
    async with httpx.AsyncClient(base_url=settings.efipay_base_url, timeout=15) as client:
        resp = await client.post(
            "/api/v1/payment/generate-payment",
            headers={"Authorization": _auth_header(company)},
            json={
                "payment": {
                    "description": description,
                    # Efí Pay espera pesos, no centavos (confirmado en docs
                    # y probando: "amount": 20000 == $20.000 COP).
                    "amount": precio_centavos / 100,
                    "currency_type": "COP",
                    "checkout_type": "redirect",
                },
                "advanced_options": {
                    "has_comments": False,
                    "references": [reference],
                    "result_urls": {
                        "approved": approved_url,
                        "rejected": rejected_url,
                        "pending": pending_url,
                        "webhook": webhook_url,
                    },
                },
                "office": int(company.efipay_office_id or 0),
            },
        )
        resp.raise_for_status()
        data = resp.json()
        return RedirectPayment(payment_id=data["payment_id"], url=data["url"])


async def check_transaction_status(payment_id: str, company: Company) -> str | None:
    """POST /api/v1/payment/transaction-status/{payment_id} (sí, POST — un
    GET devuelve 405, confirmado probando contra la API real). Respaldo del
    webhook: sin garantía de que Efí Pay pueda llamar a nuestro webhook
    siempre, GET /checkout/{qr_token} en app/api/v1/checkout.py consulta
    esto en cada poll mientras la sesión sigue pendiente. Devuelve
    `data.status` ("Aprobada", "Transacción No Iniciada" si nunca se llegó
    a pagar, etc.) o None si la consulta falla."""
    settings = get_settings()
    async with httpx.AsyncClient(base_url=settings.efipay_base_url, timeout=10) as client:
        resp = await client.post(
            f"/api/v1/payment/transaction-status/{payment_id}",
            headers={"Authorization": _auth_header(company)},
        )
        if resp.status_code != 200:
            return None
        return resp.json().get("data", {}).get("status")


def verify_webhook_signature(
    raw_body: bytes, signature_header: str | None, company: Company
) -> bool:
    """El header `Signature` es un HMAC-SHA256 del payload, usando el token
    de webhooks DE ESA EMPRESA como key (docs: webhook-transaction). El
    caller (app/api/v1/webhooks.py) ya resolvió qué empresa es antes de
    llamar acá — mirando `reference` en el payload — porque hace falta
    saber la empresa para saber CON QUÉ token validar la firma."""
    if not signature_header or not company.efipay_webhook_token_encrypted:
        return False
    token = decrypt_secret(company.efipay_webhook_token_encrypted)
    expected = hmac.new(token.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_header)
