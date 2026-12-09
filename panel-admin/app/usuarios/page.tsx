"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { AdmShell } from "@/components/AdmShell";
import { AuthGuard } from "@/components/AuthGuard";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { api, ApiError, downloadFile } from "@/lib/api";
import { getUserClaims } from "@/lib/auth";
import { formatCentavos, formatDateTime } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import type { EndUser, EndUserEstado, WalletMovimiento } from "@/lib/types";

const ESTADO_LABEL: Record<EndUserEstado, string> = {
  pendiente: "Pendiente",
  aprobado: "Aprobado",
  rechazado: "Rechazado",
  suspendido: "Suspendido",
};
const ESTADO_BADGE: Record<EndUserEstado, string> = {
  pendiente: "bd-w",
  aprobado: "bd-ok",
  rechazado: "bd-e",
  suspendido: "bd-o",
};
const FILTROS: { value: EndUserEstado | "todos"; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "pendiente", label: "Pendientes" },
  { value: "aprobado", label: "Aprobados" },
  { value: "suspendido", label: "Suspendidos" },
];

function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function errorText(err: unknown): string {
  return err instanceof ApiError ? err.message : "Ocurrió un error, intenta de nuevo.";
}

/** Parsea "$20.000", "20000" o "-5.000" (pesos) a centavos. */
function pesosACentavos(texto: string): number | null {
  const limpio = texto.replace(/[^\d-]/g, "");
  if (!limpio || limpio === "-") return null;
  const n = Number.parseInt(limpio, 10);
  return Number.isFinite(n) ? n * 100 : null;
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const [theme] = useTheme();
  return (
    <div className="adm" data-theme={theme}>
      <div className="stage" style={{ position: "fixed", inset: 0, zIndex: 50 }} onClick={onClose}>
        <div className="modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
          <h2 style={{ fontSize: 20, fontWeight: 700 }}>{title}</h2>
          {children}
        </div>
      </div>
    </div>
  );
}

function MovimientoMonto({ m }: { m: WalletMovimiento }) {
  const positivo = m.monto_centavos > 0;
  return (
    <span className="strong" style={{ color: positivo ? "var(--ok)" : undefined, whiteSpace: "nowrap" }}>
      {positivo ? "+" : "−"}
      {formatCentavos(Math.abs(m.monto_centavos))}
    </span>
  );
}

// ---------------------------------------------------------------- modales

