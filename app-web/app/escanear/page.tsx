"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ElegirMaquina } from "@/components/ElegirMaquina";
import { animDe, Maquina } from "@/components/Maquina";
import { api, ApiError } from "@/lib/api";
import { refDeQr } from "@/lib/format";
import { useSesion } from "@/lib/sesion";
import type { Maquina as M } from "@/lib/types";

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

const PILL: Record<string, string> = { libre: "verde", en_uso: "agua", sin_conexion: "gris", fuera_de_servicio: "rojo" };
const esquina = (pos: React.CSSProperties, radio: string): React.CSSProperties => ({
  position: "absolute", width: 44, height: 44, borderColor: "#3BD0E3", borderStyle: "solid", borderWidth: 0, borderRadius: radio, zIndex: 3, ...pos,
});

export default function Escanear() {
  const router = useRouter();
  useSesion();
  const video = useRef<HTMLVideoElement>(null);
  const [camara, setCamara] = useState<"pidiendo" | "activa" | "sin_permiso" | "no_disponible">("pidiendo");
  const [codigo, setCodigo] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [encontrada, setEncontrada] = useState<M | null>(null);
  const ocupado = useRef(false);

  const buscar = useCallback(async (ref: string) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setBuscando(true);
    setError(null);
    try {
      const m = await api.maquina(ref);
      if ("vibrate" in navigator) navigator.vibrate?.(40);
      setEncontrada(m);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? `No encontramos la máquina ${ref} en tu lavandería.` : err instanceof ApiError ? err.message : "No pudimos buscar la máquina.");
      ocupado.current = false;
    } finally {
      setBuscando(false);
    }
  }, []);

  // Cámara + lectura continua del QR.
  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let vivo = true;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setCamara("no_disponible");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      } catch (e) {
        return setCamara((e as DOMException)?.name === "NotAllowedError" ? "sin_permiso" : "no_disponible");
      }
      if (!vivo || !video.current) return;
      video.current.srcObject = stream;
      await video.current.play().catch(() => undefined);
      setCamara("activa");

      const W = window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector };
      const nativo = W.BarcodeDetector ? new W.BarcodeDetector({ formats: ["qr_code"] }) : null;
      const jsQR = nativo ? null : (await import("jsqr")).default;
      const lienzo = document.createElement("canvas");
      const ctx = lienzo.getContext("2d", { willReadFrequently: true });
      const leer = async () => {
        if (!vivo) return;
        const v = video.current;
        if (v && v.readyState >= 2 && !ocupado.current) {
          let texto: string | null = null;
          try {
            if (nativo) texto = (await nativo.detect(v))[0]?.rawValue ?? null;
            else if (jsQR && ctx) {
              const w = 480;
              const h = Math.round((v.videoHeight / v.videoWidth) * w) || 480;
              lienzo.width = w;
              lienzo.height = h;
              ctx.drawImage(v, 0, 0, w, h);
              texto = jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data ?? null;
            }
          } catch {
            // cuadro ilegible: se sigue intentando
          }
          const ref = texto ? refDeQr(texto) : null;
          if (ref) await buscar(ref);
          else if (texto) setError("Ese QR no es de una máquina SpinPay.");
        }
        timer = setTimeout(leer, 250);
      };
      leer();
    })();
    return () => {
      vivo = false;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [buscar]);

  function manual(e: FormEvent) {
    e.preventDefault();
    const ref = refDeQr(codigo) ?? codigo.trim().toUpperCase();
    if (ref) buscar(ref);
  }

  return (
    <main className="app oscuro">
      <div className="top">
        <Link href="/" className="atras" aria-label="Cerrar">
          ✕
        </Link>
        <h1 className="disp" style={{ fontSize: 22 }}>
          Escanear máquina
        </h1>
      </div>

      <div style={{ margin: "34px auto 0", width: 280, height: 300, position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span style={{ ...esquina({ top: 0, left: 0 }, "16px 0 0 0"), borderTopWidth: 4, borderLeftWidth: 4 }} />
        <span style={{ ...esquina({ top: 0, right: 0 }, "0 16px 0 0"), borderTopWidth: 4, borderRightWidth: 4 }} />
        <span style={{ ...esquina({ bottom: 0, left: 0 }, "0 0 0 16px"), borderBottomWidth: 4, borderLeftWidth: 4 }} />
        <span style={{ ...esquina({ bottom: 0, right: 0 }, "0 0 16px 0"), borderBottomWidth: 4, borderRightWidth: 4 }} />
        <video
          ref={video}
          playsInline
          muted
          style={{ position: "absolute", inset: 10, width: 260, height: 280, objectFit: "cover", borderRadius: 18, opacity: camara === "activa" ? 1 : 0, transition: "opacity .4s" }}
        />
        {camara === "activa" ? (
          <span style={{ position: "absolute", left: 18, right: 18, top: 20, height: 3, borderRadius: 2, background: "#3BD0E3", boxShadow: "0 0 12px #3BD0E3", zIndex: 2, animation: "sweep 2.2s ease-in-out infinite" }} />
        ) : (
          <div style={{ position: "relative", width: 230, height: 230, borderRadius: "50%", border: "2px solid rgba(59,208,227,.25)", display: "grid", placeItems: "center" }}>
            <span style={{ position: "absolute", inset: 0, borderRadius: "50%", border: "2px solid #1FB6C9", animation: "ripple 2.4s ease-out infinite" }} />
            <Maquina tipo="lavadora" estado="free" ancho={110} />
          </div>
        )}
      </div>
      <p style={{ marginTop: 28, textAlign: "center", font: "600 15px var(--f-body)", color: "#C9E6EE", padding: "0 24px" }}>
        {camara === "activa"
          ? "Apunta al código QR de la máquina"
          : camara === "pidiendo"
            ? "Activando la cámara..."
            : camara === "sin_permiso"
              ? "Sin permiso para la cámara. Actívalo en el navegador o escribe el código."
              : "Tu navegador no deja usar la cámara aquí. Escribe el código."}
      </p>

      <form onSubmit={manual} style={{ marginTop: "auto", padding: "24px 20px calc(30px + var(--safe-b))", display: "flex", flexDirection: "column", gap: 12 }}>
        {error && (
          <div className="al err" role="alert">
            {error}
          </div>
        )}
        <span style={{ font: "600 13px var(--f-body)", color: "#8FB3C2", textAlign: "center" }}>¿No lee el código? Escríbelo (está en la máquina)</span>
        <div style={{ display: "flex", gap: 10 }}>
          <input
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.toUpperCase())}
            placeholder="LV-0000"
            maxLength={8}
            aria-label="Código de la máquina"
            autoCapitalize="characters"
            style={{ flex: 1, minWidth: 0, height: 54, borderRadius: 18, border: "1.5px solid rgba(255,255,255,.25)", background: "rgba(255,255,255,.06)", color: "#fff", font: "700 18px var(--f-body)", letterSpacing: ".08em", padding: "0 18px", outline: "none" }}
          />
          <button type="submit" className="btn cian" style={{ width: "auto", height: 54, padding: "0 22px", fontSize: 16 }} disabled={buscando || codigo.trim().length < 3}>
            {buscando ? "..." : "Buscar"}
          </button>
        </div>
      </form>

      {encontrada && (
        <>
          <div onClick={() => { setEncontrada(null); ocupado.current = false; }} style={{ position: "fixed", inset: 0, zIndex: 25, background: "rgba(5,6,13,.4)" }} />
          {(encontrada.grupo?.length ?? 0) > 1 ? (
          <div className="hoja" role="dialog" aria-label="Elige lavadora o secadora">
            <span className="disp" style={{ fontSize: 22, textAlign: "center" }}>
              ¿Lavar o secar?
            </span>
            {encontrada.sede && (
              <span className="sub" style={{ textAlign: "center", marginTop: -8 }}>
                📍 {encontrada.sede}
              </span>
            )}
            <ElegirMaquina
              grupo={encontrada.grupo ?? []}
              elegir={(g) => router.push(g.ciclo_propio && !g.disponible ? "/ciclo" : `/m/${encodeURIComponent(g.codigo)}?e=1`)}
            />
            <button className="link" type="button" onClick={() => { setEncontrada(null); ocupado.current = false; setError(null); }}>
              Escanear otra
            </button>
          </div>
          ) : (
          <div className="hoja" role="dialog" aria-label="Máquina encontrada">
            <div className="blanda" style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 18px", background: encontrada.tipo === "secadora" ? "#FFF1EA" : undefined }}>
              <Maquina tipo={encontrada.tipo} estado={animDe(encontrada.estado)} ancho={70} />
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
                <span className="disp" style={{ fontSize: 20 }}>
                  {encontrada.nombre}
                </span>
                <span className="sub small">
                  {encontrada.codigo}
                  {encontrada.sede ? ` · 📍 ${encontrada.sede}` : ""}
                </span>
                <span className={`pill ${PILL[encontrada.estado]}`} style={{ alignSelf: "flex-start" }}>
                  {encontrada.estado_texto}
                </span>
              </div>
            </div>
            <button className="btn" type="button" onClick={() => router.push(`/m/${encodeURIComponent(encontrada.codigo)}`)}>
              {encontrada.disponible ? "Elegir ciclo" : "Ver máquina"}
            </button>
            <button className="link" type="button" onClick={() => { setEncontrada(null); ocupado.current = false; setError(null); }}>
              Escanear otra
            </button>
          </div>
          )}
        </>
      )}
    </main>
  );
}
