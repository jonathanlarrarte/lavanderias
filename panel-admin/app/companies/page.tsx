"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { AdmShell } from "@/components/AdmShell";
import { AuthGuard } from "@/components/AuthGuard";
import { ProximoCobroCell } from "@/components/ProximoCobroCell";
import { SubscriptionBadge } from "@/components/SubscriptionBadge";
import { api, ApiError } from "@/lib/api";
import { AMBIENTE_BADGE, AMBIENTE_LABELS, RUBRO_LABELS } from "@/lib/format";
import type { Company, CompanyAmbiente, CompanyRubro } from "@/lib/types";

function RubroCell({ company }: { company: Company }) {
  const queryClient = useQueryClient();
  const updateRubroMutation = useMutation({
    mutationFn: (newRubro: CompanyRubro) => api.updateCompanyRubro(company.id, newRubro),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["companies"] }),
  });

  return (
    <select
      className="inp"
      aria-label={`Rubro de ${company.nombre}`}
      style={{ minHeight: 40, width: 160 }}
      value={company.rubro}
      onChange={(e) => updateRubroMutation.mutate(e.target.value as CompanyRubro)}
      disabled={updateRubroMutation.isPending}
    >
      {Object.entries(RUBRO_LABELS).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  );
}

function CompaniesPageContent() {
  const queryClient = useQueryClient();
  const companiesQuery = useQuery({ queryKey: ["companies"], queryFn: api.listCompanies });
  const devicesQuery = useQuery({ queryKey: ["admin", "devices"], queryFn: api.listAllDevices });

  const companies = companiesQuery.data ?? [];
  const devices = devicesQuery.data ?? [];

  const [nombre, setNombre] = useState("");
  const [nit, setNit] = useState("");
  const [ambiente, setAmbiente] = useState<CompanyAmbiente>("prueba");
  const [rubro, setRubro] = useState<CompanyRubro>("lavanderia");
  const [adminEmail, setAdminEmail] = useState("");
  const [efipayClientId, setEfipayClientId] = useState("");
  const [efipayClientSecret, setEfipayClientSecret] = useState("");
  const [efipayWebhookToken, setEfipayWebhookToken] = useState("");
  const [efipayOfficeId, setEfipayOfficeId] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);

  const createMutation = useMutation({
    mutationFn: () =>
      api.createCompany(nombre, nit, ambiente, rubro, adminEmail, {
        efipay_client_id: efipayClientId || undefined,
        efipay_client_secret: efipayClientSecret || undefined,
        efipay_webhook_token: efipayWebhookToken || undefined,
        efipay_office_id: efipayOfficeId || undefined,
      }),
    onSuccess: (company) => {
      setNombre("");
      setNit("");
      setAmbiente("prueba");
      setRubro("lavanderia");
      setAdminEmail("");
      setEfipayClientId("");
      setEfipayClientSecret("");
      setEfipayWebhookToken("");
      setEfipayOfficeId("");
      setFormError(null);
      setCreated({ email: company.admin_email, password: company.admin_temp_password });
      queryClient.invalidateQueries({ queryKey: ["companies"] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : "Error creando la empresa");
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    createMutation.mutate();
  }

  return (
    <AdmShell>
      <header className="ph">
        <div>
          <h1 className="ph-t">Empresas</h1>
          <p className="ph-s">Dá de alta negocios nuevos y administrá los que ya están.</p>
        </div>
      </header>

      <section className="card" aria-labelledby="t-nueva">
        <div className="card-h">
          <h2 id="t-nueva" className="card-t">
            Nueva empresa
          </h2>
        </div>

        {created && (
          <div className="al al-ok" style={{ marginBottom: 18, flexDirection: "column", alignItems: "stretch", gap: 10 }}>
            <div>
              Guardá esta contraseña ahora y pasásela a la empresa — no se vuelve a mostrar:
            </div>
            <div className="secret">
              <span>{created.email} · {created.password}</span>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))" }}>
            <div className="fld">
              <label className="lbl" htmlFor="n">
                Nombre
              </label>
              <input
                id="n"
                className="inp"
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="ej. Lavandería Centro"
              />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="nit">
                NIT
              </label>
              <input
                id="nit"
                className="inp"
                type="text"
                required
                value={nit}
                onChange={(e) => setNit(e.target.value)}
                placeholder="900.123.456-7"
              />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="em">
                Correo del administrador
              </label>
              <input
                id="em"
                className="inp"
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="admin@empresa.com"
              />
              <span className="hint">Con este correo se crea su primer acceso.</span>
            </div>
            <div className="fld">
              <span className="lbl">Ambiente</span>
              <div className="seg" role="group" aria-label="Ambiente" style={{ alignSelf: "flex-start" }}>
                <button type="button" className={ambiente === "prueba" ? "on" : ""} onClick={() => setAmbiente("prueba")}>
                  Prueba
                </button>
                <button type="button" className={ambiente === "produccion" ? "on" : ""} onClick={() => setAmbiente("produccion")}>
                  Producción
                </button>
              </div>
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="rub">
                Rubro
              </label>
              <select id="rub" className="inp" value={rubro} onChange={(e) => setRubro(e.target.value as CompanyRubro)}>
                {Object.entries(RUBRO_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <span className="hint">Define qué tipos de dispositivo puede dar de alta la empresa.</span>
            </div>
          </div>

          <details className="acc" style={{ marginTop: 20 }}>
            <summary>
              <span className="strong" style={{ fontSize: 14 }}>
                Credenciales de Efí Pay
              </span>
              <span className="bd bd-o">Opcional</span>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginLeft: "auto", color: "var(--muted)" }}>
                <path d="M6 9l6 6 6-6" />
              </svg>
            </summary>
            <div className="acc-b">
              <p className="hint">
                Cada empresa es su propia recaudadora — estas son SUS credenciales de Efí Pay, no
                las de la plataforma. Se pueden dejar vacías y cargar después desde el detalle de
                la empresa; hasta entonces su checkout cae al mock explícito.
              </p>
              <div className="row">
                <div className="fld" style={{ flex: "1 1 160px" }}>
                  <label className="lbl" htmlFor="eci">
                    Client ID
                  </label>
                  <input id="eci" className="inp" value={efipayClientId} onChange={(e) => setEfipayClientId(e.target.value)} />
                </div>
                <div className="fld" style={{ flex: "1 1 200px" }}>
                  <label className="lbl" htmlFor="ecs">
                    Client secret
                  </label>
                  <input id="ecs" className="inp" type="password" value={efipayClientSecret} onChange={(e) => setEfipayClientSecret(e.target.value)} />
                </div>
                <div className="fld" style={{ flex: "1 1 200px" }}>
                  <label className="lbl" htmlFor="ewt">
                    Webhook token
                  </label>
                  <input id="ewt" className="inp" type="password" value={efipayWebhookToken} onChange={(e) => setEfipayWebhookToken(e.target.value)} />
                </div>
                <div className="fld" style={{ flex: "1 1 140px" }}>
                  <label className="lbl" htmlFor="eoi">
                    Office ID
                  </label>
                  <input id="eoi" className="inp" value={efipayOfficeId} onChange={(e) => setEfipayOfficeId(e.target.value)} />
                </div>
              </div>
            </div>
          </details>

          <div className="row" style={{ marginTop: 20, justifyContent: "space-between" }}>
            <div className="al al-i" style={{ flex: "1 1 320px" }}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8h.01M11 12h1v4h1" />
              </svg>
              Al crearla vas a ver una contraseña temporal. Se muestra una sola vez.
            </div>
            <button type="submit" className="btn btn-p btn-lg" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Creando..." : "Crear empresa"}
            </button>
          </div>
          {formError && (
            <div className="al al-e" style={{ marginTop: 14 }} role="alert">
              {formError}
            </div>
          )}
        </form>
      </section>

      <section className="card" style={{ padding: 0, overflow: "hidden" }} aria-labelledby="t-lista">
        <div className="card-h" style={{ margin: 0, padding: "20px 22px" }}>
          <div>
            <h2 id="t-lista" className="card-t">
              Todas las empresas
            </h2>
            <div className="card-s">{companies.length} empresas</div>
          </div>
        </div>

        {companies.length === 0 ? (
          <div className="empty" style={{ margin: 20, borderRadius: 16 }}>
            Todavía no hay empresas — creá la primera arriba.
          </div>
        ) : (
          <div className="tw">
            <table className="tbl" style={{ minWidth: 980 }}>
              <thead>
                <tr>
                  <th>Empresa</th>
                  <th>Ambiente</th>
                  <th>Rubro</th>
                  <th>Dispositivos</th>
                  <th>Efí Pay</th>
                  <th>Suscripción</th>
                  <th>Próximo cobro</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {companies.map((company) => {
                  const deviceCount = devices.filter((d) => d.empresa_id === company.id).length;
                  return (
                    <tr key={company.id}>
                      <td>
                        <Link href={`/companies/${company.id}`} className="strong" style={{ color: "var(--accent)" }}>
                          {company.nombre}
                        </Link>
                        <div className="small muted">NIT {company.nit}</div>
                      </td>
                      <td>
                        <span className={`bd ${AMBIENTE_BADGE[company.ambiente]}`}>
                          {AMBIENTE_LABELS[company.ambiente]}
                        </span>
                      </td>
                      <td>
                        <RubroCell company={company} />
                      </td>
                      <td>{deviceCount}</td>
                      <td>
                        <span className={`bd ${company.efipay_configured ? "bd-ok" : "bd-o"}`}>
                          {company.efipay_configured ? "Configurada" : "Sin cargar"}
                        </span>
                      </td>
                      <td>
                        <SubscriptionBadge empresaId={company.id} />
                      </td>
                      <td className="muted">
                        <ProximoCobroCell empresaId={company.id} />
                      </td>
                      <td>
                        <Link href={`/companies/${company.id}`} className="btn btn-s" style={{ minHeight: 40 }}>
                          Gestionar
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="muted small">
        El cobro real todavía es manual (marcar una factura como pagada) — <code>billing-worker</code>{" "}
        genera y vence facturas solo, pero cobrarlas de verdad depende de Preapproval de Mercado
        Pago, sin activar todavía.
      </p>
    </AdmShell>
  );
}

export default function CompaniesPage() {
  return (
    <AuthGuard roles={["super_admin"]}>
      <CompaniesPageContent />
    </AuthGuard>
  );
}
