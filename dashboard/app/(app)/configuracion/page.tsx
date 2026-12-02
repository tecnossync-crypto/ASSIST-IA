import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { obtenerSesion } from "@/lib/session";
import { permisosDe } from "@/lib/permisos";
import { gruposVisibles } from "@/lib/configuracion-menu";

export default async function ConfiguracionHubPage() {
  const grupos = gruposVisibles(permisosDe(await obtenerSesion()));

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Configuración</h1>
        <p className="mt-1 text-sm text-muted">Ajusta cómo llaman la IA y tus asesores, qué datos recibes y cómo se conecta todo.</p>
      </div>

      {grupos.map((g) => (
        <section key={g.titulo} className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{g.titulo}</h2>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {g.items.map(({ href, Icon, label, descripcion }) => (
              <Link
                key={href}
                href={href}
                className="group flex items-start gap-3.5 rounded-xl border border-edge bg-surface p-4 transition-all hover:border-indigo-300 hover:shadow-sm"
              >
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition-colors group-hover:bg-indigo-600 group-hover:text-white dark:bg-indigo-500/15 dark:text-indigo-300">
                  <Icon size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{label}</p>
                  <p className="mt-0.5 text-sm leading-snug text-muted">{descripcion}</p>
                </div>
                <ChevronRight size={16} className="mt-1 flex-shrink-0 text-slate-300 group-hover:text-indigo-500" />
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
