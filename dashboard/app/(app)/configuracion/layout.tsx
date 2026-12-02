import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/session";
import { permisosDe } from "@/lib/permisos";
import { gruposVisibles } from "@/lib/configuracion-menu";
import { ConfiguracionNav } from "@/components/ConfiguracionNav";

// Configuración es solo para admins — un operador ni siquiera puede entrar
// escribiendo la URL directamente (el link ya está oculto en el Sidebar).
export default async function ConfiguracionLayout({ children }: { children: React.ReactNode }) {
  const sesion = await obtenerSesion();
  if (sesion?.rol !== "admin") {
    redirect("/");
  }
  const grupos = gruposVisibles(permisosDe(sesion));

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:gap-8">
      <ConfiguracionNav grupos={grupos} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
