"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { AdmShell } from "@/components/AdmShell";
import { AuthGuard } from "@/components/AuthGuard";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { DevicePulseConfig } from "@/components/DevicePulseConfig";
import { LinkDeviceDrawer } from "@/components/LinkDeviceDrawer";
import { RevealSecret } from "@/components/RevealSecret";
import { api, ApiError } from "@/lib/api";
import {
  DEVICE_ESTADO_BADGE,
  DEVICE_ESTADO_LABELS,
  DEVICE_TIPO_LABELS,
  formatCentavos,
  formatDateTime,
  isDeviceOnline,
  INVOICE_ESTADO_BADGE,
  INVOICE_ESTADO_LABELS,
  SESSION_ESTADO_LABELS,
  SUBSCRIPTION_ESTADO_BADGE,
  SUBSCRIPTION_ESTADO_LABELS,
} from "@/lib/format";
import type { Company, CompanyUser, Device, DeviceTipo, PricingModalidad } from "@/lib/types";

function DeviceTileIcon({ tipo, online }: { tipo: DeviceTipo; online: boolean }) {
  if (tipo === "lavadora" || tipo === "secadora") {
    return (
      <span className="tile-art" style={{ width: 48, height: 56, flex: "none" }}>
        <svg className={`mc${tipo === "secadora" ? " dry" : ""}${online ? "" : " off"}`} viewBox="0 -8 100 128" width="34" height="44" aria-hidden="true">
          <rect className="body" x="6" y="4" width="88" height="112" rx="14" />
          <path className="panel" d="M6 18a14 14 0 0 1 14-14h60a14 14 0 0 1 14 14v12H6z" />
          <circle className="dial" cx="23" cy="17" r="6" />
          {tipo === "lavadora" ? (
            <rect className="slot" x="36" y="13" width="26" height="8" rx="4" />
          ) : (
            <path className="heat" d="M36 17q3.5-5 7 0t7 0t7 0" />
          )}
          <circle className="ring" cx="50" cy="75" r="32" />
          <circle className="glass" cx="50" cy="75" r="25" />
          <circle className="c1" cx="41" cy="69" r="7" />
          <circle className="c2" cx="58" cy="81" r="8" />
          <circle className="c3" cx="55" cy="65" r="5" />
        </svg>
      </span>
    );
  }
  return (
    <span className="tile-art" style={{ width: 48, height: 56, flex: "none" }}>
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: "var(--muted)" }}>
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4" />
      </svg>
    </span>
  );
}

function ConnectCommand({
  empresaId,
  deviceId,
  hasKey,
  online,
}: {
  empresaId: string;
  deviceId: string;
  hasKey: boolean;
  online: boolean;
}) {
  const command = `SIM_EMPRESA_ID=${empresaId} SIM_DEVICE_ID=${deviceId} \\\n  docker compose --profile simulador up -d device-agent`;

  // Se deriva del heartbeat real (isDeviceOnline), no de `estado` — el
  // barrido de offline (app/offline_sweep.py en mqtt-bridge) solo pasa a
  // "offline" devices en idle/active, nunca maintenance/suspendido, así que
  // `estado !== "offline"` quedaba en falso positivo para esos dos casos
  // con heartbeat viejo (encontrado real: un device en "Mantenimiento" con
  // heartbeat de 29 días mostraba "conectado").
  if (online) {
    return (
      <p className="muted small">
        <span style={{ color: "var(--ok)" }}>●</span> Ya conectado y mandando heartbeat — no hace
        falta el simulador.
      </p>
    );
  }

  return (
    <div>
      <div className="lbl" style={{ marginBottom: 8 }}>
        Simulador (el dispositivo está offline)
      </div>
      {!hasKey && (
        <p className="hint" style={{ marginBottom: 8 }}>
          Generá una API key primero (paso 1) — sin key, el dispositivo no se puede autenticar.
        </p>
      )}
      <div className="code">{command}</div>
      <p className="hint" style={{ marginTop: 8 }}>
        Si ya tenés la Pi armada, corré <code>bootstrap-pi.sh</code> ahí en vez de esto — el
        código de emparejamiento que muestra su pantalla se vincula desde el paso 2, arriba.
      </p>
    </div>
  );
}

function DevicePulseConfigSection({ empresaId, device }: { empresaId: string; device: Device }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const pulseMutation = useMutation({
    mutationFn: (vars: { pulsoMs: number | null; pulsoGapMs: number | null }) =>
      api.updateCompanyDevicePulse(empresaId, device.id, vars.pulsoMs, vars.pulsoGapMs),
    onSuccess: () => {
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "devices"] });
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Error guardando el pulso");
    },
  });

  return (
    <DevicePulseConfig
      device={device}
      saving={pulseMutation.isPending}
      error={error}
      onSave={(pulsoMs, pulsoGapMs) => pulseMutation.mutate({ pulsoMs, pulsoGapMs })}
    />
  );
}

