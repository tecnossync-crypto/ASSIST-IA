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
  const etiqueta = String(formData.get("etiqueta") ?? "").trim();
  const promptId = String(formData.get("prompt_id") ?? "").trim();

  // ¿Cuándo empieza? a mano | de inmediato | dentro de un tiempo | fecha exacta.
  const modoInicio = String(formData.get("inicio_modo") ?? "manual");
  let programadaPara: string | null = null;
  if (modoInicio === "espera") {
    const cantidad = Math.floor(Number(formData.get("inicio_cantidad") ?? 0));
    const unidad = String(formData.get("inicio_unidad") ?? "dias");
    const porUnidad = unidad === "dias" ? 1440 : unidad === "horas" ? 60 : 1;
    if (!Number.isFinite(cantidad) || cantidad < 1) redirect("/campanas?error=" + encodeURIComponent("Pon cuánto tiempo esperar antes de empezar."));
    programadaPara = new Date(Date.now() + Math.min(cantidad * porUnidad, 90 * 1440) * 60_000).toISOString();
  } else if (modoInicio === "fecha") {
    programadaPara = String(formData.get("inicio_fecha_iso") ?? "").trim() || null;
    if (!programadaPara) redirect("/campanas?error=" + encodeURIComponent("Elige la fecha y hora en que empieza la campaña."));
  }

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
      programadaPara,
      etiqueta: etiqueta || null,
      promptId: promptId || null,
    }));
    // "De inmediato": se inicia al crearla (el despachador respeta horario y tope de simultáneas).
    if (modoInicio === "ahora") await iniciarCampana(campanaId);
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