function AjusteModal({ user, onClose }: { user: EndUser; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [modo, setModo] = useState<"sumar" | "restar">("sumar");
  const [monto, setMonto] = useState("");
  const [motivo, setMotivo] = useState("");
  const centavos = pesosACentavos(monto);
  const firmado = centavos === null ? null : modo === "sumar" ? Math.abs(centavos) : -Math.abs(centavos);
  const resultante = firmado === null ? null : user.saldo_centavos + firmado;

  const mutation = useMutation({
    mutationFn: () => api.adjustEndUserBalance(user.id, firmado ?? 0, motivo.trim()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["end-users"] });
      onClose();
    },
  });

  return (
    <Modal title={`Ajustar saldo · ${user.nombre}`} onClose={onClose}>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="stack"
        style={{ gap: 14, marginTop: 14 }}
      >
        <div className="seg" role="group" aria-label="Tipo de ajuste">
          <button type="button" className={modo === "sumar" ? "on" : ""} onClick={() => setModo("sumar")}>
            Agregar saldo
          </button>
          <button type="button" className={modo === "restar" ? "on" : ""} onClick={() => setModo("restar")}>
            Descontar
          </button>
        </div>
        <div className="fld">
          <label className="lbl" htmlFor="aj-monto">
            Monto (COP)
          </label>
          <input
            id="aj-monto"
            className="inp"
            inputMode="numeric"
            autoFocus
            placeholder="20.000"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            required
          />
        </div>
        <div className="fld">
          <label className="lbl" htmlFor="aj-motivo">
            Motivo (lo verá el usuario en su historial)
          </label>
          <input
            id="aj-motivo"
            className="inp"
            placeholder="Recarga en efectivo · Compensación ciclo cortado"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            minLength={5}
            maxLength={255}
            required
          />
        </div>
        <p className="hint">
          Saldo actual {formatCentavos(user.saldo_centavos)}
          {resultante !== null && (
            <>
              {" → "}
              <strong style={{ color: resultante < 0 ? "var(--err)" : undefined }}>
                {formatCentavos(resultante)}
              </strong>
            </>
          )}
        </p>
        {mutation.isError && <div className="al al-e">{errorText(mutation.error)}</div>}
        <div className="row" style={{ justifyContent: "flex-end", gap: 10 }}>
          <button type="button" className="btn btn-g" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn-p"
            disabled={mutation.isPending || !firmado || (resultante ?? 0) < 0 || motivo.trim().length < 5}
          >
            {mutation.isPending ? "Guardando..." : "Confirmar ajuste"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function UsuarioFormModal({ user, onClose }: { user?: EndUser; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [nombre, setNombre] = useState(user?.nombre ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [celular, setCelular] = useState(user?.celular ?? "");
  const [apartamento, setApartamento] = useState(user?.apartamento ?? "");
  const [temporal, setTemporal] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        nombre: nombre.trim(),
        email: email.trim(),
        celular: celular.trim() || null,
        apartamento: apartamento.trim() || null,
      };
      if (user) {
        await api.updateEndUser(user.id, payload);
        return null;
      }
      return (await api.createEndUser(payload)).password_temporal;
    },
    onSuccess: (pw) => {
      queryClient.invalidateQueries({ queryKey: ["end-users"] });
      if (pw) setTemporal(pw);
      else onClose();
    },
  });

  if (temporal) {
    return (
      <Modal title="Usuario creado" onClose={onClose}>
        <p className="muted" style={{ marginTop: 8 }}>
          Comparte esta contraseña temporal con {nombre}. No se vuelve a mostrar; puede cambiarla
          desde su perfil en la app.
        </p>
        <div className="code" style={{ padding: "12px 14px", marginTop: 12 }}>
          {temporal}
        </div>
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
          <button type="button" className="btn btn-p" onClick={onClose}>
            Listo
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={user ? "Editar usuario" : "Nuevo usuario"} onClose={onClose}>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="stack"
        style={{ gap: 14, marginTop: 14 }}
      >
        <div className="fld">
          <label className="lbl" htmlFor="u-nombre">
            Nombre completo
          </label>
          <input id="u-nombre" className="inp" value={nombre} onChange={(e) => setNombre(e.target.value)} required minLength={2} />
        </div>
        <div className="fld">
          <label className="lbl" htmlFor="u-email">
            Email
          </label>
          <input id="u-email" className="inp" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="row" style={{ gap: 12 }}>
          <div className="fld grow">
            <label className="lbl" htmlFor="u-cel">
              Celular
            </label>
            <input id="u-cel" className="inp" inputMode="tel" value={celular} onChange={(e) => setCelular(e.target.value)} />
          </div>
          <div className="fld grow">
            <label className="lbl" htmlFor="u-apto">
              Apartamento
            </label>
            <input id="u-apto" className="inp" placeholder="Torre 2 · Apto 704" value={apartamento} onChange={(e) => setApartamento(e.target.value)} />
          </div>
        </div>
        {!user && <p className="hint">La cuenta queda aprobada y se genera una contraseña temporal.</p>}
        {mutation.isError && <div className="al al-e">{errorText(mutation.error)}</div>}
        <div className="row" style={{ justifyContent: "flex-end", gap: 10 }}>
          <button type="button" className="btn btn-g" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-p" disabled={mutation.isPending}>
            {mutation.isPending ? "Guardando..." : user ? "Guardar cambios" : "Crear usuario"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ReportesModal({ onClose }: { onClose: () => void }) {
  const hoy = new Date().toISOString().slice(0, 10);
  const hace30 = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  const [desde, setDesde] = useState(hace30);
  const [hasta, setHasta] = useState(hoy);
  const [error, setError] = useState<string | null>(null);
  const [bajando, setBajando] = useState(false);

  async function bajar(path: string) {
    setError(null);
    setBajando(true);
    try {
      await downloadFile(path);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBajando(false);
    }
  }

  return (
    <Modal title="Descargar reportes" onClose={onClose}>
      <div className="stack" style={{ gap: 18, marginTop: 14 }}>
        <div className="card" style={{ padding: 16 }}>
          <div className="strong">Movimientos de wallet</div>
          <p className="hint" style={{ marginTop: 4 }}>
            Recargas, usos de máquina y ajustes, con el saldo después de cada uno.
          </p>
          <div className="row" style={{ gap: 12, marginTop: 12 }}>
            <div className="fld grow">
              <label className="lbl" htmlFor="r-desde">
                Desde
              </label>
              <input id="r-desde" type="date" className="inp" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} />
            </div>
            <div className="fld grow">
              <label className="lbl" htmlFor="r-hasta">
                Hasta
              </label>
              <input id="r-hasta" type="date" className="inp" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} />
            </div>
          </div>
          <div className="row" style={{ gap: 10, marginTop: 12 }}>
            <button type="button" className="btn btn-p" disabled={bajando} onClick={() => bajar(`/api/v1/me/reportes/movimientos?desde=${desde}&hasta=${hasta}&formato=xlsx`)}>
              Excel
            </button>
            <button type="button" className="btn btn-g" disabled={bajando} onClick={() => bajar(`/api/v1/me/reportes/movimientos?desde=${desde}&hasta=${hasta}&formato=csv`)}>
              CSV
            </button>
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div className="strong">Usuarios y saldos</div>
          <p className="hint" style={{ marginTop: 4 }}>
            Saldo actual de cada usuario y totales históricos de recargas, usos y ajustes.
          </p>
          <div className="row" style={{ gap: 10, marginTop: 12 }}>
            <button type="button" className="btn btn-p" disabled={bajando} onClick={() => bajar("/api/v1/me/reportes/usuarios?formato=xlsx")}>
              Excel
            </button>
            <button type="button" className="btn btn-g" disabled={bajando} onClick={() => bajar("/api/v1/me/reportes/usuarios?formato=csv")}>
              CSV
            </button>
          </div>
        </div>
        {error && <div className="al al-e">{error}</div>}
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-g" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- ficha

function FichaUsuario({ id, esAdmin, onDeleted }: { id: string; esAdmin: boolean; onDeleted: () => void }) {
  const queryClient = useQueryClient();
  const [modal, setModal] = useState<"ajuste" | "editar" | "borrar" | null>(null);
  const [passwordTemporal, setPasswordTemporal] = useState<string | null>(null);

  const query = useQuery({ queryKey: ["end-users", "detail", id], queryFn: () => api.getEndUser(id) });
  const refrescar = () => queryClient.invalidateQueries({ queryKey: ["end-users"] });

  const estadoMutation = useMutation({
    mutationFn: (accion: "aprobar" | "rechazar" | "suspender" | "reactivar") =>
      accion === "aprobar"
        ? api.approveEndUser(id)
        : accion === "rechazar"
          ? api.rejectEndUser(id)
          : api.updateEndUser(id, { estado: accion === "suspender" ? "suspendido" : "aprobado" }),
    onSuccess: refrescar,
  });
  const resetMutation = useMutation({
    mutationFn: () => api.resetEndUserPassword(id),
    onSuccess: (r) => setPasswordTemporal(r.password_temporal),
  });
  const deleteMutation = useMutation({
    mutationFn: () => api.deleteEndUser(id),
    onSuccess: () => {
      setModal(null);
      refrescar();
      onDeleted();
    },
  });

  useEffect(() => setPasswordTemporal(null), [id]);

  const user = query.data;
  if (query.isLoading || !user) {
    return (
      <section className="card" style={{ padding: 24 }}>
        <p className="muted">{query.isError ? errorText(query.error) : "Cargando..."}</p>
      </section>
    );
  }

  return (
    <section className="card" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>
      <div className="row" style={{ gap: 14, flexWrap: "nowrap", alignItems: "center" }}>
        <div className="avatar" style={{ width: 52, height: 52, fontSize: 17 }} aria-hidden="true">
          {iniciales(user.nombre)}
        </div>
        <div className="grow" style={{ minWidth: 0 }}>
          <h2 style={{ fontSize: 22, fontWeight: 700 }}>{user.nombre}</h2>
          <p className="muted small" style={{ overflowWrap: "anywhere" }}>
            {user.email}
            {user.apartamento ? ` · ${user.apartamento}` : ""}
            {user.celular ? ` · ${user.celular}` : ""}
          </p>
        </div>
        <span className={`bd ${ESTADO_BADGE[user.estado]}`}>{ESTADO_LABEL[user.estado]}</span>
      </div>

      {user.estado === "pendiente" && (
        <div className="al al-w" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span className="grow">Se registró desde la app el {formatDateTime(user.created_at)} y espera aprobación.</span>
          {esAdmin && (
            <>
              <button type="button" className="btn btn-p" disabled={estadoMutation.isPending} onClick={() => estadoMutation.mutate("aprobar")}>
                Aprobar
              </button>
              <button type="button" className="btn btn-g" disabled={estadoMutation.isPending} onClick={() => estadoMutation.mutate("rechazar")}>
                Rechazar
              </button>
            </>
          )}
        </div>
      )}

      <div className="kpi hl" style={{ flex: "none", display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div className="grow">
          <div className="kpi-l">Saldo actual</div>
          <div className="kpi-v">{formatCentavos(user.saldo_centavos)}</div>
        </div>
        {esAdmin && (
          <button type="button" className="btn btn-p btn-lg" onClick={() => setModal("ajuste")}>
            Ajustar saldo
          </button>
        )}
      </div>

      {esAdmin && (
        <div className="row" style={{ gap: 10 }}>
          <button type="button" className="btn btn-g" onClick={() => setModal("editar")}>
            Editar datos
          </button>
          <button type="button" className="btn btn-g" disabled={resetMutation.isPending} onClick={() => resetMutation.mutate()}>
            Restablecer contraseña
          </button>
          {user.estado === "aprobado" && (
            <button type="button" className="btn btn-g" disabled={estadoMutation.isPending} onClick={() => estadoMutation.mutate("suspender")}>
              Suspender
            </button>
          )}
          {(user.estado === "suspendido" || user.estado === "rechazado") && (
            <button type="button" className="btn btn-g" disabled={estadoMutation.isPending} onClick={() => estadoMutation.mutate("reactivar")}>
              Reactivar
            </button>
          )}
          <button type="button" className="btn btn-d" style={{ marginLeft: "auto" }} onClick={() => setModal("borrar")}>
            Eliminar
          </button>
        </div>
      )}
      {estadoMutation.isError && <div className="al al-e">{errorText(estadoMutation.error)}</div>}
      {passwordTemporal && (
        <div className="al al-i">
          Contraseña temporal: <span className="mono strong">{passwordTemporal}</span> — compártela con el usuario, no se
          vuelve a mostrar.
        </div>
      )}

      <div>
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700 }}>Movimientos</h3>
          <button
            type="button"
            className="linkbtn"
            style={{ marginLeft: 0, minHeight: 32 }}
            onClick={() => downloadFile(`/api/v1/me/reportes/movimientos?end_user_id=${user.id}&desde=2020-01-01&formato=xlsx`)}
          >
            Descargar historial
          </button>
        </div>
        {user.movimientos.length === 0 ? (
          <p className="hint">Sin movimientos todavía.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="tbl" style={{ minWidth: 520 }}>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Concepto</th>
                  <th style={{ textAlign: "right" }}>Monto</th>
                  <th style={{ textAlign: "right" }}>Saldo</th>
                </tr>
              </thead>
              <tbody>
                {user.movimientos.map((m) => (
                  <tr key={m.id}>
                    <td className="small muted" style={{ whiteSpace: "nowrap" }}>
                      {formatDateTime(m.created_at)}
                    </td>
                    <td>
                      <div className="strong">{m.tipo === "uso" ? (m.device_tipo === "secadora" ? "Secado" : "Lavado") : m.concepto}</div>
                      <div className="small muted">{m.tipo === "uso" ? `${m.concepto} · ${m.detalle ?? ""}` : m.detalle}</div>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <MovimientoMonto m={m} />
                    </td>
                    <td className="small muted" style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {formatCentavos(m.saldo_resultante_centavos)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal === "ajuste" && <AjusteModal user={user} onClose={() => setModal(null)} />}
      {modal === "editar" && <UsuarioFormModal user={user} onClose={() => setModal(null)} />}
      {modal === "borrar" && (
        <ConfirmDeleteDialog
          title={`Eliminar a ${user.nombre}`}
          description={
            user.saldo_centavos > 0
              ? `Tiene ${formatCentavos(user.saldo_centavos)} a favor: primero ajusta su saldo a cero (con el motivo, ej. devolución en efectivo). Su historial se conserva en los reportes.`
              : "No podrá volver a entrar a la app. Su historial de movimientos se conserva en los reportes."
          }
          confirmPhrase={user.email}
          confirmButtonLabel="Eliminar usuario"
          onConfirm={() => deleteMutation.mutate()}
          onClose={() => setModal(null)}
          pending={deleteMutation.isPending}
          error={deleteMutation.isError ? errorText(deleteMutation.error) : null}
        />
      )}
    </section>
  );
}

// ---------------------------------------------------------------- página

function UsuariosContent() {
  const queryClient = useQueryClient();
  const esAdmin = getUserClaims()?.rol === "empresa_admin";
  const [busqueda, setBusqueda] = useState("");
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<EndUserEstado | "todos">("todos");
  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const [modal, setModal] = useState<"nuevo" | "reportes" | null>(null);

  // Búsqueda con un pequeño retardo para no pegarle a la API en cada tecla.
  useEffect(() => {
    const t = setTimeout(() => setQ(busqueda.trim()), 250);
    return () => clearTimeout(t);
  }, [busqueda]);

  const companyQuery = useQuery({ queryKey: ["me", "company"], queryFn: api.getMyCompany });
  const pendientesQuery = useQuery({
    queryKey: ["end-users", "list", "pendientes-count"],
    queryFn: () => api.listEndUsers({ estado: "pendiente" }),
  });
  const listQuery = useQuery({
    queryKey: ["end-users", "list", q, filtro],
    queryFn: () => api.listEndUsers({ q: q || undefined, estado: filtro === "todos" ? undefined : filtro }),
  });
  const registroMutation = useMutation({
    mutationFn: (abierto: boolean) => api.setMyRegistroAbierto(abierto),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me", "company"] }),
  });

  const usuarios = listQuery.data ?? [];
  const pendientes = pendientesQuery.data?.length ?? 0;
  const saldoTotal = usuarios.reduce((acc, u) => acc + u.saldo_centavos, 0);
  const activo = seleccionado ?? usuarios[0]?.id ?? null;
  const registroAbierto = companyQuery.data?.registro_abierto ?? true;

  return (
    <AdmShell>
      <header className="ph">
        <div style={{ minWidth: 0 }}>
          <div className="crumb">Mi empresa / Usuarios</div>
          <h1 className="ph-t">Usuarios</h1>
          <p className="ph-s">Arrendatarios de la app: aprobaciones, saldos y movimientos.</p>
        </div>
        <div className="row" style={{ gap: 10 }}>
          <button type="button" className="btn btn-g" onClick={() => setModal("reportes")}>
            Descargar reportes
          </button>
          {esAdmin && (
            <button type="button" className="btn btn-p" onClick={() => setModal("nuevo")}>
              Nuevo usuario
            </button>
          )}
        </div>
      </header>

      <div className="kpis" style={{ marginBottom: 20 }}>
        <div className={`kpi${pendientes > 0 ? " attn" : ""}`}>
          <div className="kpi-l">Pendientes de aprobación</div>
          <div className="kpi-v">{pendientes}</div>
          {pendientes > 0 && (
            <button type="button" className="linkbtn" style={{ marginLeft: 0, padding: 0, minHeight: 32 }} onClick={() => setFiltro("pendiente")}>
              Ver pendientes
            </button>
          )}
        </div>
        <div className="kpi">
          <div className="kpi-l">{filtro === "todos" && !q ? "Saldo en wallets" : "Saldo (filtro actual)"}</div>
          <div className="kpi-v">{formatCentavos(saldoTotal)}</div>
          <div className="kpi-h">{usuarios.length} usuarios</div>
        </div>
        <div className="kpi">
          <div className="kpi-l">Registro desde la app</div>
          <div className="row" style={{ gap: 10, marginTop: 12 }}>
            <span className={`bd ${registroAbierto ? "bd-ok" : "bd-o"}`}>{registroAbierto ? "Abierto" : "Cerrado"}</span>
            {esAdmin && (
              <button
                type="button"
                className="btn btn-g btn-s"
                disabled={registroMutation.isPending || !companyQuery.data}
                onClick={() => registroMutation.mutate(!registroAbierto)}
              >
                {registroAbierto ? "Cerrar" : "Abrir"}
              </button>
            )}
          </div>
          <div className="kpi-h">{registroAbierto ? "Tu lavandería aparece en la lista de registro." : "No aparece en la lista de registro."}</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(280px, 380px) minmax(0, 1fr)", gap: 20, alignItems: "start" }}>
        <section className="stack" style={{ gap: 12, minWidth: 0 }}>
          <input
            className="inp"
            type="search"
            placeholder="Buscar por nombre, email o apartamento"
            aria-label="Buscar usuarios"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          <div className="seg" role="group" aria-label="Filtrar por estado" style={{ overflowX: "auto", maxWidth: "100%" }}>
            {FILTROS.map((f) => (
              <button key={f.value} type="button" className={filtro === f.value ? "on" : ""} style={{ padding: "0 12px" }} onClick={() => setFiltro(f.value)}>
                {f.label}
              </button>
            ))}
          </div>
          <div className="small muted">
            {listQuery.isLoading ? "Cargando..." : `${usuarios.length} usuario${usuarios.length === 1 ? "" : "s"}`}
          </div>
          {listQuery.isError && <div className="al al-e">{errorText(listQuery.error)}</div>}
          {!listQuery.isLoading && usuarios.length === 0 && (
            <div className="empty" style={{ padding: 24 }}>
              {q || filtro !== "todos" ? "Ningún usuario coincide." : "Todavía no hay usuarios. Se registran desde la app o los creas acá."}
            </div>
          )}
          <ul className="stack" style={{ gap: 8 }}>
            {usuarios.map((u) => (
              <li key={u.id}>
                <button
                  type="button"
                  className="li"
                  onClick={() => setSeleccionado(u.id)}
                  aria-current={activo === u.id ? "true" : undefined}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    cursor: "pointer",
                    borderRadius: 14,
                    border: `1px solid ${activo === u.id ? "var(--accent)" : "var(--line)"}`,
                    background: activo === u.id ? "var(--soft)" : "var(--card)",
                    gap: 12,
                    padding: "10px 14px",
                  }}
                >
                  <div className="avatar" aria-hidden="true">
                    {iniciales(u.nombre)}
                  </div>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="strong" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {u.nombre}
                    </div>
                    <div className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {u.email}
                    </div>
                  </div>
                  {u.estado === "aprobado" ? (
                    <span className="strong" style={{ color: u.saldo_centavos === 0 ? "var(--err)" : undefined }}>
                      {formatCentavos(u.saldo_centavos)}
                    </span>
                  ) : (
                    <span className={`bd ${ESTADO_BADGE[u.estado]}`}>{ESTADO_LABEL[u.estado]}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>

        {activo ? (
          <FichaUsuario key={activo} id={activo} esAdmin={esAdmin} onDeleted={() => setSeleccionado(null)} />
        ) : (
          <section className="card empty" style={{ padding: 32 }}>
            Selecciona un usuario para ver su saldo y movimientos.
          </section>
        )}
      </div>

      {modal === "nuevo" && <UsuarioFormModal onClose={() => setModal(null)} />}
      {modal === "reportes" && <ReportesModal onClose={() => setModal(null)} />}
    </AdmShell>
  );
}

export default function UsuariosPage() {
  return (
    <AuthGuard roles={["empresa_admin", "operador"]}>
      <UsuariosContent />
    </AuthGuard>
  );
}