function DevicePricingPlans({ empresaId, deviceId }: { empresaId: string; deviceId: string }) {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [modalidad, setModalidad] = useState<PricingModalidad>("tiempo");
  const [valor, setValor] = useState("");
  const [precio, setPrecio] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [planError, setPlanError] = useState<string | null>(null);

  const plansQuery = useQuery({
    queryKey: ["companies", empresaId, "pricing-plans"],
    queryFn: () => api.listPricingPlans(empresaId),
  });
  const devicePlans = (plansQuery.data ?? []).filter((p) => p.device_id === deviceId);

  function resetForm() {
    setEditingId(null);
    setNombre("");
    setModalidad("tiempo");
    setValor("");
    setPrecio("");
    setDescripcion("");
    setPlanError(null);
  }

  function startEditing(plan: (typeof devicePlans)[number]) {
    setEditingId(plan.id);
    setNombre(plan.nombre);
    setModalidad(plan.modalidad);
    setValor(String(plan.valor));
    setPrecio(String(plan.precio_centavos / 100));
    setDescripcion(plan.descripcion ?? "");
    setPlanError(null);
  }

  const createMutation = useMutation({
    mutationFn: () =>
      api.createPricingPlan(empresaId, {
        device_id: deviceId,
        nombre,
        modalidad,
        valor: Number(valor),
        precio_centavos: Math.round(Number(precio) * 100),
        descripcion: descripcion.trim() || null,
      }),
    onSuccess: () => {
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "pricing-plans"] });
    },
    onError: (err) => {
      setPlanError(err instanceof ApiError ? err.message : "Error creando el plan");
    },
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      api.updatePricingPlan(empresaId, editingId!, {
        nombre,
        modalidad,
        valor: Number(valor),
        precio_centavos: Math.round(Number(precio) * 100),
        descripcion: descripcion.trim() || null,
      }),
    onSuccess: () => {
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "pricing-plans"] });
    },
    onError: (err) => {
      setPlanError(err instanceof ApiError ? err.message : "Error guardando el plan");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (planId: string) => api.deletePricingPlan(empresaId, planId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "pricing-plans"] }),
  });

  return (
    <div>
      <div className="lbl" style={{ marginBottom: 8 }}>
        Planes de precio
      </div>
      {devicePlans.length === 0 && (
        <p className="hint" style={{ marginBottom: 8 }}>
          Sin ningún plan todavía — así, este dispositivo no puede cobrar nada.
        </p>
      )}
      {devicePlans.length > 0 && (
        <ul>
          {devicePlans.map((plan) => (
            <li key={plan.id} className="li">
              <div className="grow">
                <div className="strong">{plan.nombre}</div>
                <div className="small muted">
                  {plan.valor} min{plan.descripcion ? ` · ${plan.descripcion}` : ""}
                </div>
              </div>
              <span className="strong">{formatCentavos(plan.precio_centavos)}</span>
              <button type="button" className="btn btn-g" onClick={() => startEditing(plan)}>
                Editar
              </button>
              <button
                type="button"
                className="btn btn-g"
                style={{ color: "var(--err)" }}
                onClick={() => deleteMutation.mutate(plan.id)}
                disabled={deleteMutation.isPending}
              >
                Borrar
              </button>
            </li>
          ))}
        </ul>
      )}
      {editingId && (
        <p className="hint" style={{ marginTop: 10 }}>
          Editando &quot;{devicePlans.find((p) => p.id === editingId)?.nombre}&quot; —{" "}
          <button
            type="button"
            onClick={resetForm}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              color: "var(--accent)",
              textDecoration: "underline",
              cursor: "pointer",
            }}
          >
            cancelar
          </button>
        </p>
      )}
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (editingId) updateMutation.mutate();
          else createMutation.mutate();
        }}
        className="row"
        style={{ gap: 12, marginTop: 14, alignItems: "flex-end" }}
      >
        <div className="fld" style={{ flex: "2 1 160px" }}>
          <label className="lbl" htmlFor={`pn-${deviceId}`}>
            Nombre
          </label>
          <input
            id={`pn-${deviceId}`}
            className="inp"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="ej. Lavado rápido"
            required
          />
        </div>
        <div className="fld" style={{ flex: "2 1 160px" }}>
          <label className="lbl" htmlFor={`pd-${deviceId}`}>
            Descripción (opcional)
          </label>
          <input
            id={`pd-${deviceId}`}
            className="inp"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="ej. Agua caliente"
            maxLength={60}
          />
        </div>
        <div className="fld" style={{ flex: "1 1 90px" }}>
          <label className="lbl" htmlFor={`pv-${deviceId}`}>
            Minutos del ciclo
          </label>
          <input
            id={`pv-${deviceId}`}
            className="inp"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            inputMode="numeric"
            placeholder="30"
            required
          />
        </div>
        <div className="fld" style={{ flex: "1 1 110px" }}>
          <label className="lbl" htmlFor={`pp-${deviceId}`}>
            Precio
          </label>
          <input
            id={`pp-${deviceId}`}
            className="inp"
            value={precio}
            onChange={(e) => setPrecio(e.target.value)}
            inputMode="decimal"
            placeholder="5000"
            required
          />
        </div>
        <button
          type="submit"
          className="btn btn-p"
          style={{ minHeight: 48 }}
          disabled={createMutation.isPending || updateMutation.isPending}
        >
          {editingId
            ? updateMutation.isPending
              ? "Guardando..."
              : "Guardar"
            : createMutation.isPending
              ? "Agregando..."
              : "Agregar"}
        </button>
      </form>
      {planError && (
        <div className="al al-e" style={{ marginTop: 10 }} role="alert">
          {planError}
        </div>
      )}
    </div>
  );
}

