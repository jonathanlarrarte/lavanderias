"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getToken, getUserClaims, type UserRole } from "@/lib/auth";

// A dónde mandar a cada rol si entra a una página que no es la suya —
// super_admin tiene el panel de plataforma completo, empresa_admin/
// operador caen siempre a su propio portal (nunca ven nada de otra
// empresa ni del lado de plataforma).
function homeFor(rol: UserRole): string {
  return rol === "super_admin" ? "/dashboard" : "/mi-empresa";
}

export function AuthGuard({
  children,
  roles,
}: {
  children: React.ReactNode;
  /** Si se omite, cualquier usuario logueado (de cualquier rol) puede entrar. */
  roles?: UserRole[];
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    const claims = getUserClaims();
    if (roles && (!claims || !roles.includes(claims.rol))) {
      router.replace(claims ? homeFor(claims.rol) : "/login");
      return;
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `roles` puede ser un array literal nuevo en cada render; comparar por contenido no vale la pena acá
  }, [router]);

  if (!ready) return null;
  return <>{children}</>;
}
