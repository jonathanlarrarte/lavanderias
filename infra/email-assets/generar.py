"""Genera los GIFs animados de los correos de SpinPay.

    python3 infra/email-assets/generar.py        # escribe infra/email-assets/v1/*.gif

Los correos no pueden ejecutar animaciones CSS en Gmail ni Outlook, así que
el movimiento va en GIFs (Outlook de escritorio muestra solo el primer
cuadro: cada animación arranca en una pose que se entiende sola). Estilo de
designs/wallet-v2: máquinas de línea con contorno azul marino, tambor cian,
badges de estado. Se dibuja a 4x y se reduce para tener bordes suaves; el
fondo es plano e igual al de la tarjeta del correo, así no hace falta
transparencia (que en GIF deja bordes dentados).

Solo necesita Pillow. Si cambias un dibujo, sube la versión de la carpeta
(v1 -> v2) y EMAIL_ASSETS_VERSION en payments-worker, para que los clientes
de correo no sigan mostrando la copia vieja en caché.
"""

from __future__ import annotations

import math
import random
import sys
from collections.abc import Callable
from pathlib import Path

from PIL import Image, ImageDraw

SALIDA = Path(__file__).parent / "v1"
SS = 4  # supersampling

# Paleta de designs/wallet-v2
NAVY = "#0E2A3B"
TEAL = "#0B6A88"
CYAN = "#3BD0E3"
CYAN_2 = "#1FB6C9"
GLASS = "#C9E6EE"
GLASS_2 = "#E3F4F8"
WHITE = "#FFFFFF"
GREEN = "#22B07D"
MINT = "#7FE0BC"
AMBER = "#F2B134"
CORAL = "#FF7A59"
CORAL_SOFT = "#FFD3C4"
VIOLET = "#8B6CFF"
RED = "#D92D20"
SLATE = "#9DB4BE"
BG_AGUA = "#EAF5F8"
BG_CALOR = "#FFF1EA"
BG_PAGINA = "#F2F8FA"


def hex2rgb(h) -> tuple[int, int, int]:
    if isinstance(h, tuple):
        return h
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def mezcla(a: str, b: str, t: float) -> tuple[int, int, int]:
    ra, rb = hex2rgb(a), hex2rgb(b)
    return tuple(round(x + (y - x) * max(0.0, min(1.0, t))) for x, y in zip(ra, rb))  # type: ignore[return-value]


def ease(t: float) -> float:
    return (1 - math.cos(math.pi * max(0.0, min(1.0, t)))) / 2


def back_out(t: float) -> float:
    t = max(0.0, min(1.0, t))
    c = 1.70158
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2


class Lienzo:
    """Dibuja en unidades del tamaño final; internamente todo va por SS."""

    def __init__(self, w: int, h: int, fondo: str):
        self.w, self.h = w, h
        self.img = Image.new("RGB", (w * SS, h * SS), fondo)
        self.d = ImageDraw.Draw(self.img)

    def _c(self, c):  # color hex o tupla
        return hex2rgb(c) if isinstance(c, str) else c

    def rrect(self, x, y, w, h, r, fill=None, outline=None, width=0.0):
        self.d.rounded_rectangle(
            [x * SS, y * SS, (x + w) * SS, (y + h) * SS],
            radius=r * SS,
            fill=self._c(fill) if fill else None,
            outline=self._c(outline) if outline else None,
            width=round(width * SS),
        )

    def circle(self, cx, cy, r, fill=None, outline=None, width=0.0):
        if r <= 0:
            return
        self.d.ellipse(
            [(cx - r) * SS, (cy - r) * SS, (cx + r) * SS, (cy + r) * SS],
            fill=self._c(fill) if fill else None,
            outline=self._c(outline) if outline else None,
            width=round(width * SS),
        )

    def ellipse(self, cx, cy, rx, ry, fill=None, outline=None, width=0.0):
        self.d.ellipse(
            [(cx - rx) * SS, (cy - ry) * SS, (cx + rx) * SS, (cy + ry) * SS],
            fill=self._c(fill) if fill else None,
            outline=self._c(outline) if outline else None,
            width=round(width * SS),
        )

    def line(self, pts, color, width):
        self.d.line([(x * SS, y * SS) for x, y in pts], fill=self._c(color), width=round(width * SS), joint="curve")
        # puntas redondeadas
        for x, y in (pts[0], pts[-1]):
            self.circle(x, y, width / 2, fill=color)

    def arc(self, cx, cy, r, a0, a1, color, width):
        self.d.arc(
            [(cx - r) * SS, (cy - r) * SS, (cx + r) * SS, (cy + r) * SS],
            a0,
            a1,
            fill=self._c(color),
            width=round(width * SS),
        )

    def poly(self, pts, fill=None, outline=None, width=0.0):
        self.d.polygon(
            [(x * SS, y * SS) for x, y in pts],
            fill=self._c(fill) if fill else None,
            outline=self._c(outline) if outline else None,
            width=round(width * SS),
        )

    def poly_en_circulo(self, cx, cy, r, pts, color):
        """Polígono recortado a un círculo (el brillo que cruza el vidrio)."""
        m1 = Image.new("L", self.img.size, 0)
        ImageDraw.Draw(m1).ellipse([(cx - r) * SS, (cy - r) * SS, (cx + r) * SS, (cy + r) * SS], fill=255)
        m2 = Image.new("L", self.img.size, 0)
        ImageDraw.Draw(m2).polygon([(x * SS, y * SS) for x, y in pts], fill=255)
        from PIL import ImageChops

        self.img.paste(self._c(color), mask=ImageChops.multiply(m1, m2))

    def frame(self) -> Image.Image:
        return self.img.resize((self.w, self.h), Image.LANCZOS)