function DeviceAccordion({
  empresaId,
  device,
  hasKey,
}: {
  empresaId: string;
  device: Device;
  hasKey: boolean;
}) {
  const queryClient = useQueryClient();
  const [showDelete, setShowDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const online = isDeviceOnline(device.ultimo_heartbeat_at);

  const deleteMutation = useMutation({
    mutationFn: (confirmId: string) => api.deleteCompanyDevice(empresaId, device.id, confirmId),
    onSuccess: () => {
      setShowDelete(false);
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "devices"] });
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "stats"] });
    },
    onError: (err) => {
      setDeleteError(err instanceof ApiError ? err.message : "Error borrando el dispositivo");
    },
  });

  return (
    <details className="acc">
      <summary>
        <DeviceTileIcon tipo={device.tipo} online={online} />
        <span className="grow">
          <span className="strong" style={{ display: "block" }}>
            {device.ubicacion ?? "Sin ubicación"}
          </span>
          <span className="small muted">
            {DEVICE_TIPO_LABELS[device.tipo]} · {device.codigo || `ID ${device.id.slice(0, 8)}`}
          </span>
        </span>
        <span className={`conn ${online ? "ok" : ""}`}>
          <span className={`dot ${online ? "dot-ok" : ""}`} />
          {online ? "Conectado" : "Desconectado"}
        </span>
        <span className={`bd ${DEVICE_ESTADO_BADGE[device.estado]}`}>{DEVICE_ESTADO_LABELS[device.estado]}</span>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: "var(--muted)" }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="acc-b">
        <ConnectCommand empresaId={empresaId} deviceId={device.id} hasKey={hasKey} online={online} />
        <DevicePulseConfigSection empresaId={empresaId} device={device} />
        <DevicePricingPlans empresaId={empresaId} deviceId={device.id} />
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button
            type="button"
            className="btn btn-d"
            onClick={() => {
              setDeleteError(null);
              setShowDelete(true);
            }}
          >
            Eliminar dispositivo
          </button>
        </div>
      </div>
      {showDelete && (
        <ConfirmDeleteDialog
          title="Eliminar dispositivo"
          description={`Esto borra "${device.ubicacion ?? "este dispositivo"}" (${DEVICE_TIPO_LABELS[device.tipo]}) para siempre — junto con sus planes de precio, sesiones e historial. No se puede deshacer.`}
          confirmPhrase={device.id}
          confirmLabel="Pegá el ID del dispositivo para confirmar"
          confirmButtonLabel="Eliminar dispositivo"
          pending={deleteMutation.isPending}
          error={deleteError}
          onClose={() => setShowDelete(false)}
          onConfirm={() => deleteMutation.mutate(device.id)}
        />
      )}
    </details>
  );
}

function EfipayCard({ empresaId, company }: { empresaId: string; company: Company }) {
  const queryClient = useQueryClient();
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [webhookToken, setWebhookToken] = useState("");
  const [officeId, setOfficeId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const updateMutation = useMutation({
    mutationFn: () =>
      api.updateCompanyEfipay(empresaId, {
        efipay_client_id: clientId || undefined,
        efipay_client_secret: clientSecret || undefined,
        efipay_webhook_token: webhookToken || undefined,
        efipay_office_id: officeId || undefined,
      }),
    onSuccess: () => {
      setClientId("");
      setClientSecret("");
      setWebhookToken("");
      setOfficeId("");
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId] });
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Error guardando las credenciales");
    },
  });

  return (
    <section className="card" style={{ flex: "1 1 440px" }} aria-labelledby="t-efi">
      <div className="card-h">
        <h2 id="t-efi" className="card-t">
          Efí Pay
        </h2>
        <span className={`bd ${company.efipay_configured ? "bd-ok" : "bd-o"}`}>
          {company.efipay_configured ? "Configurada" : "Sin cargar"}
        </span>
      </div>
      <p className="hint" style={{ marginBottom: 14 }}>
        Esta empresa es su propia recaudadora — cobra con SU cuenta de Efí Pay, no con la de la
        plataforma. Sin credenciales cargadas, el checkout de sus dispositivos cae al mock
        explícito (no cobra plata real).
      </p>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          updateMutation.mutate();
        }}
        className="stack"
      >
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))" }}>
          <div className="fld">
            <label className="lbl" htmlFor="efi-cid">
              Client ID
            </label>
            <input id="efi-cid" className="inp" type="text" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="Dejalo vacío para conservarlo" />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="efi-cs">
              Client secret
            </label>
            <input id="efi-cs" className="inp" type="password" value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} placeholder="••••••••" />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="efi-wt">
              Webhook token
            </label>
            <input id="efi-wt" className="inp" type="password" value={webhookToken} onChange={(e) => setWebhookToken(e.target.value)} placeholder="••••••••" />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="efi-oid">
              Office ID
            </label>
            <input id="efi-oid" className="inp" type="text" value={officeId} onChange={(e) => setOfficeId(e.target.value)} placeholder="Dejalo vacío para conservarlo" />
          </div>
        </div>
        <p className="hint">
          Un campo vacío deja sin tocar lo que ya estaba guardado — solo se actualiza lo que
          escribas acá. Los secretos nunca se muestran de nuevo una vez guardados.
        </p>
        <button type="submit" className="btn btn-s" style={{ alignSelf: "flex-start" }} disabled={updateMutation.isPending}>
          {updateMutation.isPending ? "Guardando..." : "Guardar credenciales"}
        </button>
      </form>
      {error && (
        <div className="al al-e" style={{ marginTop: 12 }} role="alert">
          {error}
        </div>
      )}
    </section>
  );
}

const ROL_LABELS: Record<string, string> = {
  empresa_admin: "Admin de empresa",
  operador: "Operador",
};

