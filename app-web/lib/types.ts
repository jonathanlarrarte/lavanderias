export type DeviceTipo = "lavadora" | "secadora";
export type MovTipo = "recarga" | "uso" | "ajuste";

export interface Empresa {
  id: string;
  nombre: string;
}

export interface Me {
  id: string;
  nombre: string;
  email: string;
  celular: string | null;
  apartamento: string | null;
  empresa_nombre: string;
  saldo_centavos: number;
  avisar_fin_ciclo: boolean;
  recibos_email: boolean;
  // Cómo se inicia un ciclo (lo configura el admin): escaneando el QR o
  // escribiendo el código, y/o desde la lista de máquinas de la app.
  inicio_qr: boolean;
  inicio_app: boolean;
}

export interface Movimiento {
  id: string;
  tipo: MovTipo;
  monto_centavos: number;
  saldo_resultante_centavos: number;
  concepto: string;
  detalle: string | null;
  device_tipo: DeviceTipo | null;
  created_at: string;
}

export interface Wallet {
  saldo_centavos: number;
  movimientos: Movimiento[];
}

export interface Recarga {
  id: string;
  estado: "pendiente" | "aprobada" | "rechazada" | "expirada";
  monto_centavos: number;
  redirect_url: string | null;
  saldo_centavos: number;
}

export interface Plan {
  id: string;
  nombre: string;
  descripcion: string | null;
  minutos: number;
  precio_centavos: number;
  alcanza: boolean;
}

export type EstadoMaquina = "libre" | "en_uso" | "sin_conexion" | "fuera_de_servicio";

export interface Maquina {
  device_id: string;
  codigo: string;
  tipo: DeviceTipo;
  nombre: string;
  sede: string | null;
  conectada: boolean;
  disponible: boolean;
  estado: EstadoMaquina;
  estado_texto: string;
  fin_estimado_at: string | null;
  ciclo_propio: boolean;
  saldo_centavos: number;
  planes: Plan[];
  // Máquinas de la misma Pi (un solo QR). Vacío si controla una sola.
  grupo?: MaquinaGrupo[];
}

export interface MaquinaGrupo {
  device_id: string;
  codigo: string;
  tipo: DeviceTipo;
  nombre: string;
  sede: string | null;
  canal: number;
  disponible: boolean;
  estado: EstadoMaquina;
  estado_texto: string;
  fin_estimado_at: string | null;
  ciclo_propio: boolean;
  cantidad_ciclos: number;
}

export interface Ciclo {
  session_id: string;
  device_id: string;
  maquina_nombre: string;
  maquina_codigo: string | null;
  tipo: DeviceTipo;
  plan_nombre: string;
  plan_descripcion: string | null;
  minutos: number;
  precio_centavos: number;
  inicio_at: string;
  fin_estimado_at: string;
  terminado: boolean;
  saldo_centavos: number;
}

export interface Token {
  access_token: string;
  empresa_nombre: string;
}

export interface Enlace {
  nombre: string;
  email: string;
  empresa_nombre: string;
  proposito: "restablecer" | "bienvenida";
}