def rot(pts, cx, cy, ang):
    c, s = math.cos(ang), math.sin(ang)
    return [(cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c) for x, y in pts]


# ---------------------------------------------------------------- piezas


def estrella(L: Lienzo, cx, cy, r, color):
    """Destello de 4 puntas (el ✦ del diseño)."""
    if r <= 0.3:
        return
    k = r * 0.28
    L.poly([(cx, cy - r), (cx + k, cy - k), (cx + r, cy), (cx + k, cy + k), (cx, cy + r), (cx - k, cy + k), (cx - r, cy), (cx - k, cy - k)], fill=color)


def burbuja(L: Lienzo, cx, cy, r, color=CYAN, fondo=WHITE):
    L.circle(cx, cy, r, fill=fondo, outline=color, width=max(1.2, r * 0.22))
    L.circle(cx - r * 0.35, cy - r * 0.35, r * 0.22, fill=color)


def maquina(
    L: Lienzo,
    cx: float,
    cy: float,
    s: float = 1.0,
    *,
    giro: float = 0.0,
    led: str = GREEN,
    led_on: bool = True,
    ropa: tuple[str, str, str] = (TEAL, CYAN, NAVY),
    anillo: str = CYAN,
    vidrio: str = GLASS,
    contorno: str = NAVY,
    cuerpo: str = WHITE,
    agua: float | None = None,
    brillo: float | None = None,
    display: str | None = None,
):
    """Lavadora/secadora del diseño, centrada en (cx, cy); s=1 mide 108x128."""
    w, h = 108 * s, 128 * s
    x, y = cx - w / 2, cy - h / 2
    sw = 4.2 * s
    # sombra suave
    L.ellipse(cx, y + h + 9 * s, w * 0.42, 5 * s, fill=mezcla(NAVY, "#FFFFFF", 0.88))
    L.rrect(x, y, w, h, 16 * s, fill=cuerpo, outline=contorno, width=sw)
    # panel
    py = y + 26 * s
    L.line([(x + 2 * s, py), (x + w - 2 * s, py)], contorno, 3.2 * s)
    L.circle(x + 17 * s, y + 13.5 * s, 6.2 * s, fill=cuerpo, outline=contorno, width=3 * s)
    L.line([(x + 17 * s, y + 9.5 * s), (x + 17 * s, y + 13 * s)], contorno, 2.4 * s)
    L.rrect(x + 30 * s, y + 9.5 * s, 26 * s, 8.5 * s, 4.2 * s, fill=display or cuerpo, outline=contorno, width=2.8 * s)
    if led_on:
        L.circle(x + w - 16 * s, y + 13.5 * s, 4.6 * s, fill=led)
    else:
        L.circle(x + w - 16 * s, y + 13.5 * s, 4.6 * s, fill=mezcla(led, "#FFFFFF", 0.65))
    # puerta
    dcx, dcy = cx, y + 26 * s + (h - 26 * s) / 2 + 1 * s
    R = 37 * s
    L.circle(dcx, dcy, R, fill=cuerpo, outline=contorno, width=sw)
    L.circle(dcx, dcy, R - 7.5 * s, fill=vidrio)
    L.circle(dcx, dcy, R - 7.5 * s, outline=anillo, width=5.2 * s)
    # agua (ola que sube y baja dentro del vidrio)
    if agua is not None:
        ri = R - 10 * s
        nivel = dcy + ri * (0.15 + 0.08 * math.sin(agua))
        pts = []
        for i in range(41):
            px = dcx - ri + 2 * ri * i / 40
            pts.append((px, nivel + 2.6 * s * math.sin(agua * 2 + i / 40 * math.tau * 1.4)))
        # recorte del círculo: puntos por debajo de la ola, dentro del círculo
        fondo = []
        for i in range(41):
            ang = math.pi * i / 40
            fondo.append((dcx + ri * math.cos(ang), dcy + ri * math.sin(ang)))
        agua_pts = [p for p in pts if (p[0] - dcx) ** 2 + (p[1] - dcy) ** 2 < ri * ri]
        if agua_pts:
            L.poly(agua_pts + fondo, fill=mezcla(CYAN, "#FFFFFF", 0.45))
    # ropa girando: tres bolitas sobre una órbita
    orb = 13 * s
    for i, (col, rr) in enumerate(zip(ropa, (8.6, 7.4, 4.6))):
        a = giro + i * 2.25
        L.circle(dcx + orb * math.cos(a), dcy + orb * math.sin(a) * 0.92, rr * s, fill=col)
    # reflejo del vidrio
    L.arc(dcx, dcy, R - 14 * s, 200, 245, WHITE, 3.4 * s)
    if brillo is not None:
        # barrido de luz diagonal por el vidrio
        bx = dcx - R + 2 * R * brillo
        ri = R - 10 * s
        L.poly_en_circulo(dcx, dcy, ri, [(bx + 4 * s, dcy - R), (bx + 16 * s, dcy - R), (bx - 6 * s, dcy + R), (bx - 18 * s, dcy + R)], mezcla(WHITE, vidrio, 0.2))
    return dcx, dcy, x, y, w, h