function CompanyUserRow({ empresaId, user }: { empresaId: string; user: CompanyUser }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState(user.email);
  const [rol, setRol] = useState<"empresa_admin" | "operador">(
    user.rol === "operador" ? "operador" : "empresa_admin"
  );
  const [editError, setEditError] = useState<string | null>(null);
  const [revealedPassword, setRevealedPassword] = useState<string | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "users"] });
  }

  const updateMutation = useMutation({
    mutationFn: () => api.updateCompanyUser(empresaId, user.id, { email, rol }),
    onSuccess: () => {
      setEditError(null);
      setEditing(false);
      invalidate();
    },
    onError: (err) => {
      setEditError(err instanceof ApiError ? err.message : "Error guardando los cambios");
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () => api.resetCompanyUserPassword(empresaId, user.id),
    onSuccess: (data) => {
      setRevealedPassword(data.temp_password);
      setEditError(null);
    },
    onError: (err) => {
      setEditError(err instanceof ApiError ? err.message : "Error reseteando la contraseña");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.deleteCompanyUser(empresaId, user.id, user.email),
    onSuccess: () => {
      setShowDelete(false);
      invalidate();
    },
    onError: (err) => {
      setDeleteError(err instanceof ApiError ? err.message : "Error eliminando el usuario");
    },
  });

  if (editing) {
    return (
      <li className="li" style={{ alignItems: "flex-end" }}>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            updateMutation.mutate();
          }}
          className="row"
          style={{ gap: 12, width: "100%", alignItems: "flex-end" }}
        >
          <div className="fld" style={{ flex: "2 1 240px" }}>
            <label className="lbl" htmlFor={`ue-${user.id}`}>
              Correo
            </label>
            <input id={`ue-${user.id}`} className="inp" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="fld" style={{ flex: "1 1 180px" }}>
            <label className="lbl" htmlFor={`ur-${user.id}`}>
              Rol
            </label>
            <select id={`ur-${user.id}`} className="inp" value={rol} onChange={(e) => setRol(e.target.value as "empresa_admin" | "operador")}>
              <option value="operador">Operador</option>
              <option value="empresa_admin">Admin de empresa</option>
            </select>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button type="submit" className="btn btn-p" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? "Guardando..." : "Guardar"}
            </button>
            <button
              type="button"
              className="btn btn-s"
              onClick={() => {
                setEmail(user.email);
                setRol(user.rol === "operador" ? "operador" : "empresa_admin");
                setEditing(false);
                setEditError(null);
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
        {editError && (
          <div className="al al-e" style={{ marginTop: 8, width: "100%" }} role="alert">
            {editError}
          </div>
        )}
      </li>
    );
  }

  return (
    <>
      <li className="li">
        <div className="grow" style={{ flex: "1 1 220px" }}>
          <div className="strong">{user.email}</div>
        </div>
        <span className={`bd ${user.rol === "empresa_admin" ? "bd-a" : "bd-o"}`}>{ROL_LABELS[user.rol] ?? user.rol}</span>
        <div className="row" style={{ gap: 4 }}>
          <button type="button" className="btn btn-g" onClick={() => setEditing(true)}>
            Editar
          </button>
          <button type="button" className="btn btn-g" onClick={() => resetPasswordMutation.mutate()} disabled={resetPasswordMutation.isPending}>
            {resetPasswordMutation.isPending ? "Reseteando..." : "Resetear contraseña"}
          </button>
          <button
            type="button"
            className="btn btn-g"
            style={{ color: "var(--err)" }}
            onClick={() => {
              setDeleteError(null);
              setShowDelete(true);
            }}
          >
            Eliminar
          </button>
        </div>
      </li>
      {revealedPassword && (
        <li className="li">
          <div style={{ width: "100%" }}>
            <RevealSecret label={`Contraseña nueva de ${user.email}`} value={revealedPassword} />
          </div>
        </li>
      )}
      {showDelete && (
        <ConfirmDeleteDialog
          title="Eliminar acceso"
          description={`Esto borra el acceso de "${user.email}" (${ROL_LABELS[user.rol] ?? user.rol}) para siempre — no va a poder volver a entrar a /mi-empresa con este usuario. No se puede deshacer.`}
          confirmPhrase={user.email}
          confirmLabel="Escribí el email para confirmar"
          confirmButtonLabel="Eliminar acceso"
          pending={deleteMutation.isPending}
          error={deleteError}
          onClose={() => setShowDelete(false)}
          onConfirm={() => deleteMutation.mutate()}
        />
      )}
    </>
  );
}

function AccessesCard({ empresaId }: { empresaId: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [rol, setRol] = useState<"empresa_admin" | "operador">("empresa_admin");
  const [revealed, setRevealed] = useState<{ email: string; password: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: ["companies", empresaId, "users"],
    queryFn: () => api.listCompanyUsers(empresaId),
  });

  const createMutation = useMutation({
    mutationFn: () => api.createCompanyUser(empresaId, email, rol),
    onSuccess: (created) => {
      setRevealed({ email: created.email, password: created.temp_password });
      setEmail("");
      setError(null);
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "users"] });
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Error creando el acceso");
    },
  });

  const users = usersQuery.data ?? [];

  return (
    <section className="card" aria-labelledby="t-acc">
      <div className="card-h">
        <div>
          <h2 id="t-acc" className="card-t">
            Accesos
          </h2>
          <div className="card-s">Personas que pueden entrar al portal de esta empresa.</div>
        </div>
        <button type="button" className="btn btn-p" onClick={() => setOpen((v) => !v)}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          {open ? "Ocultar" : "Nuevo acceso"}
        </button>
      </div>

      {revealed && (
        <div style={{ marginBottom: 14 }}>
          <RevealSecret label={`Contraseña temporal de ${revealed.email}`} value={revealed.password} />
        </div>
      )}

      {users.length === 0 ? (
        <p className="muted small">Sin ningún usuario todavía.</p>
      ) : (
        <ul>
          {users.map((u) => (
            <CompanyUserRow key={u.id} empresaId={empresaId} user={u} />
          ))}
        </ul>
      )}

      {open && (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="row"
          style={{ gap: 12, marginTop: 16, alignItems: "flex-end" }}
        >
          <div className="fld grow">
            <label className="lbl" htmlFor="new-acc-email">
              Correo
            </label>
            <input
              id="new-acc-email"
              className="inp"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@laempresa.com"
              required
            />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="new-acc-rol">
              Rol
            </label>
            <select id="new-acc-rol" className="inp" value={rol} onChange={(e) => setRol(e.target.value as "empresa_admin" | "operador")}>
              <option value="empresa_admin">Admin de empresa</option>
              <option value="operador">Operador</option>
            </select>
          </div>
          <button type="submit" className="btn btn-p" disabled={createMutation.isPending}>
            {createMutation.isPending ? "Creando..." : "Crear"}
          </button>
        </form>
      )}
      {error && (
        <div className="al al-e" style={{ marginTop: 10 }} role="alert">
          {error}
        </div>
      )}
    </section>
  );
}

