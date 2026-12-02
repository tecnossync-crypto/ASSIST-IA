"use server";

import { revalidatePath } from "next/cache";
import { guardarPromptLlamada, eliminarPromptLlamada } from "@/lib/api";
import { auditar } from "@/lib/session";

export async function guardarPromptAction(formData: FormData): Promise<void | { error: string }> {
  const id = String(formData.get("id") ?? "").trim() || undefined;
  const codigo = String(formData.get("codigo") ?? "").trim();
  try {
    await guardarPromptLlamada({
      id,
      codigo: id ? undefined : codigo,
      nombre: String(formData.get("nombre") ?? "").trim(),
      descripcion: String(formData.get("descripcion") ?? "").trim(),
      contenido: String(formData.get("contenido") ?? ""),
      usar_prompt_generico: formData.get("usar_prompt_generico") === "on",
      activo: formData.get("activo") === "on",
    });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "No se pudo guardar el prompt." };
  }
  revalidatePath("/configuracion/prompts");
  await auditar(id ? "actualizar" : "crear", "prompt_llamada", { codigo: codigo || id });
}

export async function eliminarPromptAction(id: string, codigo: string) {
  await eliminarPromptLlamada(id);
  revalidatePath("/configuracion/prompts");
  await auditar("eliminar", "prompt_llamada", { codigo });
}
