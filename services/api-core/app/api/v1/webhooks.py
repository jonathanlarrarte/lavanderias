import uuid
from typing import Any

import structlog
from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app import efipay
from app.db import get_admin_db
from app.models import Company, PricingPlan, Transaction, WalletRecarga, WebhookLog
from app.models.enums import SessionStatus, WalletRecargaEstado, WebhookOrigin
from app.payment_sessions import expire_if_needed, load_session_by_reference, mark_session_paid
from app.wallet import acreditar_recarga

logger = structlog.get_logger()

router = APIRouter(prefix="/webhooks", tags=["webhooks"])


@router.post("/efipay", status_code=status.HTTP_200_OK)
async def efipay_webhook(request: Request, db: AsyncSession = Depends(get_admin_db)) -> dict:
    """Sin auth de sesión — la autenticidad se valida con el header
    `Signature` (HMAC-SHA256 del body, key = el webhook token DE LA EMPRESA
    dueña de la sesión, ver app/efipay.py). Como cada empresa tiene su
    propio token, hace falta saber DE QUÉ empresa es el webhook antes de
    poder validar la firma — por eso acá se resuelve la sesión (vía
    `reference`) primero, y la firma recién después, al revés que cuando
    había un único token global. Se loguea TODO lo que llega, válido o no
    (WebhookLog no tiene empresa_id justamente por esto — no se sabe de
    quién es hasta encontrar la sesión), antes de decidir si se actúa.

    Siempre responde 200 salvo error interno — Efí Pay reintenta con
    cualquier otra cosa (10s, después 100s, después nada más) y no hay
    nada que ganar reintentando un payload sin referencia reconocible o
    con firma inválida."""
    raw_body = await request.body()
    signature = request.headers.get("Signature")

    try:
        payload = await request.json()
    except Exception:
        payload = {"_error": "body no es JSON válido", "_raw_len": len(raw_body)}

    transaction = payload.get("transaction", {})
    checkout = payload.get("checkout", {})
    references = checkout.get("advanced_option", {}).get("references") or []
    reference = references[0] if references else None
    estado_efipay = transaction.get("status")

    if reference and reference.startswith("rec_"):
        return await _webhook_recarga(db, payload, raw_body, signature, reference, estado_efipay)

    session = await load_session_by_reference(reference, db) if reference else None
    company = await db.get(Company, session.empresa_id) if session else None
    firma_valida = (
        company is not None and efipay.verify_webhook_signature(raw_body, signature, company)
    )

    db.add(
        WebhookLog(
            origen=WebhookOrigin.efipay_cliente_final,
            payload_raw=payload,
            firma_valida=firma_valida,
        )
    )
    await db.flush()

    if reference is None:
        logger.warning("efipay_webhook_sin_referencia", estado=estado_efipay)
        await db.commit()
        return {"ok": False, "reason": "sin_referencia"}

    if session is None:
        logger.warning("efipay_webhook_sesion_no_encontrada", reference=reference)
        await db.commit()
        return {"ok": False, "reason": "sesion_no_encontrada"}

    if not firma_valida:
        logger.warning("efipay_webhook_firma_invalida", session_id=str(session.id))
        await db.commit()
        return {"ok": False, "reason": "firma_invalida"}

    await expire_if_needed(session, db)

    # "Aprobada" es el único valor confirmado contra la doc real (ver
    # README) — la sesión en sí sigue pendiente hasta un webhook que sí
    # diga aprobada, o hasta que expire sola (así el cliente puede
    # reintentar el pago desde la misma página aunque un intento anterior
    # haya fallado).
    if estado_efipay == "Aprobada" and session.estado == SessionStatus.pendiente:
        await mark_session_paid(
            session,
            db,
            referencia_externa=str(transaction.get("transaction_id", reference)),
            webhook_payload=payload,
        )
        logger.info("efipay_webhook_pago_confirmado", session_id=str(session.id))
    elif estado_efipay and estado_efipay != "Aprobada":
        # Registro honesto de un intento NO exitoso, para que la empresa lo
        # vea en sus estadísticas — sin tocar `session.estado` (sigue
        # pendiente). Nunca se confirmó contra un rechazo real de Efí Pay
        # qué valor exacto manda acá (solo "Aprobada" está confirmado), así
        # que se guarda el texto tal cual vino en vez de asumir que dice
        # "Rechazada" — ver README.
        plan = await db.get(PricingPlan, session.pricing_plan_id)
        db.add(
            Transaction(
                empresa_id=session.empresa_id,
                session_id=session.id,
                monto_centavos=plan.precio_centavos if plan else 0,
                estado="no_aprobado",
                # Un mismo qr_token puede reintentarse varias veces — cada
                # intento no aprobado necesita una referencia única propia
                # (a diferencia del camino "Aprobada" de arriba, que solo
                # puede pasar una vez por sesión gracias al chequeo de
                # estado == pendiente).
                referencia_externa=str(
                    transaction.get("transaction_id") or f"no-aprobado-{uuid.uuid4().hex[:12]}"
                ),
                webhook_payload={**payload, "_estado_efipay_crudo": estado_efipay},
            )
        )
        try:
            await db.flush()
        except IntegrityError:
            # Efí Pay puede reentregar el mismo webhook más de una vez
            # (semántica "al menos una vez") — si `transaction_id` ya
            # generó una Transaction antes, el unique de
            # referencia_externa lo frena acá en vez de 500-ear. El
            # rollback también descarta el WebhookLog de ESTA entrega
            # puntual (ya quedó registrada la primera vez), aceptable
            # tratándose de un duplicado.
            await db.rollback()
            logger.info("efipay_webhook_no_aprobado_duplicado", session_id=str(session.id))
            return {"ok": True, "reason": "duplicado"}
        logger.info(
            "efipay_webhook_no_aprobado", session_id=str(session.id), estado_efipay=estado_efipay
        )

    await db.commit()
    return {"ok": True}