def badge(L: Lienzo, cx, cy, r, color, icono: str, t: float = 0.0, borde: str = WHITE):
    L.circle(cx, cy, r + 2.6, fill=borde)
    L.circle(cx, cy, r, fill=color)
    k = r / 10
    if icono == "check":
        L.line([(cx - 4.6 * k, cy + 0.2 * k), (cx - 1.2 * k, cy + 3.6 * k), (cx + 5 * k, cy - 3.6 * k)], WHITE, 2.6 * k)
    elif icono == "reloj":
        L.circle(cx, cy, 6.2 * k, outline=WHITE, width=1.9 * k)
        a = t * math.tau - math.pi / 2
        L.line([(cx, cy), (cx + 4.4 * k * math.cos(a), cy + 4.4 * k * math.sin(a))], WHITE, 1.9 * k)
        a2 = t * math.tau / 12 - math.pi / 2 + 1.1
        L.line([(cx, cy), (cx + 3 * k * math.cos(a2), cy + 3 * k * math.sin(a2))], WHITE, 1.9 * k)
    elif icono == "info":
        L.circle(cx, cy - 4.4 * k, 1.5 * k, fill=WHITE)
        L.line([(cx, cy - 0.8 * k), (cx, cy + 4.8 * k)], WHITE, 2.6 * k)
    elif icono == "mas":
        L.line([(cx - 4.6 * k, cy), (cx + 4.6 * k, cy)], WHITE, 2.6 * k)
        L.line([(cx, cy - 4.6 * k), (cx, cy + 4.6 * k)], WHITE, 2.6 * k)
    elif icono == "wifi":
        for i, rr in enumerate((7.2, 4.4)):
            L.arc(cx, cy + 3.6 * k, rr * k, 225, 315, WHITE, 1.8 * k)
        L.circle(cx, cy + 3.4 * k, 1.5 * k, fill=WHITE)


