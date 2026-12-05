"""Entry point de un container de una sola pasada: genera (si hace falta) la
CA propia y el certificado de servidor de EMQX en el volumen compartido
`ca_data`, y termina. EMQX depende de que este container termine con éxito
antes de levantar su listener SSL (ver `ca-bootstrap` en docker-compose.yml)
— así el `cacertfile`/`certfile`/`keyfile` que EMQX lee ya existen."""

from app.ca import ensure_ca, ensure_emqx_server_cert

if __name__ == "__main__":
    ensure_ca()
    ensure_emqx_server_cert()
    print("CA y certificado de servidor de EMQX listos.")
