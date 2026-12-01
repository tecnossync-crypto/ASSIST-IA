"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { crearCampana, iniciarCampana, pausarCampana } from "@/lib/api";
import { parseTablaLlamadas } from "@/lib/csv";

export async function crearCampanaAction(formData: FormData) {
  const nombre = String(formData.get("nombre") ?? "").trim();
  const contactosRaw = String(formData.get("contactos") ?? "").trim();
  const reintentosMax = parseInt(String(formData.get("reintentos_max") ?? "2"), 10) || 0;
  const horasEntreReintentos = parseFloat(String(formData.get("horas_entre_reintentos") ?? "4")) || 1;
  const promptOverride = String(formData.get("prompt_override") ?? "").trim();

  // Una línea por número; con encabezado, cada columna extra es una variable de esa llamada (ver lib/csv.ts).
  const contactos = parseTablaLlamadas(contactosRaw).filas;

  if (!nombre || contactos.length === 0) return;

  let campanaId: string;
  try {
    ({ campanaId } = await crearCampana({
      nombre,
      contactos,
      reintentosMax,
      horasEntreReintentos,
      guionOverride: promptOverride ? { prompt_personalizado: promptOverride } : null,
    }));
  } catch (err) {
    // En producción Next oculta el texto de los errores de acciones: se muestra en la propia página.
    redirect(`/campanas?error=${encodeURIComponent(err instanceof Error ? err.message : "No se pudo crear la campaña")}`);
  }

  revalidatePath("/campanas");
  redirect(`/campanas/${campanaId}`);
}

export async function iniciarCampanaAction(id: string) {
  await iniciarCampana(id);
  revalidatePath("/campanas");
  revalidatePath(`/campanas/${id}`);
}

export async function pausarCampanaAction(id: string) {
  await pausarCampana(id);
  revalidatePath("/campanas");
  revalidatePath(`/campanas/${id}`);
}