def ondas(L: Lienzo, cx, cy, r0, r1, t, color, fondo, n=2, ancho=2.6):
    """Anillos que se expanden y se desvanecen (el 'ondas' de los estados)."""
    for i in range(n):
        u = (t + i / n) % 1.0
        r = r0 + (r1 - r0) * u
        L.circle(cx, cy, r, outline=mezcla(color, fondo, ease(u) * 0.95 + 0.05), width=ancho)


CONFETI = [CYAN, CORAL, AMBER, GREEN, VIOLET, TEAL]


def confeti(L: Lienzo, t: float, semilla: int, n: int, ancho: int, alto: int, cerca: tuple[float, float, float] | None = None):
    rnd = random.Random(semilla)
    for _ in range(n):
        x0 = rnd.uniform(0, ancho)
        fase = rnd.random()
        vel = rnd.choice((1, 1, 2))
        y = ((fase + t * vel) % 1.0) * (alto + 30) - 15
        x = x0 + 8 * math.sin((t * vel + fase) * math.tau * 2)
        if cerca and math.hypot(x - cerca[0], y - cerca[1]) < cerca[2]:
            continue
        col = rnd.choice(CONFETI)
        ang = (t * vel * rnd.choice((-1, 1)) + fase) * math.tau * 2
        tipo = rnd.random()
        if tipo < 0.55:
            w, h = rnd.uniform(7, 11), rnd.uniform(3.4, 4.6)
            pts = [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)]
            # giro 3D aproximado: el ancho "respira"
            esc = abs(math.cos(ang * 0.7)) * 0.75 + 0.25
            pts = [(x + (px - x) * esc, py) for px, py in pts]
            L.poly(rot(pts, x, y, ang), fill=col)
        elif tipo < 0.85:
            L.circle(x, y, rnd.uniform(2.6, 4), fill=col)
        else:
            estrella(L, x, y, rnd.uniform(5, 8), col)


def destellos(L: Lienzo, t: float, puntos, color=AMBER):
    for i, (x, y, r) in enumerate(puntos):
        u = (t + i * 0.37) % 1.0
        esc = math.sin(u * math.pi) ** 2
        estrella(L, x, y, r * esc, color)


# ---------------------------------------------------------------- escenas

W, H = 520, 260  # tamaño final del hero (se muestra a 520x260 o menos)


def escena_espera(t: float) -> Image.Image:
    """Registro recibido: la máquina flota tranquila, LED ámbar parpadeando,
    reloj girando y tres puntitos de 'esperando'."""
    L = Lienzo(W, H, BG_AGUA)
    flo = math.sin(t * math.tau) * 4
    for x, y, r, f in ((150, 70, 6, 0.0), (378, 92, 4.5, 0.4), (395, 170, 7, 0.7), (128, 175, 4, 0.2)):
        burbuja(L, x, y + math.sin((t + f) * math.tau) * 6, r, CYAN_2, BG_AGUA)
    dcx, dcy, x, y, w, h = maquina(L, W / 2, H / 2 - 4 + flo, 1.3, giro=t * math.tau * 0.25, led=AMBER, led_on=(t * 4) % 1 < 0.6, display=mezcla(AMBER, "#FFFFFF", 0.7))
    badge(L, x + w - 4, y + 4, 13, AMBER, "reloj", t)
    # puntos suspensivos
    for i in range(3):
        u = (t * 2 - i * 0.18) % 1.0
        dy = -6 * math.sin(min(u, 0.5) * 2 * math.pi) if u < 0.5 else 0
        L.circle(W / 2 - 14 + i * 14, y + h + 22 + dy, 3.6, fill=mezcla(TEAL, BG_AGUA, 0.15 + 0.4 * (u >= 0.5)))
    return L.frame()


