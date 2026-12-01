import { pool } from "../db/pool.js";

export type TipoVariable = "texto" | "numero" | "fecha";

export interface VariableEntrada {
  /** Clave técnica que manda el CRM y que se usa como {{nombre}} en el prompt. */
  nombre: string;
  /** Nombre legible para el panel. */
  etiqueta: string;
  tipo: TipoVariable;
  obligatoria: boolean;
  ejemplo: string;
  descripcion: string;
}

const NOMBRE_VALIDO = /^[a-zA-Z0-9_]{1,60}$/;
const TIPOS: TipoVariable[] = ["texto", "numero", "fecha"];

/** Limpia lo que llega del panel: claves válidas, sin duplicados, textos acotados, máximo 40. */
export function sanearVariablesEntrada(crudo: unknown): VariableEntrada[] {
  if (!Array.isArray(crudo)) return [];
  const vistos = new Set<string>();
  const resultado: VariableEntrada[] = [];
  for (const v of crudo) {
    if (!v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    const nombre = typeof o.nombre === "string" ? o.nombre.trim() : "";
    if (!NOMBRE_VALIDO.test(nombre) || vistos.has(nombre.toLowerCase())) continue;
    vistos.add(nombre.toLowerCase());
    resultado.push({
      nombre,
      etiqueta: typeof o.etiqueta === "string" ? o.etiqueta.trim().slice(0, 80) : "",
      tipo: TIPOS.includes(o.tipo as TipoVariable) ? (o.tipo as TipoVariable) : "texto",
      obligatoria: o.obligatoria === true,
      ejemplo: typeof o.ejemplo === "string" ? o.ejemplo.trim().slice(0, 200) : "",
      descripcion: typeof o.descripcion === "string" ? o.descripcion.trim().slice(0, 300) : "",
    });
    if (resultado.length >= 40) break;
  }
  return resultado;
}

export async function obtenerVariablesEntrada(empresaId: string): Promise<VariableEntrada[]> {
  const r = await pool.query<{ v: unknown }>("SELECT variables_entrada AS v FROM empresas WHERE id = $1", [empresaId]);
  return sanearVariablesEntrada(r.rows[0]?.v);
}

/**
 * Compara lo recibido con las variables configuradas. Las que no están configuradas igual se aceptan (el panel no
 * bloquea nada nuevo); solo se exige lo marcado obligatorio y que número/fecha tengan formato válido.
 */
export function validarVariables(
  definidas: VariableEntrada[],
  recibidas: Record<string, string>
): { faltantes: string[]; invalidas: { nombre: string; esperado: string }[]; completas: Record<string, string> } {
  const faltantes: string[] = [];
  const invalidas: { nombre: string; esperado: string }[] = [];
  // Las opcionales que no llegaron quedan vacías: así {{nombre}} no se lee en voz alta con llaves.
  const completas: Record<string, string> = { ...recibidas };
  for (const d of definidas) {
    const valor = recibidas[d.nombre];
    if (valor === undefined || valor === "") {
      if (d.obligatoria) faltantes.push(d.nombre);
      else if (valor === undefined) completas[d.nombre] = "";
      continue;
    }
    if (d.tipo === "numero" && !Number.isFinite(Number(valor.replace(/[,\s]/g, "")))) {
      invalidas.push({ nombre: d.nombre, esperado: "número" });
    } else if (d.tipo === "fecha" && Number.isNaN(Date.parse(valor))) {
      invalidas.push({ nombre: d.nombre, esperado: "fecha (ej. 2026-12-31)" });
    }
  }
  return { faltantes, invalidas, completas };
}

/** Mapa de variables de una fila (campaña): solo claves válidas con valor simple, máximo 40, textos acotados. */
export function sanearMapaVariables(crudo: unknown): Record<string, string> {
  const r: Record<string, string> = {};
  if (!crudo || typeof crudo !== "object" || Array.isArray(crudo)) return r;
  for (const [clave, valor] of Object.entries(crudo as Record<string, unknown>)) {
    if (Object.keys(r).length >= 40) break;
    if (!NOMBRE_VALIDO.test(clave)) continue;
    if (typeof valor !== "string" && typeof valor !== "number" && typeof valor !== "boolean") continue;
    r[clave] = String(valor).trim().slice(0, 500);
  }
  return r;
}
