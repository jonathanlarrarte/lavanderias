import re
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape

from app.config import settings
from app.correo.plantillas import Correo

_env = Environment(
    loader=FileSystemLoader(Path(__file__).parent / "templates"),
    autoescape=select_autoescape(["html"]),
    trim_blocks=False,
    lstrip_blocks=True,
)
_env.filters["sintags"] = lambda s: (
    re.sub(r"<[^>]+>", "", s)
    .replace("&amp;", "&")
    .replace("&lt;", "<")
    .replace("&gt;", ">")
    .replace("&quot;", '"')
)


def render(correo: Correo) -> tuple[str, str]:
    """(html, texto)."""
    html = _env.get_template("correo.html").render(c=correo, assets=settings.email_assets_base_url)
    texto = _env.get_template("correo.txt").render(c=correo)
    return html, re.sub(r"\n{3,}", "\n\n", texto).strip() + "\n"
