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
    """SpinPay es solo lavanderías: cada Device (canal de relé) controla una
    lavadora o una secadora — ver docs/lavanderia-qr-spec.md §2."""

    lavadora = "lavadora"
    secadora = "secadora"


class DeviceStatus(enum.StrEnum):
    idle = "idle"
    active = "active"
    offline = "offline"
    maintenance = "maintenance"
    suspendido = "suspendido"


class PricingModalidad(enum.StrEnum):
    """Solo "tiempo": el relé queda activo los minutos del ciclo elegido.
    ("intentos" era el pulso de crédito de las máquinas de garra.)"""

    tiempo = "tiempo"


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


class EndUserEstado(enum.StrEnum):
    """Arrendatario de la PWA. Se registra solo y queda `pendiente` hasta
    que un admin de su empresa lo aprueba; solo `aprobado` puede loguearse."""

    pendiente = "pendiente"
    aprobado = "aprobado"
    rechazado = "rechazado"
    suspendido = "suspendido"


class WalletRecargaEstado(enum.StrEnum):
    pendiente = "pendiente"
    aprobada = "aprobada"
    rechazada = "rechazada"
    expirada = "expirada"


class WalletMovimientoTipo(enum.StrEnum):
    recarga = "recarga"  # +, pago aprobado en Efí Pay
    uso = "uso"  # -, ciclo de máquina pagado con la wallet
    ajuste = "ajuste"  # +/-, manual de un admin de la empresa, con motivo
