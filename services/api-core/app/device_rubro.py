"""Valida que un DeviceType dado coincida con el rubro de la empresa — una
empresa administra un solo rubro (ver CompanyRubro), así que no se puede
dar de alta, por ejemplo, una secadora en una empresa de "arcades". Usado
tanto desde el alta por super-admin (app/api/v1/companies.py) como desde
el self-service de la propia empresa (app/api/v1/me.py)."""

from fastapi import HTTPException, status

from app.models.enums import RUBRO_DEVICE_TIPOS, CompanyRubro, DeviceType


def ensure_tipo_matches_rubro(rubro: CompanyRubro, tipo: DeviceType) -> None:
    if tipo not in RUBRO_DEVICE_TIPOS[rubro]:
        tipos_validos = ", ".join(t.value for t in RUBRO_DEVICE_TIPOS[rubro])
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Esta empresa administra el rubro '{rubro.value}' — el tipo de dispositivo "
                f"tiene que ser uno de: {tipos_validos}."
            ),
        )
