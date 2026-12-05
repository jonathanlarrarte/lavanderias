import enum


class CompanyAmbiente(enum.StrEnum):
    """Separa empresas de prueba/producción (§ ambientes) — hoy solo afecta
    cómo se marca el checkout mock de pagos (ver POST /sessions); pensado
    para elegir credenciales de sandbox vs producción de Mercado Pago
    cuando exista OAuth Connect real."""

    prueba = "prueba"
    produccion = "produccion"


class UserRole(enum.StrEnum):
    super_admin = "super_admin"
    empresa_admin = "empresa_admin"
    operador = "operador"


class DeviceType(enum.StrEnum):
    masajes = "masajes"
    garra = "garra"
    # Primer rubro con UI propia (ver panel-admin, DeviceVisualCard) además
    # de la genérica — "lavadoras y secadoras" del cliente nuevo. Separados
    # en vez de un único "lavanderia": son máquinas físicas distintas, con
    # tiempos de ciclo distintos, y conviene poder darlas de alta una por
    # una igual que cualquier otro device.
    lavadora = "lavadora"
    secadora = "secadora"
    otro = "otro"


class CompanyRubro(enum.StrEnum):
    """Una empresa administra UN solo rubro — no se mezclan tipos de
    dispositivo dentro de la misma empresa (decisión del negocio: cada
    rubro tiene su propia UI en el portal self-service, ver
    DeviceVisualCard en panel-admin, y mezclar tipos no tiene sentido real
    para un cliente — una lavandería no tiene máquinas de garra). Se elige
    al dar de alta la empresa (ver CompanyCreate) y determina qué
    DeviceType se puede dar de alta en ella (ver RUBRO_DEVICE_TIPOS)."""

    lavanderia = "lavanderia"
    arcades = "arcades"
    masajes = "masajes"
    otro = "otro"


# Qué DeviceType puede tener cada rubro — "lavanderia" es el único con más
# de uno (lavadora y secadora son máquinas físicas distintas pero el mismo
# negocio). Agregar un rubro nuevo es: sumar su CompanyRubro arriba y su
# entrada acá; el resto (validación en companies.py/me.py, UI en
# panel-admin) lo lee de este mapa, no hay que tocarlo de nuevo.
RUBRO_DEVICE_TIPOS: dict[CompanyRubro, tuple[DeviceType, ...]] = {
    CompanyRubro.lavanderia: (DeviceType.lavadora, DeviceType.secadora),
    CompanyRubro.arcades: (DeviceType.garra,),
    CompanyRubro.masajes: (DeviceType.masajes,),
    CompanyRubro.otro: (DeviceType.otro,),
}


class DeviceStatus(enum.StrEnum):
    idle = "idle"
    active = "active"
    offline = "offline"
    maintenance = "maintenance"
    suspendido = "suspendido"


class PricingModalidad(enum.StrEnum):
    tiempo = "tiempo"
    intentos = "intentos"


class SessionStatus(enum.StrEnum):
    pendiente = "pendiente"
    pagado = "pagado"
    expirado = "expirado"
    activo = "activo"
    completado = "completado"


class UsageEventType(enum.StrEnum):
    activacion = "activacion"
    pulso = "pulso"
    error = "error"


class WebhookOrigin(enum.StrEnum):
    mercadopago_cliente_final = "mercadopago_cliente_final"
    efipay_cliente_final = "efipay_cliente_final"


class SubscriptionStatus(enum.StrEnum):
    activa = "activa"
    suspendida = "suspendida"
    cancelada = "cancelada"


class LicenseStatus(enum.StrEnum):
    activo = "activo"
    suspendido = "suspendido"


class HardwareOrderType(enum.StrEnum):
    venta = "venta"
    alquiler = "alquiler"


class HardwareOrderStatus(enum.StrEnum):
    pendiente = "pendiente"
    pagado = "pagado"
    entregado = "entregado"


class InvoiceStatus(enum.StrEnum):
    pendiente = "pendiente"
    pagada = "pagada"
    vencida = "vencida"


class EnrollmentStatus(enum.StrEnum):
    pendiente = "pendiente"  # device creó la solicitud, esperando que un admin ingrese el código
    vinculado = "vinculado"  # admin ingresó el código — ya sabemos la empresa, falta firmar
    emitido = "emitido"  # cert ya firmado, esperando que el device lo retire
    retirado = "retirado"  # device ya se lo llevó — no se vuelve a servir
    expirado = "expirado"
