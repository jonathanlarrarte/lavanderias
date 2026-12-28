"""Máquinas de una Raspberry Pi: el device enrolado (canal 1) y, si se
agregó, la segunda máquina (canal 2, `principal_id` = la Pi). Ver
alembic 0017."""

import uuid
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.billing_helpers import ensure_device_license
from app.models import Device
from app.models.enums import DeviceStatus
from app.mqtt_outbound import publish_outbound


def _info(device: Device) -> dict[str, Any]:
    return {
        "canal": device.canal,
        "device_id": str(device.id),
        "tipo": getattr(device.tipo, "value", device.tipo),
        "codigo": device.codigo,
        "nombre": device.ubicacion or device.codigo,
        "sede": device.sede,
    }


async def principal_de(db: AsyncSession, device: Device) -> Device:
    if device.principal_id is None:
        return device
    principal = await db.get(Device, device.principal_id)
    return principal or device


async def maquinas_de_pi(
    db: AsyncSession, principal: Device, sin: uuid.UUID | None = None
) -> list[dict[str, Any]]:
    segunda = await db.scalar(select(Device).where(Device.principal_id == principal.id))
    if segunda is not None and segunda.id == sin:
        segunda = None
    return [_info(principal)] + ([_info(segunda)] if segunda else [])


async def config_pi(
    db: AsyncSession, device: Device, sin: uuid.UUID | None = None
) -> dict[str, Any]:
    """Arma el comando `config` (lista actual de máquinas por canal) para la
    Pi de `device`. Se arma ANTES del commit: el bypass/tenant de RLS es
    `set_config(..., is_local=true)` y se pierde al cerrar la transacción,
    así que después del commit la segunda máquina ya no se ve. `sin` excluye
    una máquina que se está borrando en la misma transacción."""
    principal = await principal_de(db, device)
    return {
        "empresa_id": str(principal.empresa_id),
        "device_id": str(principal.id),
        "topic_suffix": "commands",
        "payload": {"accion": "config", "maquinas": await maquinas_de_pi(db, principal, sin)},
    }


async def enviar_config(config: dict[str, Any]) -> None:
    """Publica (después del commit) lo que armó config_pi, para que la
    pantalla y los relés de la Pi se ajusten sin re-enrolar."""
    await publish_outbound(**config)


async def agregar_segunda(
    db: AsyncSession, principal_id: uuid.UUID | str, tipo: Any, ubicacion: str | None
) -> Device:
    principal = await db.get(Device, principal_id)
    if principal is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado"
        )
    if principal.principal_id is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Esta ya es la segunda máquina de un dispositivo",
        )
    existente = await db.scalar(select(Device.id).where(Device.principal_id == principal.id))
    if existente is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este dispositivo ya tiene dos máquinas (el relé tiene 2 canales)",
        )
    segunda = Device(
        empresa_id=principal.empresa_id,
        tipo=tipo,
        ubicacion=ubicacion,
        principal_id=principal.id,
        canal=2,
        sede=principal.sede,
        # Hereda la conectividad de la Pi hasta el próximo heartbeat.
        ultimo_heartbeat_at=principal.ultimo_heartbeat_at,
        estado=DeviceStatus.offline
        if principal.estado == DeviceStatus.offline
        else DeviceStatus.idle,
    )
    db.add(segunda)
    await db.flush()
    await ensure_device_license(db, principal.empresa_id, segunda.id)
    await db.refresh(segunda)
    return segunda


async def avisar_config(db: AsyncSession, device: Device, sin: uuid.UUID | None = None) -> None:
    """Arma y publica en la misma transacción (para endpoints donde el
    commit lo hace la dependencia al salir, como los de /me)."""
    await enviar_config(await config_pi(db, device, sin))


def limpiar_sede(sede: str | None) -> str | None:
    """Espacios de más fuera; vacío = sin sede."""
    sede = " ".join((sede or "").split())
    return sede or None


async def poner_sede(db: AsyncSession, device: Device, sede: str | None) -> list[Device]:
    """La sede va por Pi: se aplica a la principal y a su segunda máquina."""
    principal = await principal_de(db, device)
    maquinas = [principal] + list(
        (await db.execute(select(Device).where(Device.principal_id == principal.id))).scalars().all()
    )
    for m in maquinas:
        m.sede = limpiar_sede(sede)
    return maquinas
