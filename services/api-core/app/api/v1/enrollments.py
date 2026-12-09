"""Enrolamiento con certificado X.509 (§6 del doc). Endpoints públicos a
propósito — el dispositivo, en su primer boot, todavía no tiene ninguna
credencial (ni API key, ni JWT, ni cert). La única prueba de identidad acá
es el código corto de 6 dígitos que el admin lee de la pantalla física del
device — el mismo principio que un código de emparejamiento de bluetooth."""

import secrets
import string
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import PlainTextResponse
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ca import get_ca_cert_pem
from app.db import get_db
from app.maquinas import maquinas_de_pi
from app.models import Device, DeviceEnrollment
from app.models.enums import EnrollmentStatus
from app.schemas.enrollment import EnrollmentCreate, EnrollmentCreated, EnrollmentStatusOut

router = APIRouter(prefix="/enrollments", tags=["enrollments"])

ENROLLMENT_TTL_MINUTES = 15


def _generate_codigo() -> str:
    return "".join(secrets.choice(string.digits) for _ in range(6))


@router.get("/ca-cert", response_class=PlainTextResponse)
async def get_ca_cert() -> str:
    """El certificado PÚBLICO de la CA — el dispositivo lo descarga para
    poder verificar el server cert de EMQX (y viceversa, EMQX lo usa para
    verificar certs de cliente — eso se configura del lado de EMQX, no acá)."""
    return get_ca_cert_pem()


@router.post("", response_model=EnrollmentCreated, status_code=status.HTTP_201_CREATED)
async def create_enrollment(
    payload: EnrollmentCreate, db: AsyncSession = Depends(get_db)
) -> DeviceEnrollment:
    """Lo llama el dispositivo en su primer boot, con un CSR que arma con
    una clave privada generada localmente (esa clave nunca viaja — solo el
    CSR, que es información pública de por sí)."""
    codigo = None
    for _ in range(5):
        candidate = _generate_codigo()
        existing = await db.execute(
            select(DeviceEnrollment.id).where(
                DeviceEnrollment.codigo == candidate,
                DeviceEnrollment.estado == EnrollmentStatus.pendiente,
            )
        )
        if existing.scalar_one_or_none() is None:
            codigo = candidate
            break
    if codigo is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo generar un código único, reintentar",
        )

    enrollment = DeviceEnrollment(
        codigo=codigo,
        device_serial=payload.device_serial,
        csr_pem=payload.csr_pem,
        estado=EnrollmentStatus.pendiente,
        expira_at=datetime.now(UTC) + timedelta(minutes=ENROLLMENT_TTL_MINUTES),
    )
    db.add(enrollment)
    await db.commit()
    await db.refresh(enrollment)
    return enrollment


@router.get("/{enrollment_id}", response_model=EnrollmentStatusOut)
async def get_enrollment(
    enrollment_id: uuid.UUID, db: AsyncSession = Depends(get_db)
) -> EnrollmentStatusOut:
    """El dispositivo hace poll acá mientras muestra el código en pantalla.
    Cuando el estado es `emitido`, esta llamada entrega el certificado UNA
    VEZ (queda `retirado` internamente después) — "canal autenticado de una
    sola vez" tal como pide el doc."""
    enrollment = await db.get(DeviceEnrollment, enrollment_id)
    if enrollment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Enrolamiento no encontrado"
        )

    vencido = datetime.now(UTC) >= enrollment.expira_at
    if enrollment.estado == EnrollmentStatus.pendiente and vencido:
        enrollment.estado = EnrollmentStatus.expirado
        await db.commit()

    if enrollment.estado == EnrollmentStatus.emitido:
        cert_pem = enrollment.cert_pem
        empresa_id = enrollment.empresa_id
        device_id = enrollment.device_id
        enrollment.estado = EnrollmentStatus.retirado
        await db.commit()
        device = None
        if empresa_id is not None and device_id is not None:
            # Sesión sin tenant: devices tiene RLS, así que se fija la
            # empresa de este enrolamiento solo para esta lectura.
            await db.execute(
                text("SELECT set_config('app.current_empresa_id', :e, true)"),
                {"e": str(empresa_id)},
            )
            device = await db.get(Device, device_id)
        return EnrollmentStatusOut(
            id=enrollment.id,
            estado=EnrollmentStatus.emitido,
            cert_pem=cert_pem,
            ca_cert_pem=get_ca_cert_pem(),
            empresa_id=empresa_id,
            device_id=device_id,
            tipo=device.tipo if device else None,
            codigo=device.codigo if device else None,
            nombre=(device.ubicacion or device.codigo) if device else None,
            maquinas=await maquinas_de_pi(db, device) if device else None,
        )

    return EnrollmentStatusOut(id=enrollment.id, estado=enrollment.estado)