def escena_aprobado(t: float) -> Image.Image:
    """Cuenta aprobada: ondas verdes, check que late y lluvia de confeti."""
    L = Lienzo(W, H, BG_AGUA)
    cy = H / 2 - 4
    ondas(L, W / 2, cy, 84, 140, t, GREEN, BG_AGUA, n=2, ancho=3)
    confeti(L, t, 7, 40, W, H, cerca=(W / 2, cy, 92))
    # dos saltitos por vuelta
    u = (t * 2) % 1.0
    salto = -16 * math.sin(math.pi * u / 0.5) if u < 0.5 else 0.0
    dcx, dcy, x, y, w, h = maquina(L, W / 2, cy + salto + 2, 1.3, giro=t * math.tau * 2, led=GREEN, ropa=(TEAL, CYAN, GREEN))
    pulso = 1 + 0.14 * math.sin(t * math.tau * 2) ** 2
    badge(L, x + w - 4, y + 4, 13.5 * pulso, GREEN, "check")
    return L.frame()


def escena_bienvenida(t: float) -> Image.Image:
    """Bienvenida: tambor girando con agua, burbujas que suben y destellos."""
    L = Lienzo(W, H, BG_AGUA)
    rnd = random.Random(3)
    for _ in range(14):
        bx = rnd.uniform(110, 410)
        f = rnd.random()
        r = rnd.uniform(3, 8)
        u = (t + f) % 1.0
        by = H + 10 - u * (H + 30)
        if abs(bx - W / 2) < 80 and 40 < by < 230:
            continue
        burbuja(L, bx + 6 * math.sin(u * math.tau * 2), by, r, CYAN_2, BG_AGUA)
    # vibra como en pleno centrifugado
    vib = math.sin(t * math.tau * 10) * 1.6
    dcx, dcy, x, y, w, h = maquina(L, W / 2 + vib, H / 2 - 4, 1.3, giro=-t * math.tau * 3, agua=t * math.tau * 2, led=GREEN)
    # burbujas saliendo de la puerta
    for i in range(4):
        u = (t + i / 4) % 1.0
        burbuja(L, dcx + 76 + 22 * u + 4 * math.sin(u * 9), dcy - 10 - 80 * u, 3 + 5 * u, CYAN_2, BG_AGUA)
    destellos(L, t, [(150, 66, 9), (372, 70, 7), (380, 190, 8), (140, 186, 6)], AMBER)
    badge(L, x + w - 4, y + 4, 13, GREEN, "wifi")
    return L.frame()


def escena_aviso(t: float) -> Image.Image:
    """Aviso neutro (registro no aprobado, saldo descontado)."""
    L = Lienzo(W, H, BG_PAGINA)
    flo = math.sin(t * math.tau) * 4
    ondas(L, W / 2, H / 2 - 4, 84, 130, t, SLATE, BG_PAGINA, n=1, ancho=2.4)
    dcx, dcy, x, y, w, h = maquina(L, W / 2, H / 2 - 4 + flo, 1.3, giro=t * math.tau * 0.25, led=SLATE, ropa=(SLATE, GLASS, TEAL), anillo=mezcla(CYAN, "#FFFFFF", 0.35))
    badge(L, x + w - 4, y + 4, 13, TEAL, "info")
    return L.frame()


def persona(L: Lienzo, cx, cy, r, fondo, color):
    L.circle(cx, cy, r, fill=fondo, outline=NAVY, width=3.6)
    L.circle(cx, cy - r * 0.2, r * 0.32, fill=color)
    # hombros recortados por el círculo
    L.d.chord(
        [(cx - r * 0.62) * SS, (cy + r * 0.28) * SS, (cx + r * 0.62) * SS, (cy + r * 1.2) * SS],
        180,
        360,
        fill=hex2rgb(color),
    )
    L.circle(cx, cy, r, outline=NAVY, width=3.6)


def campana(L: Lienzo, cx, cy, ang, color=AMBER):
    s = 1.0
    cuerpo = [(cx - 14, cy + 10), (cx - 11, cy - 4), (cx - 6, cy - 12), (cx, cy - 14), (cx + 6, cy - 12), (cx + 11, cy - 4), (cx + 14, cy + 10)]
    piv = (cx, cy - 18)
    L.poly(rot(cuerpo, *piv, ang), fill=color, outline=NAVY, width=3 * s)
    base = rot([(cx - 17, cy + 10), (cx + 17, cy + 10)], *piv, ang)
    L.line(base, NAVY, 3.4)
    bx, by = rot([(cx + 6 * math.sin(-ang * 2), cy + 15)], *piv, ang)[0]
    L.circle(bx, by, 4, fill=NAVY)
    L.circle(piv[0], piv[1] + 1, 3, fill=NAVY)


