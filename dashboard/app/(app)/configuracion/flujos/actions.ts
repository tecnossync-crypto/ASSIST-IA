"use server";

import { revalidatePath } from "next/cache";
import {
  crearFlujoTrabajo,
  activarFlujoTrabajo,
  desactivarFlujoTrabajo,
  eliminarFlujoTrabajo,
  quitarNumeroPausado,
  type DisparadorFlujo,
  type AccionFlujo,
} from "@/lib/api";
import { auditar } from "@/lib/session";

export async function crearFlujoAction(formData: FormData): Promise<void | { error: string }> {
  const nombre = String(formData.get("nombre") ?? "").trim();
  const disparador = String(formData.get("disparador") ?? "") as DisparadorFlujo;
  const accion = String(formData.get("accion") ?? "") as AccionFlujo;
  const etiqueta = String(formData.get("etiqueta") ?? "").trim();
  const etiquetaDisparador = String(formData.get("etiqueta_disparador") ?? "").trim();
  const tipo = String(formData.get("tipo") ?? "").trim();
  const descripcion = String(formData.get("descripcion") ?? "").trim();
  const modoLlamada = String(formData.get("modo_llamada") ?? "inmediato").trim();
  const fechaLlamada = String(formData.get("fecha_llamada") ?? "").trim();
  const urlWebhook = String(formData.get("url_webhook") ?? "").trim();
  const claveWebhook = String(formData.get("clave_webhook") ?? "").trim();
  const incluirTranscripcion = formData.get("incluir_transcripcion") === "on";
  const diasPausa = Math.floor(Number(formData.get("dias_pausa") ?? 0));
  const variableFiltro = String(formData.get("variable_filtro") ?? "").trim();
  const valorFiltro = String(formData.get("valor_filtro") ?? "").trim();
  const cantidadEspera = Math.floor(Number(formData.get("retraso_cantidad") ?? 0));
  const unidadEspera = String(formData.get("retraso_unidad") ?? "minutos");
  const minutosPorUnidad = unidadEspera === "dias" ? 1440 : unidadEspera === "horas" ? 60 : 1;
  // Tope de 30 días (el backend aplica el mismo límite).
  const retrasoMinutos = Number.isFinite(cantidadEspera) && cantidadEspera > 0
    ? Math.min(cantidadEspera * minutosPorUnidad, 60 * 24 * 30)
    : 0;

  if (!nombre || !disparador || !accion) return { error: "Falta el nombre, el momento o la acción." };

  const disparadorDatos: Record<string, string> =
    disparador === "etiqueta_agregada" ? { etiqueta: etiquetaDisparador } : {};
  if (variableFiltro) {
    if (!/^[a-zA-Z0-9_]{1,60}$/.test(variableFiltro)) return { error: "La variable del filtro solo puede tener letras, números y _." };
    if (!valorFiltro) return { error: "Pon el valor que debe tener la variable del filtro." };
    disparadorDatos.variable = variableFiltro;
    disparadorDatos.valor = valorFiltro;
  }

  if (disparador === "etiqueta_agregada" && !etiquetaDisparador) return;

  let accionDatos: Record<string, string>;
  if (accion === "detener_seguimientos") {
    accionDatos = {};
  } else if (accion === "pausar_numero") {
    accionDatos = Number.isFinite(diasPausa) && diasPausa > 0 ? { dias: String(Math.min(diasPausa, 3650)) } : {};
  } else if (accion === "enviar_webhook") {
    if (!urlWebhook) return { error: "Pon la dirección de tu sistema donde se envía el resultado." };
    accionDatos = { url: urlWebhook };
    if (claveWebhook) accionDatos.clave_api = claveWebhook;
    if (incluirTranscripcion) accionDatos.incluir_transcripcion = "true";
  } else if (accion === "agregar_etiqueta") {
    accionDatos = { etiqueta };
  } else if (accion === "llamar_contacto") {
    if (modoLlamada === "programada" && !fechaLlamada) return; // sin fecha no tiene sentido crearla
    accionDatos = modoLlamada === "programada" ? { modo: "programada", fecha: fechaLlamada } : { modo: "inmediato" };
  } else {
    accionDatos = { tipo: tipo || "seguimiento", descripcion };
  }

  // Con fecha y hora específica no aplica una espera aparte.
  if (retrasoMinutos > 0 && accionDatos.modo !== "programada") {
    accionDatos.retraso_minutos = String(retrasoMinutos);
  }

  try {
    await crearFlujoTrabajo({ nombre, disparador, disparadorDatos, accion, accionDatos });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "No se pudo crear la regla." };
  }
  revalidatePath("/configuracion/flujos");
  await auditar("crear", "flujo_trabajo", { nombre, disparador, accion });
}

export async function activarFlujoAction(id: string) {
  await activarFlujoTrabajo(id);
  revalidatePath("/configuracion/flujos");
  await auditar("activar", "flujo_trabajo", { id });
}

export async function desactivarFlujoAction(id: string) {
  await desactivarFlujoTrabajo(id);
  revalidatePath("/configuracion/flujos");
  await auditar("desactivar", "flujo_trabajo", { id });
}

export async function eliminarFlujoAction(id: string) {
  await eliminarFlujoTrabajo(id);
  revalidatePath("/configuracion/flujos");
  await auditar("eliminar", "flujo_trabajo", { id });
}

export async function quitarPausaAction(id: string) {
  await quitarNumeroPausado(id);
  revalidatePath("/configuracion/flujos");
  await auditar("quitar_pausa", "numero_pausado", { id });
}
