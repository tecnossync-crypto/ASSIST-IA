"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { gruposVisibles } from "@/lib/configuracion-menu";

/**
 * Navegación de Configuración: columna fija a la izquierda (con grupos) en pantallas grandes y una tira de pestañas
 * deslizable en celular. Reemplaza el desplegable anidado del menú principal.
 */
export function ConfiguracionNav({ permisos }: { permisos: { roles: boolean; registros_api: boolean } }) {
  const pathname = usePathname();
  // Los íconos son funciones: no se pueden pasar de un componente de servidor a uno de cliente, por eso el menú se arma aquí.
  const grupos = gruposVisibles(permisos);
  const activoDe = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <>
      {/* Escritorio */}
      <nav aria-label="Configuración" className="sticky top-4 hidden w-60 flex-shrink-0 self-start lg:block">
        <div className="flex max-h-[calc(100vh-2rem)] flex-col gap-5 overflow-y-auto rounded-xl border border-edge bg-surface p-3 shadow-sm">
          {grupos.map((g) => (
            <div key={g.titulo} className="flex flex-col gap-0.5">
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">{g.titulo}</p>
              {g.items.map(({ href, label, Icon }) => {
                const activo = activoDe(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={activo ? "page" : undefined}
                    className={
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors " +
                      (activo
                        ? "bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200"
                        : "text-ink-2 hover:bg-surface-2 hover:text-ink")
                    }
                  >
                    <Icon size={16} className={activo ? "text-indigo-600 dark:text-indigo-300" : "text-muted"} />
                    {label}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </nav>

      {/* Celular / tablet */}
      <nav aria-label="Configuración" className="-mx-1 overflow-x-auto pb-1 lg:hidden [scrollbar-width:thin]">
        <div className="flex w-max gap-2 px-1">
          {grupos
            .flatMap((g) => g.items)
            .map(({ href, label, Icon }) => {
              const activo = activoDe(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={activo ? "page" : undefined}
                  className={
                    "flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium " +
                    (activo
                      ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-200"
                      : "border-edge bg-surface text-ink-2")
                  }
                >
                  <Icon size={13} />
                  {label}
                </Link>
              );
            })}
        </div>
      </nav>
    </>
  );
}