def escena_nuevo_usuario(t: float) -> Image.Image:
    """Para el admin: alguien se registró y espera aprobación."""
    L = Lienzo(W, H, BG_AGUA)
    cx, cy = W / 2 - 18, H / 2 + 2
    ondas(L, cx, cy, 52, 112, t, CYAN_2, BG_AGUA, n=2, ancho=2.6)
    # tarjeta de usuario detrás
    L.rrect(cx - 120, cy - 30, 70, 60, 14, fill=WHITE, outline=mezcla(NAVY, BG_AGUA, 0.6), width=2.4)
    L.circle(cx - 100, cy - 8, 8, fill=GLASS)
    L.rrect(cx - 86, cy - 12, 26, 6, 3, fill=GLASS)
    L.rrect(cx - 110, cy + 8, 46, 6, 3, fill=GLASS_2)
    persona(L, cx, cy, 48, WHITE, TEAL)
    # +1 que aparece
    u = (t * 1.0) % 1.0
    esc = back_out(min(1, u * 4)) if u < 0.75 else 1 - ease((u - 0.75) * 4)
    badge(L, cx + 36, cy - 36, 13 * esc if esc > 0.05 else 0.1, CORAL, "mas", borde=WHITE) if esc > 0.05 else None
    ang = math.sin(t * math.tau * 2) * 0.45 * (0.5 + 0.5 * math.cos(t * math.tau))
    campana(L, cx + 112, cy - 18, ang)
    # vibración de la campana
    for lado in (-1, 1):
        a = abs(math.sin(t * math.tau * 2))
        if a > 0.4:
            L.arc(cx + 112, cy - 22, 26, 300 if lado > 0 else 200, 340 if lado > 0 else 240, mezcla(AMBER, BG_AGUA, 0.3), 2.6)
    destellos(L, t, [(cx + 160, cy + 30, 7), (cx - 150, cy - 56, 6)], CYAN_2)
    return L.frame()


def escena_candado(t: float) -> Image.Image:
    """Restablecer contraseña: el candado se abre, salta y se vuelve a cerrar."""
    L = Lienzo(W, H, BG_AGUA)
    cx, cy = W / 2, H / 2 + 16
    ondas(L, cx, cy - 10, 60, 118, t, CYAN_2, BG_AGUA, n=2, ancho=2.6)
    # 0-.25 cerrado, .25-.45 abre, .45-.75 abierto (salta), .75-.95 cierra
    if t < 0.25:
        abre = 0.0
    elif t < 0.45:
        abre = back_out((t - 0.25) / 0.2)
    elif t < 0.75:
        abre = 1.0
    else:
        abre = 1 - ease((t - 0.75) / 0.2)
    salto = -8 * math.sin(math.pi * (t - 0.45) / 0.3) if 0.45 <= t < 0.75 else 0
    # arco (grillete)
    sy = cy - 34 - 22 * abre + salto
    gx = cx + 26
    L.arc(cx, sy, 26, 180, 360, NAVY, 10)
    L.arc(cx, sy, 26, 180, 360, SLATE, 4.4)
    L.line([(cx - 26, sy), (cx - 26, cy - 22 + salto)], NAVY, 10)
    L.line([(cx - 26, sy), (cx - 26, cy - 22 + salto)], SLATE, 4.4)
    L.line([(gx, sy), (gx, sy + 14 - 10 * abre)], NAVY, 10)
    L.line([(gx, sy), (gx, sy + 14 - 10 * abre)], SLATE, 4.4)
    # cuerpo
    by = cy - 26 + salto
    L.rrect(cx - 46, by, 92, 74, 16, fill=TEAL, outline=NAVY, width=4.2)
    L.rrect(cx - 38, by + 8, 76, 10, 5, fill=mezcla(TEAL, "#FFFFFF", 0.25))
    L.circle(cx, by + 34, 9, fill=NAVY)
    L.poly([(cx - 5, by + 36), (cx + 5, by + 36), (cx + 3, by + 54), (cx - 3, by + 54)], fill=NAVY)
    # asteriscos de contraseña que se encienden
    for i in range(4):
        on = (t * 4) % 4 >= i
        L.circle(cx + 90 + i * 18, cy + 50, 5, fill=TEAL if on else GLASS)
    for i in range(4):
        L.circle(cx - 144 + i * 18, cy + 50, 5, fill=GLASS)
    destellos(L, t, [(cx + 74, cy - 70, 9), (cx - 80, cy - 60, 7), (cx + 98, cy - 10, 5)], AMBER)
    return L.frame()