async def _webhook_recarga(
    db: AsyncSession,
    payload: dict[str, Any],
    raw_body: bytes,
    signature: str | None,
    reference: str,
    estado_efipay: str | None,
) -> dict[str, Any]:
    """Recarga de wallet (referencia "rec_..."). Mismo orden que las
    sesiones: buscar la recarga → su empresa → validar la firma con el
    token de ESA empresa → loguear → actuar. Acreditar es idempotente."""
    result = await db.execute(select(WalletRecarga).where(WalletRecarga.referencia == reference))
    recarga = result.scalar_one_or_none()
    company = await db.get(Company, recarga.empresa_id) if recarga else None
    firma_valida = (
        company is not None and efipay.verify_webhook_signature(raw_body, signature, company)
    )
    db.add(
        WebhookLog(
            origen=WebhookOrigin.efipay_cliente_final,
            payload_raw=payload,
            firma_valida=firma_valida,
        )
    )
    await db.flush()
    if recarga is None:
        logger.warning("efipay_webhook_recarga_no_encontrada", reference=reference)
        await db.commit()
        return {"ok": False, "reason": "recarga_no_encontrada"}
    if not firma_valida:
        logger.warning("efipay_webhook_recarga_firma_invalida", recarga_id=str(recarga.id))
        await db.commit()
        return {"ok": False, "reason": "firma_invalida"}
    if estado_efipay == "Aprobada":
        acreditada = await acreditar_recarga(db, recarga.id, metodo="Efí Pay")
        logger.info(
            "efipay_webhook_recarga_aprobada", recarga_id=str(recarga.id), acreditada=acreditada
        )
    elif estado_efipay and recarga.estado == WalletRecargaEstado.pendiente:
        # Igual que las sesiones: un rechazo no cierra la recarga (Efí Pay
        # deja reintentar desde la misma página); solo se loguea.
        logger.info(
            "efipay_webhook_recarga_no_aprobada",
            recarga_id=str(recarga.id),
            estado_efipay=estado_efipay,
        )
    await db.commit()
    return {"ok": True}
