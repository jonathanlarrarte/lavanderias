"""Cálculo de estadísticas por empresa — compartido entre la vista de
super-admin (app/api/v1/companies.py) y el portal self-service de cada
empresa (app/api/v1/me.py), para que las dos vean exactamente el mismo
número sin mantener la query dos veces."""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Device, PaymentSession, Transaction
from app.schemas.stats import CompanyStatsOut, DeviceSessionStats

# Mismo umbral que OFFLINE_THRESHOLD_SEG en mqtt-bridge (default 90s, ver
# services/mqtt-bridge/app/config.py) — "online" se deriva del heartbeat
# real, no de `device.estado`: el barrido de offline de mqtt-bridge SOLO
# actúa sobre estado idle/active (a propósito, no pisa maintenance/
# suspendido puestos a mano), así que un device en mantenimiento con
# heartbeat viejo se quedaba contado como "online" para siempre con la
# lógica vieja (`estado in (idle, active)`) — mismo bug ya encontrado y
# corregido del lado de panel-admin (ver lib/format.ts, isDeviceOnline).
_ONLINE_THRESHOLD_SEG = 90


async def company_stats(empresa_id: uuid.UUID | str, db: AsyncSession) -> CompanyStatsOut:
    devices_result = await db.execute(
        select(Device.id, Device.tipo, Device.ubicacion, Device.ultimo_heartbeat_at).where(
            Device.empresa_id == empresa_id
        )
    )
    devices = devices_result.all()

    sessions_result = await db.execute(
        select(PaymentSession.device_id, PaymentSession.estado, func.count())
        .where(PaymentSession.empresa_id == empresa_id)
        .group_by(PaymentSession.device_id, PaymentSession.estado)
    )
    por_device: dict[uuid.UUID, dict[str, int]] = {}
    for device_id, estado, count in sessions_result.all():
        por_device.setdefault(device_id, {})[estado.value] = count

    # Dinero real — Transaction no tiene device_id propio, sale del join
    # contra la sesión que originó cada transacción. "aprobado" (de
    # mark_session_paid) es el único estado que cuenta como ingreso real;
    # cualquier otro (hoy solo "no_aprobado", ver webhooks.py) se agrupa
    # como no exitoso, sin asumir qué texto exacto trae cada uno.
    money_result = await db.execute(
        select(
            PaymentSession.device_id,
            Transaction.estado,
            func.count(),
            func.sum(Transaction.monto_centavos),
        )
        .join(PaymentSession, Transaction.session_id == PaymentSession.id)
        .where(Transaction.empresa_id == empresa_id)
        .group_by(PaymentSession.device_id, Transaction.estado)
    )
    ingresos_por_device: dict[uuid.UUID, int] = {}
    exitosas_por_device: dict[uuid.UUID, int] = {}
    no_aprobadas_por_device: dict[uuid.UUID, int] = {}
    for device_id, tx_estado, count, monto_sum in money_result.all():
        if tx_estado == "aprobado":
            ingresos_por_device[device_id] = ingresos_por_device.get(device_id, 0) + (
                monto_sum or 0
            )
            exitosas_por_device[device_id] = exitosas_por_device.get(device_id, 0) + count
        else:
            no_aprobadas_por_device[device_id] = no_aprobadas_por_device.get(device_id, 0) + count

    umbral = datetime.now(UTC) - timedelta(seconds=_ONLINE_THRESHOLD_SEG)
    por_dispositivo = [
        DeviceSessionStats(
            device_id=device.id,
            tipo=device.tipo,
            ubicacion=device.ubicacion,
            online=device.ultimo_heartbeat_at is not None and device.ultimo_heartbeat_at >= umbral,
            total_sesiones=sum(por_device.get(device.id, {}).values()),
            sesiones_por_estado=por_device.get(device.id, {}),
            ingresos_centavos=ingresos_por_device.get(device.id, 0),
            transacciones_exitosas=exitosas_por_device.get(device.id, 0),
            transacciones_no_aprobadas=no_aprobadas_por_device.get(device.id, 0),
        )
        for device in devices
    ]

    sesiones_por_estado: dict[str, int] = {}
    for estados in por_device.values():
        for estado_str, count in estados.items():
            sesiones_por_estado[estado_str] = sesiones_por_estado.get(estado_str, 0) + count

    return CompanyStatsOut(
        devices_online=sum(1 for d in por_dispositivo if d.online),
        devices_total=len(devices),
        sesiones_total=sum(sesiones_por_estado.values()),
        sesiones_por_estado=sesiones_por_estado,
        ingresos_centavos=sum(ingresos_por_device.values()),
        transacciones_exitosas=sum(exitosas_por_device.values()),
        transacciones_no_aprobadas=sum(no_aprobadas_por_device.values()),
        por_dispositivo=por_dispositivo,
    )