def moneda(L: Lienzo, cx, cy, r, ang=0.0):
    esc = abs(math.cos(ang)) * 0.8 + 0.2
    L.ellipse(cx, cy, r * esc, r, fill=AMBER, outline=NAVY, width=3.4)
    L.ellipse(cx, cy, r * esc * 0.64, r * 0.64, outline=mezcla(AMBER, "#FFFFFF", 0.5), width=2.6)
    if esc > 0.45:
        estrella(L, cx, cy, r * 0.38 * esc, mezcla(AMBER, NAVY, 0.35))


def escena_recarga(t: float) -> Image.Image:
    """Recarga: tres monedas grandes caen girando al bolsillo de la
    billetera; con cada una la billetera salta y suelta destellos."""
    L = Lienzo(W, H, BG_AGUA)
    cx, wy = W / 2, 150
    golpe = 0.0
    caidas = []
    for i in range(3):
        u = (t - i / 3) % 1.0
        if u < 0.3:
            p = (u / 0.3) ** 2
            caidas.append((cx - 26 + i * 26, -30 + (wy + 6 + 30) * p, u * 22 + i))
        elif u < 0.45:
            golpe = max(golpe, 1 - (u - 0.3) / 0.15)
    hop = -7 * math.sin(math.pi * golpe) if golpe else 0.0
    destellos(L, t, [(cx - 150, 70, 10), (cx + 146, 84, 9), (cx + 166, 186, 7), (cx - 168, 176, 8)], AMBER)
    # bolsillo de atrás
    L.rrect(cx - 84, wy - 34 + hop, 168, 60, 14, fill=mezcla(TEAL, "#000000", 0.22), outline=NAVY, width=4.2)
    L.rrect(cx - 72, wy - 26 + hop, 144, 10, 5, fill=mezcla(TEAL, "#000000", 0.4))
    for x, y, ang in caidas:
        moneda(L, x, y, 21, ang)
    # frente
    top = wy + hop
    L.rrect(cx - 98, top, 196, 86, 18, fill=TEAL, outline=NAVY, width=4.4)
    L.rrect(cx - 86, top + 10, 120, 8, 4, fill=mezcla(TEAL, "#FFFFFF", 0.22))
    L.rrect(cx + 34, top + 28, 74, 32, 14, fill=CYAN_2, outline=NAVY, width=4.2)
    L.circle(cx + 54, top + 44, 6, fill=WHITE)
    # estallido al recibir la moneda
    if golpe > 0:
        k = 1 - golpe
        for j in range(7):
            ang = math.pi + j * math.pi / 6
            d = 40 + 60 * k
            estrella(L, cx + d * math.cos(ang) * 1.3, wy - 6 + d * math.sin(ang) * 0.6 + hop, 8 * (1 - k), [AMBER, CYAN, CORAL, GREEN][j % 4])
    return L.frame()


