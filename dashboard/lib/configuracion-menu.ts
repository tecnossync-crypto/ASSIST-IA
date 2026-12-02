import {
  Building2,
  Bot,
  Braces,
  Users,
  Workflow,
  Headset,
  ShieldCheck,
  Network,
  Plug,
  Terminal,
  HardDrive,
  History,
  MessageSquareText,
  type LucideIcon,
} from "lucide-react";

export interface ItemConfiguracion {
  href: string;
  label: string;
  descripcion: string;
  Icon: LucideIcon;
  /** Permiso extra además de ser admin (ver lib/permisos). */
  permiso?: "roles" | "registros_api";
}

export interface GrupoConfiguracion {
  titulo: string;
  items: ItemConfiguracion[];
}

/** Un solo lugar para el menú de Configuración: lo usan la navegación lateral y la portada. */
export const GRUPOS_CONFIGURACION: GrupoConfiguracion[] = [
  {
    titulo: "Llamadas de IA",
    items: [
      { href: "/configuracion/ia", label: "Inteligencia Artificial", descripcion: "Prompt general, voz, tiempo de respuesta y gestor de llamadas.", Icon: Bot },
      { href: "/configuracion/prompts", label: "Prompts de llamadas", descripcion: "Biblioteca de prompts con identificador: tu sistema elige cuál usar con prompt_id.", Icon: MessageSquareText },
      { href: "/configuracion/variables", label: "Variables de llamada", descripcion: "Los datos que tu sistema manda con cada llamada y que el bot usa en el prompt.", Icon: Braces },
      { href: "/configuracion/flujos", label: "Flujos de trabajo", descripcion: "Reglas automáticas al terminar una llamada: avisar a tu sistema, dejar de insistir, pausar.", Icon: Workflow },
    ],
  },
  {
    titulo: "Negocio",
    items: [
      { href: "/configuracion/empresa", label: "Empresa", descripcion: "Nombre de la empresa y datos generales.", Icon: Building2 },
      { href: "/configuracion/contactos", label: "Campos y diseño", descripcion: "Campos personalizados y etiquetas para organizar clientes.", Icon: Users },
    ],
  },
  {
    titulo: "Equipo",
    items: [
      { href: "/configuracion/agentes", label: "Agentes", descripcion: "Quiénes reciben las llamadas normales, organizados por cola.", Icon: Headset },
      { href: "/configuracion/roles", label: "Roles y permisos", descripcion: "Qué puede ver y hacer cada tipo de usuario.", Icon: ShieldCheck, permiso: "roles" },
      { href: "/configuracion/enrutamiento", label: "Enrutamiento", descripcion: "Tu central telefónica, las colas y cómo se reparten las llamadas.", Icon: Network },
    ],
  },
  {
    titulo: "Conexiones",
    items: [
      { href: "/configuracion/integraciones", label: "Integraciones", descripcion: "API para pedir llamadas por webhook y conexiones con otras plataformas.", Icon: Plug },
      { href: "/api-logs", label: "Registros API", descripcion: "Qué llegó a los webhooks públicos y qué llamadas se pidieron por API.", Icon: Terminal, permiso: "registros_api" },
    ],
  },
  {
    titulo: "Sistema",
    items: [
      { href: "/configuracion/almacenamiento", label: "Almacenamiento", descripcion: "Uso de espacio, retención, exportar grabaciones y sincronizarlas.", Icon: HardDrive },
      { href: "/configuracion/auditoria", label: "Auditoría", descripcion: "Quién cambió qué en Configuración, y cuándo.", Icon: History },
    ],
  },
];

export function gruposVisibles(permisos: { roles: boolean; registros_api: boolean }): GrupoConfiguracion[] {
  return GRUPOS_CONFIGURACION.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.permiso || permisos[i.permiso]),
  })).filter((g) => g.items.length > 0);
}