function CompanyDetailContent({ empresaId }: { empresaId: string }) {
  const queryClient = useQueryClient();
  const router = useRouter();

  const companyQuery = useQuery({
    queryKey: ["companies", empresaId],
    queryFn: () => api.getCompany(empresaId),
  });

  const [showDeleteCompany, setShowDeleteCompany] = useState(false);
  const [deleteCompanyError, setDeleteCompanyError] = useState<string | null>(null);
  const deleteCompanyMutation = useMutation({
    mutationFn: (confirmNombre: string) => api.deleteCompany(empresaId, confirmNombre),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      router.push("/companies");
    },
    onError: (err) => {
      setDeleteCompanyError(err instanceof ApiError ? err.message : "Error borrando la empresa");
    },
  });
  const apiKeysQuery = useQuery({
    queryKey: ["companies", empresaId, "api-keys"],
    queryFn: () => api.listApiKeys(empresaId),
  });
  const devicesQuery = useQuery({
    queryKey: ["companies", empresaId, "devices"],
    queryFn: () => api.listDevices(empresaId),
    refetchInterval: 15_000,
  });
  const subscriptionQuery = useQuery({
    queryKey: ["companies", empresaId, "subscription"],
    queryFn: () => api.getCompanySubscription(empresaId),
  });
  const plansQuery = useQuery({
    queryKey: ["subscription-plans"],
    queryFn: api.listSubscriptionPlans,
  });
  const invoicesQuery = useQuery({
    queryKey: ["companies", empresaId, "invoices"],
    queryFn: () => api.listInvoices(empresaId),
    enabled: !!subscriptionQuery.data,
  });
  const statsQuery = useQuery({
    queryKey: ["companies", empresaId, "stats"],
    queryFn: () => api.getCompanyStats(empresaId),
    refetchInterval: 15_000,
  });

  const hasActiveKey = (apiKeysQuery.data ?? []).some((k) => !k.revoked_at);

  // --- Ambiente (prueba/producción) ---
  const [ambienteError, setAmbienteError] = useState<string | null>(null);
  const updateAmbienteMutation = useMutation({
    mutationFn: (nuevoAmbiente: "prueba" | "produccion") =>
      api.updateCompanyAmbiente(empresaId, nuevoAmbiente),
    onSuccess: () => {
      setAmbienteError(null);
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId] });
    },
    onError: (err) => {
      setAmbienteError(err instanceof ApiError ? err.message : "Error cambiando el ambiente");
    },
  });

  // --- API keys ---
  const [keyLabel, setKeyLabel] = useState("");
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);

  const createKeyMutation = useMutation({
    mutationFn: () => api.createApiKey(empresaId, keyLabel),
    onSuccess: (created) => {
      setRevealedKey(created.api_key);
      setKeyLabel("");
      setKeyError(null);
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "api-keys"] });
    },
    onError: (err) => {
      setKeyError(err instanceof ApiError ? err.message : "Error creando la API key");
    },
  });

  // --- Vincular dispositivo (drawer compartido) ---
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pairingError, setPairingError] = useState<string | null>(null);
  const [deviceError, setDeviceError] = useState<string | null>(null);

  const linkEnrollmentMutation = useMutation({
    mutationFn: (vars: { codigo: string; tipo: DeviceTipo; ubicacion: string }) =>
      api.linkEnrollment(empresaId, vars.codigo, vars.tipo, vars.ubicacion),
    onSuccess: () => {
      setPairingError(null);
      setDrawerOpen(false);
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "devices"] });
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "subscription"] });
    },
    onError: (err) => {
      setPairingError(err instanceof ApiError ? err.message : "Error vinculando el dispositivo");
    },
  });

  const createDeviceMutation = useMutation({
    mutationFn: (vars: { tipo: DeviceTipo; ubicacion: string }) =>
      api.createDevice(empresaId, vars.tipo, vars.ubicacion),
    onSuccess: () => {
      setDeviceError(null);
      setDrawerOpen(false);
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "devices"] });
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "subscription"] });
    },
    onError: (err) => {
      setDeviceError(err instanceof ApiError ? err.message : "Error creando el device");
    },
  });

  // --- Facturación ---
  const [planNombre, setPlanNombre] = useState("");
  const [planPrecio, setPlanPrecio] = useState("");
  const [planMaxDevices, setPlanMaxDevices] = useState("5");
  const [planError, setPlanError] = useState<string | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [subscriptionError, setSubscriptionError] = useState<string | null>(null);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);

  const createPlanMutation = useMutation({
    mutationFn: () =>
      api.createSubscriptionPlan(
        planNombre,
        Math.round(Number(planPrecio) * 100),
        false,
        Number(planMaxDevices)
      ),
    onSuccess: () => {
      setPlanNombre("");
      setPlanPrecio("");
      setPlanMaxDevices("5");
      setPlanError(null);
      queryClient.invalidateQueries({ queryKey: ["subscription-plans"] });
    },
    onError: (err) => {
      setPlanError(err instanceof ApiError ? err.message : "Error creando el plan");
    },
  });

  const assignSubscriptionMutation = useMutation({
    mutationFn: () => api.createCompanySubscription(empresaId, selectedPlanId),
    onSuccess: () => {
      setSubscriptionError(null);
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "subscription"] });
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "devices"] });
    },
    onError: (err) => {
      setSubscriptionError(err instanceof ApiError ? err.message : "Error asignando la suscripción");
    },
  });

  const payInvoiceMutation = useMutation({
    mutationFn: (invoiceId: string) => api.payInvoice(empresaId, invoiceId),
    onSuccess: () => {
      setInvoiceError(null);
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "invoices"] });
      queryClient.invalidateQueries({ queryKey: ["companies", empresaId, "devices"] });
    },
    onError: (err) => {
      setInvoiceError(err instanceof ApiError ? err.message : "Error marcando la factura pagada");
    },
  });

  const currentPlan = plansQuery.data?.find((p) => p.id === subscriptionQuery.data?.plan_id);
  const company = companyQuery.data;

  return (
    <AdmShell>
      <Link href="/companies" className="crumb">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        Empresas
      </Link>

      <header className="ph" style={{ marginTop: 4 }}>
        <div>
          <h1 className="ph-t">{company?.nombre ?? (companyQuery.isLoading ? "Cargando..." : "Empresa")}</h1>
          {company && (
            <p className="ph-s">
              NIT {company.nit}
            </p>
          )}
        </div>
        {company && (
          <div className="fld" style={{ alignItems: "flex-end" }}>
            <span className="eyebrow">Ambiente</span>
            <div className="seg" role="group" aria-label="Ambiente">
              <button
                type="button"
                className={company.ambiente === "prueba" ? "on" : ""}
                disabled={updateAmbienteMutation.isPending}
                onClick={() => updateAmbienteMutation.mutate("prueba")}
              >
                Prueba
              </button>
              <button
                type="button"
                className={company.ambiente === "produccion" ? "on" : ""}
                disabled={updateAmbienteMutation.isPending}
                onClick={() => updateAmbienteMutation.mutate("produccion")}
              >
                Producción
              </button>
            </div>
          </div>
        )}
      </header>
      {ambienteError && (
        <div className="al al-e" role="alert">
          {ambienteError}
        </div>
      )}

      <AccessesCard empresaId={empresaId} />

      <div className="cols">
        {company && <EfipayCard empresaId={empresaId} company={company} />}

        <section className="card" style={{ flex: "1 1 440px" }} aria-labelledby="t-key">
          <div className="card-h">
            <h2 id="t-key" className="card-t">
              <span className="step">1</span>API key
            </h2>
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                createKeyMutation.mutate();
              }}
              className="row"
              style={{ gap: 8 }}
            >
              <input
                className="inp"
                style={{ minHeight: 40, width: 160 }}
                value={keyLabel}
                onChange={(e) => setKeyLabel(e.target.value)}
                placeholder="ej. produccion"
                required
              />
              <button type="submit" className="btn btn-p" disabled={createKeyMutation.isPending}>
                {createKeyMutation.isPending ? "Generando..." : "Generar API key"}
              </button>
            </form>
          </div>

          {revealedKey ? (
            <div style={{ marginBottom: 14 }}>
              <RevealSecret label="API key nueva" value={revealedKey} />
            </div>
          ) : (
            <div className="al al-w" style={{ marginBottom: 14 }}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3l10 18H2zM12 10v5M12 18h.01" />
              </svg>
              La key nueva se muestra una sola vez, al generarla.
            </div>
          )}
          {keyError && (
            <div className="al al-e" style={{ marginBottom: 14 }} role="alert">
              {keyError}
            </div>
          )}

          {apiKeysQuery.data && apiKeysQuery.data.length === 0 && (
            <p className="muted small">Todavía no hay ninguna key.</p>
          )}
          {apiKeysQuery.data && apiKeysQuery.data.length > 0 && (
            <ul>
              {apiKeysQuery.data.map((key) => (
                <li key={key.id} className="li">
                  <div className="grow">
                    <div className="strong mono">{key.label}</div>
                    <div className="small muted">Creada el {formatDateTime(key.created_at)}</div>
                  </div>
                  <span className={`bd ${key.revoked_at ? "bd-o" : "bd-ok"}`}>
                    {key.revoked_at ? "Revocada" : "Activa"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="t-vinc">
        <div className="card-h">
          <div>
            <h2 id="t-vinc" className="card-t">
              <span className="step">2</span>Vincular dispositivo
            </h2>
            <div className="card-s">
              Escribí el código de 6 dígitos que muestra el dispositivo al prenderlo — o registrá
              uno sin certificado para probar.
            </div>
          </div>
          <button type="button" className="btn btn-p" onClick={() => setDrawerOpen(true)}>
            Vincular dispositivo
          </button>
        </div>
      </section>

      {company && (
        <LinkDeviceDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onLinkByCode={(codigo, tipo, ubicacion) => linkEnrollmentMutation.mutate({ codigo, tipo, ubicacion })}
          onCreateManual={(tipo, ubicacion) => createDeviceMutation.mutate({ tipo, ubicacion })}
          linkPending={linkEnrollmentMutation.isPending}
          linkError={pairingError}
          manualPending={createDeviceMutation.isPending}
          manualError={deviceError}
        />
      )}

      {/* Paso 3 — Conectar */}
      <section className="card" aria-labelledby="t-con">
        <div className="card-h">
          <div>
            <h2 id="t-con" className="card-t">
              <span className="step">3</span>Conectar
            </h2>
            <div className="card-s">Una tarjeta por dispositivo con su conexión, pulso y precios.</div>
          </div>
        </div>
        {devicesQuery.data && devicesQuery.data.length === 0 && (
          <p className="muted small">Registrá un dispositivo en el paso 2 para ver acá cómo conectarlo.</p>
        )}
        {devicesQuery.data && devicesQuery.data.length > 0 && (
          <div className="stack">
            {devicesQuery.data.map((device) => (
              <DeviceAccordion key={device.id} empresaId={empresaId} device={device} hasKey={hasActiveKey} />
            ))}
          </div>
        )}
      </section>

      {/* Actividad — sesiones y dinero real por dispositivo, de sessions.estado
          y transactions.monto_centavos. "No aprobadas" depende de que el
          webhook de Efí Pay haya llegado (ver app/api/v1/webhooks.py) —
          puede estar subcontado si no llegó ninguno, nunca sobrecontado. */}
      <section className="card" aria-labelledby="t-act">
        <div className="card-h">
          <h2 id="t-act" className="card-t">
            Actividad
          </h2>
          {statsQuery.data && (
            <span className="muted small">
              {statsQuery.data.devices_online}/{statsQuery.data.devices_total} dispositivos online
            </span>
          )}
        </div>

        {statsQuery.data && (
          <div className="kpis" style={{ marginBottom: 18 }}>
            <div className="kpi" style={{ background: "var(--card2)" }}>
              <div className="kpi-l">Ingresos</div>
              <div className="kpi-v">{formatCentavos(statsQuery.data.ingresos_centavos)}</div>
            </div>
            <div className="kpi" style={{ background: "var(--card2)" }}>
              <div className="kpi-l">Exitosas</div>
              <div className="kpi-v">{statsQuery.data.transacciones_exitosas}</div>
            </div>
            <div className="kpi" style={{ background: "var(--card2)" }}>
              <div className="kpi-l">No aprobadas</div>
              <div className="kpi-v">{statsQuery.data.transacciones_no_aprobadas}</div>
            </div>
          </div>
        )}

        {statsQuery.data && statsQuery.data.sesiones_total === 0 && (
          <p className="muted small">Todavía no se generó ninguna sesión de cobro para esta empresa.</p>
        )}

        {statsQuery.data && statsQuery.data.por_dispositivo.length > 0 && (
          <div className="tw">
            <table className="tbl" style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th>Dispositivo</th>
                  <th>Ingresos</th>
                  <th>Exitosas</th>
                  <th>No aprobadas</th>
                  <th>Sesiones</th>
                </tr>
              </thead>
              <tbody>
                {statsQuery.data.por_dispositivo.map((d) => (
                  <tr key={d.device_id}>
                    <td className="strong">{d.ubicacion ?? DEVICE_TIPO_LABELS[d.tipo]}</td>
                    <td>{formatCentavos(d.ingresos_centavos)}</td>
                    <td>{d.transacciones_exitosas}</td>
                    <td>{d.transacciones_no_aprobadas}</td>
                    <td className="muted">
                      {d.total_sesiones === 0
                        ? "—"
                        : Object.entries(d.sesiones_por_estado)
                            .map(([estado, count]) => `${count} ${SESSION_ESTADO_LABELS[estado] ?? estado}`)
                            .join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Facturación — no es parte del flujo de conexión, va aparte */}
      <section className="card" aria-labelledby="t-sus">
        <div className="card-h">
          <div>
            <h2 id="t-sus" className="card-t">
              Suscripción y facturación
            </h2>
          </div>
          {subscriptionQuery.data && (
            <span className={`bd ${SUBSCRIPTION_ESTADO_BADGE[subscriptionQuery.data.estado]}`}>
              {SUBSCRIPTION_ESTADO_LABELS[subscriptionQuery.data.estado]}
            </span>
          )}
        </div>

        {!subscriptionQuery.isLoading && !subscriptionQuery.data && (
          <div>
            <p className="hint" style={{ marginBottom: 14 }}>
              Esta empresa todavía no tiene suscripción — sin eso, sus dispositivos quedan sin
              licencia (no se bloquean, pero tampoco se pueden suspender por falta de pago).
            </p>

            {plansQuery.data && plansQuery.data.length === 0 && (
              <>
                <p className="hint" style={{ marginBottom: 10 }}>
                  Todavía no hay ningún plan de suscripción creado — creá el primero:
                </p>
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    createPlanMutation.mutate();
                  }}
                  className="row"
                  style={{ gap: 12, marginBottom: 12, alignItems: "flex-end" }}
                >
                  <div className="fld grow">
                    <label className="lbl" htmlFor="plan-nombre">
                      Nombre
                    </label>
                    <input
                      id="plan-nombre"
                      className="inp"
                      value={planNombre}
                      onChange={(e) => setPlanNombre(e.target.value)}
                      placeholder="ej. Plan Starter"
                      required
                    />
                  </div>
                  <div className="fld" style={{ flex: "0 1 160px" }}>
                    <label className="lbl" htmlFor="plan-precio">
                      $/mes (COP)
                    </label>
                    <input
                      id="plan-precio"
                      className="inp"
                      type="number"
                      min="0"
                      value={planPrecio}
                      onChange={(e) => setPlanPrecio(e.target.value)}
                      placeholder="50000"
                      required
                    />
                  </div>
                  <div className="fld" style={{ flex: "0 1 140px" }}>
                    <label className="lbl" htmlFor="plan-max">
                      Máx. dispositivos
                    </label>
                    <input
                      id="plan-max"
                      className="inp"
                      type="number"
                      min="0"
                      value={planMaxDevices}
                      onChange={(e) => setPlanMaxDevices(e.target.value)}
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-p" disabled={createPlanMutation.isPending}>
                    {createPlanMutation.isPending ? "Creando..." : "Crear plan"}
                  </button>
                </form>
                {planError && (
                  <div className="al al-e" style={{ marginBottom: 12 }} role="alert">
                    {planError}
                  </div>
                )}
                <p className="hint">
                  &quot;Máx. dispositivos&quot; es cuántos puede dar de alta la empresa sola desde
                  su propio portal (self-service) — ver <code>/mi-empresa</code>.
                </p>
              </>
            )}

            {plansQuery.data && plansQuery.data.length > 0 && (
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  assignSubscriptionMutation.mutate();
                }}
                className="row"
                style={{ gap: 12, alignItems: "flex-end" }}
              >
                <div className="fld grow">
                  <label className="lbl" htmlFor="plan-select">
                    Plan
                  </label>
                  <select id="plan-select" className="inp" value={selectedPlanId} onChange={(e) => setSelectedPlanId(e.target.value)} required>
                    <option value="" disabled>
                      Elegir plan...
                    </option>
                    {plansQuery.data.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.nombre} — {formatCentavos(plan.precio_mensual_centavos)}/mes
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="btn btn-p" disabled={assignSubscriptionMutation.isPending}>
                  {assignSubscriptionMutation.isPending ? "Asignando..." : "Asignar suscripción"}
                </button>
              </form>
            )}
            {subscriptionError && (
              <div className="al al-e" style={{ marginTop: 12 }} role="alert">
                {subscriptionError}
              </div>
            )}
          </div>
        )}

        {subscriptionQuery.data && (
          <div>
            <div className="row" style={{ gap: 24, marginBottom: 18 }}>
              <div>
                <div className="eyebrow">Plan</div>
                <div className="strong" style={{ fontSize: 18, marginTop: 4 }}>
                  {currentPlan?.nombre ?? "Plan"}
                </div>
              </div>
              <div>
                <div className="eyebrow">Precio</div>
                <div className="strong" style={{ fontSize: 18, marginTop: 4 }}>
                  {currentPlan ? `${formatCentavos(currentPlan.precio_mensual_centavos)} / mes` : "—"}
                </div>
              </div>
              <div>
                <div className="eyebrow">Máx. dispositivos</div>
                <div className="strong" style={{ fontSize: 18, marginTop: 4 }}>
                  {currentPlan?.max_devices ?? "—"}
                </div>
              </div>
              <div>
                <div className="eyebrow">Próximo cobro</div>
                <div className="strong" style={{ fontSize: 18, marginTop: 4 }}>
                  {formatDateTime(subscriptionQuery.data.proximo_cobro_at)}
                </div>
              </div>
            </div>

            {invoicesQuery.data && invoicesQuery.data.length === 0 && (
              <p className="muted small">
                Todavía no se generó ninguna factura — <code>billing-worker</code> corre a diario
                (03:00), o se puede disparar a mano (ver README).
              </p>
            )}
            {invoicesQuery.data && invoicesQuery.data.length > 0 && (
              <div className="tw">
                <table className="tbl" style={{ minWidth: 560 }}>
                  <thead>
                    <tr>
                      <th>Período</th>
                      <th>Monto</th>
                      <th>Estado</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {invoicesQuery.data.map((invoice) => (
                      <tr key={invoice.id}>
                        <td>{invoice.periodo}</td>
                        <td>{formatCentavos(invoice.monto_centavos)}</td>
                        <td>
                          <span className={`bd ${INVOICE_ESTADO_BADGE[invoice.estado]}`}>{INVOICE_ESTADO_LABELS[invoice.estado]}</span>
                        </td>
                        <td>
                          {invoice.estado !== "pagada" && (
                            <button
                              type="button"
                              className="btn btn-s"
                              style={{ minHeight: 40 }}
                              onClick={() => payInvoiceMutation.mutate(invoice.id)}
                              disabled={payInvoiceMutation.isPending}
                            >
                              Marcar pagada
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {invoiceError && (
              <div className="al al-e" style={{ marginTop: 12 }} role="alert">
                {invoiceError}
              </div>
            )}
          </div>
        )}
        <p className="hint" style={{ marginTop: 12 }}>
          Sin suscripción activa, acá aparece el formulario para crear un plan o asignar uno
          existente.
        </p>
      </section>

      {/* Zona de peligro */}
      <section className="card" style={{ borderColor: "var(--err)" }} aria-labelledby="t-pel">
        <div className="row" style={{ justifyContent: "space-between", gap: 16 }}>
          <div style={{ flex: "1 1 320px" }}>
            <h2 id="t-pel" className="card-t" style={{ color: "var(--err)" }}>
              Zona de peligro
            </h2>
            <p className="hint" style={{ marginTop: 6 }}>
              Eliminar la empresa borra sus accesos, dispositivos y planes. No se puede deshacer.
            </p>
          </div>
          <button type="button" className="btn btn-d btn-lg" onClick={() => setShowDeleteCompany(true)}>
            Eliminar empresa
          </button>
        </div>
      </section>

      {showDeleteCompany && company && (
        <ConfirmDeleteDialog
          title="Eliminar empresa"
          description={`Esto borra "${company.nombre}" para siempre — todos sus dispositivos, sesiones, transacciones, usuarios, api keys, suscripción y facturas. No se puede deshacer.`}
          confirmPhrase={company.nombre}
          confirmLabel="Escribí el nombre de la empresa para confirmar"
          confirmButtonLabel="Eliminar empresa"
          pending={deleteCompanyMutation.isPending}
          error={deleteCompanyError}
          onClose={() => setShowDeleteCompany(false)}
          onConfirm={() => deleteCompanyMutation.mutate(company.nombre)}
        />
      )}
    </AdmShell>
  );
}

export default function CompanyDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <AuthGuard roles={["super_admin"]}>
      <CompanyDetailContent empresaId={params.id} />
    </AuthGuard>
  );
}
