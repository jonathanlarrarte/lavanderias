"""Genera los íconos de la PWA en public/icons (python3 scripts/iconos.py)."""

from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public" / "icons"
NAVY, CYAN, CYAN2, BLANCO, VIDRIO = "#0E2A3B", "#3BD0E3", "#1FB6C9", "#FFFFFF", "#163B50"
S = 4  # supermuestreo para bordes suaves


def lavadora(lado: int, escala: float, redondeo: bool) -> Image.Image:
    n = lado * S
    im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if redondeo:
        d.rounded_rectangle((0, 0, n - 1, n - 1), radius=int(n * 0.22), fill=NAVY)
    else:
        d.rectangle((0, 0, n, n), fill=NAVY)
    c = n / 2
    w = n * 0.56 * escala
    h = w * 1.12
    x0, y0 = c - w / 2, c - h / 2 + n * 0.01
    d.rounded_rectangle((x0, y0, x0 + w, y0 + h), radius=int(w * 0.16), fill=BLANCO)
    # panel superior
    d.line((x0 + w * 0.08, y0 + h * 0.2, x0 + w * 0.92, y0 + h * 0.2), fill="#D5E3E9", width=int(w * 0.03))
    r = w * 0.045
    for i, col in enumerate((CYAN2, "#D5E3E9")):
        cx = x0 + w * (0.17 + i * 0.13)
        d.ellipse((cx - r, y0 + h * 0.1 - r, cx + r, y0 + h * 0.1 + r), fill=col)
    # puerta
    cy = y0 + h * 0.6
    R = w * 0.33
    d.ellipse((c - R, cy - R, c + R, cy + R), fill=NAVY)
    Ri = R * 0.78
    vid = Image.new("L", (n, n), 0)
    ImageDraw.Draw(vid).ellipse((c - Ri, cy - Ri, c + Ri, cy + Ri), fill=255)
    agua = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    a = ImageDraw.Draw(agua)
    a.rectangle((0, 0, n, n), fill=VIDRIO)
    # ola
    pts = []
    import math

    for k in range(0, 201):
        x = c - Ri + 2 * Ri * k / 200
        pts.append((x, cy + Ri * 0.05 + math.sin(k / 200 * math.tau * 1.5) * Ri * 0.12))
    a.polygon(pts + [(c + Ri, cy + Ri), (c - Ri, cy + Ri)], fill=CYAN)
    im.paste(agua, (0, 0), vid)
    # brillo
    d.arc((c - Ri * 0.75, cy - Ri * 0.75, c + Ri * 0.75, cy + Ri * 0.75), 200, 250, fill=BLANCO, width=int(w * 0.035))
    return im.resize((lado, lado), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for lado in (192, 512):
        lavadora(lado, 1.0, True).save(OUT / f"icon-{lado}.png", optimize=True)
    lavadora(512, 0.8, False).save(OUT / "maskable-512.png", optimize=True)
    lavadora(180, 1.0, False).convert("RGB").save(OUT / "apple-touch-icon.png", optimize=True)
    lavadora(48, 1.0, True).save(OUT / "favicon-48.png", optimize=True)


if __name__ == "__main__":
    main()
