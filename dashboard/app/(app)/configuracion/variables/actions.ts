"use server";

import { revalidatePath } from "next/cache";
import { guardarVariablesEntrada, type VariableEntrada } from "@/lib/api";
import { auditar } from "@/lib/session";

export async function guardarVariablesAction(formData: FormData) {
  let variables: VariableEntrada[] = [];
  try {
    variables = (JSON.parse(String(formData.get("variables_json") ?? "[]")) as VariableEntrada[]).filter((v) =>
      v.nombre?.trim()
    );
  } catch {
    return { error: "No se pudo leer la lista de variables." };
  }
  const malas = variables.filter((v) => !/^[a-zA-Z0-9_]{1,60}$/.test(v.nombre.trim()));
  if (malas.length > 0) {
    return { error: `Nombre técnico inválido (solo letras, números y _): ${malas.map((v) => v.nombre).join(", ")}` };
  }
  const repetidas = variables.filter((v, i) => variables.findIndex((o) => o.nombre.trim().toLowerCase() === v.nombre.trim().toLowerCase()) !== i);
  if (repetidas.length > 0) return { error: `Nombre repetido: ${repetidas[0].nombre}` };

  await guardarVariablesEntrada(variables);
  revalidatePath("/configuracion/variables");
  await auditar("actualizar", "variables_llamada", { variables: variables.map((v) => v.nombre) });
}