def escena_lista(t: float, secadora: bool = False) -> Image.Image:
    """Ciclo terminado: la máquina en estado 'Lista' del diseño — brillo que
    cruza el vidrio, destellos, flota, check verde. La secadora suelta vapor."""
    fondo = BG_CALOR if secadora else BG_AGUA
    L = Lienzo(W, H, fondo)
    cy = H / 2 - 2
    ondas(L, W / 2, cy, 84, 138, t, GREEN, fondo, n=2, ancho=3)
    flo = math.sin(t * math.tau) * 4
    if secadora:
        for i in range(3):
            u = (t + i / 3) % 1.0
            x0 = W / 2 - 24 + i * 24
            pts = [(x0 + 5 * math.sin((u * 2 + k / 6) * math.tau), cy - 90 - u * 24 - k * 3.4) for k in range(7)]
            L.line(pts, mezcla(CORAL, fondo, ease(u) * 0.9), 3.2)
    ropa = (CORAL, AMBER, CORAL_SOFT) if secadora else (TEAL, CYAN, NAVY)
    anillo = CORAL if secadora else CYAN
    vidrio = mezcla(CORAL, "#FFFFFF", 0.78) if secadora else mezcla(MINT, "#FFFFFF", 0.4)
    b = (t * 1.25) % 1.25
    dcx, dcy, x, y, w, h = maquina(L, W / 2, cy + flo, 1.3, giro=0.6, led=GREEN, ropa=ropa, anillo=anillo, vidrio=vidrio, brillo=b if b <= 1 else None, display=mezcla(GREEN, "#FFFFFF", 0.7))
    destellos(L, t, [(x - 30, y + 20, 10), (x + w + 34, y + 44, 8), (x + w + 18, y + h - 6, 11), (x - 22, y + h - 20, 7), (dcx + 22, dcy - 22, 6)], AMBER if not secadora else CORAL)
    pulso = 1 + 0.12 * math.sin(t * math.tau * 2) ** 2
    badge(L, x + w - 4, y + 4, 13.5 * pulso, GREEN, "check")
    return L.frame()


def escena_logo(t: float) -> Image.Image:
    L = Lienzo(64, 64, BG_PAGINA)
    L.rrect(4, 4, 56, 56, 16, fill=VIOLET)
    L.rrect(4, 4, 56, 56, 16, fill="#6F52EE")
    L.circle(32, 34, 17, fill=WHITE)
    L.circle(32, 34, 12.5, fill=mezcla(CYAN, "#FFFFFF", 0.5))
    for i, (col, r) in enumerate(((TEAL, 4.4), (CYAN_2, 3.6), ("#6F52EE", 2.4))):
        a = t * math.tau + i * 2.2
        L.circle(32 + 5.5 * math.cos(a), 34 + 5.5 * math.sin(a), r, fill=col)
    L.circle(46, 13, 2.6, fill=MINT)
    return L.frame()


# ---------------------------------------------------------------- salida


def guardar(nombre: str, escena: Callable[[float], Image.Image], n: int, ms: int) -> None:
    cuadros = [escena(i / n) for i in range(n)]
    # Paleta común a todos los cuadros (sin parpadeo de colores entre cuadros)
    muestra = Image.new("RGB", (cuadros[0].width, cuadros[0].height * min(6, n)))
    for k in range(min(6, n)):
        muestra.paste(cuadros[k * n // min(6, n)], (0, cuadros[0].height * k))
    paleta = muestra.quantize(colors=80, method=Image.Quantize.MEDIANCUT)
    q = [c.quantize(palette=paleta, dither=Image.Dither.NONE) for c in cuadros]
    ruta = SALIDA / f"{nombre}.gif"
    q[0].save(ruta, save_all=True, append_images=q[1:], duration=ms, loop=0, optimize=True, disposal=1)
    print(f"{ruta.name:28} {ruta.stat().st_size / 1024:6.0f} KB  {n} cuadros")


ESCENAS: dict[str, tuple[Callable[[float], Image.Image], int, int]] = {
    "espera": (escena_espera, 40, 60),
    "aprobado": (escena_aprobado, 32, 60),
    "bienvenida": (escena_bienvenida, 40, 55),
    "aviso": (escena_aviso, 36, 70),
    "nuevo-usuario": (escena_nuevo_usuario, 40, 55),
    "candado": (escena_candado, 48, 55),
    "recarga": (escena_recarga, 40, 50),
    "lista-lavadora": (escena_lista, 40, 55),
    "lista-secadora": (lambda t: escena_lista(t, secadora=True), 40, 55),
    "logo": (escena_logo, 24, 70),
}

if __name__ == "__main__":
    SALIDA.mkdir(parents=True, exist_ok=True)
    pedidas = sys.argv[1:] or list(ESCENAS)
    for nombre in pedidas:
        guardar(nombre, *ESCENAS[nombre])
