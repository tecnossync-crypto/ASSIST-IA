/**
 * Cliente hacia el backend. Fase 1: sin auth todavía, así que se asume un
 * solo tenant vía NEXT_PUBLIC_EMPRESA_ID — TODO reemplazar por sesión real
 * en cuanto exista login (tabla `usuarios`).
 */

import type { Permisos } from "./permisos";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3001";
export const EMPRESA_ID = process.env.NEXT_PUBLIC_EMPRESA_ID ?? "";

export interface LlamadaResumen {
  id: string;
  call_sid: string;
  direccion: "entrante" | "saliente";
  numero_origen: string;
  numero_destino: string;
  estado: string;
  transferida: boolean;
  duracion_segundos: number | null;
  iniciada_en: string;
  finalizada_en: string | null;
  resumen_motivo: string | null;
  resumen_solicitud: string | null;
  resumen_resultado: string | null;
  accion_pendiente: string | null;
}

export interface LlamadaActiva {
  id: string;
  call_sid: string;
  direccion: "entrante" | "saliente";
  numero_origen: string;
  numero_destino: string;
  iniciada_en: string;
  agente_call_sid: string | null;
  // null = todavía la lleva el bot (sin transferir); si tiene valor, ya es
  // una conferencia real (llamada normal, o IA ya transferida a un humano).
  conferencia_nombre: string | null;
  cola_id: string | null;
  cola_nombre: string | null;
  agente_id: string | null;
  agente_nombre: string | null;
}

export async function listarLlamadasActivas(): Promise<LlamadaActiva[]> {
  const url = new URL("/api/llamadas/activas", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando llamadas activas: HTTP ${res.status}`);
  const data = await res.json();
  return data.llamadas;
}

export interface LlamadaExterna {
  id: string;
  call_sid: string;
  numero_destino: string;
  estado: string;
  origen_externo: string;
  iniciada_en: string;
  finalizada_en: string | null;
  agente_usuario_id: string | null;
}

// "Click-to-call" pedidas por webhook desde una plataforma de terceros — ver
// POST /api/webhooks/llamar-agente (Configuración → Integraciones).
export async function listarLlamadasExternas(): Promise<LlamadaExterna[]> {
  const url = new URL("/api/llamadas/externas", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando llamadas externas: HTTP ${res.status}`);
  const data = await res.json();
  return data.llamadas;
}

export interface LlamadaDetalle {
  llamada: {
    id: string;
    call_sid: string;
    direccion: "entrante" | "saliente";
    numero_origen: string;
    numero_destino: string;
    estado: string;
    transferida: boolean;
    transferencia_destino: string | null;
    duracion_segundos: number | null;
    iniciada_en: string;
    finalizada_en: string | null;
    cola_id: string | null;
    conferencia_nombre: string | null;
    agente_call_sid: string | null;
    agente_usuario_id?: string | null;
  };
  /** Si la pidió una plataforma externa: qué regla de la API se aplicó y a qué departamento quedó. */
  origen_api?: {
    origen: string | null;
    regla_nombre: string | null;
    departamento_recibido: string | null;
    departamento_asignado: string | null;
  } | null;
  departamento_nombre?: string | null;
  transcripcion: {
    texto_completo: { hablante: string; texto: string; timestamp: string }[];
    resumen_motivo: string | null;
    resumen_solicitud: string | null;
    resumen_resultado: string | null;
    accion_pendiente: string | null;
  } | null;
  grabacion: {
    url_storage: string;
    duracion_segundos: number | null;
    hash_integridad: string;
    audioUrl: string | null;
  } | null;
  datos: { campo: string; valor: string }[];
}

export async function listarLlamadas(params: {
  q?: string;
  estado?: string;
  colaId?: string | null;
  agenteId?: string | null;
  limite?: number;
  offset?: number;
}): Promise<LlamadaResumen[]> {
  const url = new URL("/api/llamadas", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  if (params.q) url.searchParams.set("q", params.q);
  if (params.estado) url.searchParams.set("estado", params.estado);
  if (params.colaId) url.searchParams.set("colaId", params.colaId);
  if (params.agenteId) url.searchParams.set("agenteId", params.agenteId);
  if (params.limite) url.searchParams.set("limite", String(params.limite));
  if (params.offset) url.searchParams.set("offset", String(params.offset));

  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando llamadas: HTTP ${res.status}`);
  const data = await res.json();
  return data.llamadas;
}

// Usado por el panel de teléfono para saber cuándo una llamada que
// originamos pasó de "marcando" a contestada (o falló), y así arrancar/parar
// el cronómetro en vivo.
export async function buscarLlamadaPorCallSid(callSid: string): Promise<LlamadaResumen | null> {
  const url = new URL("/api/llamadas", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  url.searchParams.set("callSid", callSid);
  url.searchParams.set("limite", "1");
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error consultando llamada: HTTP ${res.status}`);
  const data = await res.json();
  return data.llamadas[0] ?? null;
}

/** Estado de una llamada por su id (lo usa el panel del asesor para saber si el cliente ya colgó). */
export async function buscarLlamadaPorId(llamadaId: string): Promise<LlamadaResumen | null> {
  const url = new URL("/api/llamadas", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  url.searchParams.set("llamadaId", llamadaId);
  url.searchParams.set("limite", "1");
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error consultando llamada: HTTP ${res.status}`);
  const data = await res.json();
  return data.llamadas[0] ?? null;
}

export async function obtenerLlamada(id: string): Promise<LlamadaDetalle> {
  const res = await fetch(new URL(`/api/llamadas/${id}`, BACKEND_URL), { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo llamada: HTTP ${res.status}`);
  return res.json();
}

export interface GuionAgente {
  prompt_personalizado?: string;
  saludo?: string;
  que_resuelve?: string;
  datos_a_tomar?: string[];
  cuando_transferir?: string;
  instrucciones_extra?: string;
}

export type TipoCampoPersonalizado = "texto" | "fecha" | "dropdown";

export interface CampoPersonalizado {
  nombre: string;
  descripcion?: string;
  tipo?: TipoCampoPersonalizado; // sin valor = "texto" (compatibilidad con campos creados antes de esto)
  opciones?: string[]; // solo aplica si tipo === "dropdown"
  api_name?: string; // clave técnica estable para integraciones (Zoho, etc.) — no cambia aunque se traduzca/edite el nombre visible
}

/** ej. "Número de póliza" -> "numero_de_poliza". Usado como valor por defecto
 * de api_name cuando no se define uno manual (a partir del nombre visible,
 * no de lo que el usuario esté escribiendo a mano en el campo api_name —
 * para eso usa sanearApiName, que no recorta guiones bajos al final). */
export function generarApiName(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // quita acentos (tildes descompuestas por normalize)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Saneo liviano para cuando el usuario ESCRIBE el api_name directamente
 * (no cuando se autogenera del nombre): solo baja a minúsculas y cambia lo
 * que no sea a-z/0-9/_ por "_", sin recortar guiones bajos al final. Recortar
 * al final rompía escribir un api_name con "_" a mano — cada vez que se
 * tecleaba "_" quedaba al final del texto en ese instante y se borraba solo,
 * así que nunca se podía completar algo como "numero_de_poliza".
 */
export function sanearApiName(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_");
}

export interface EtiquetaDisponible {
  nombre: string;
  color?: string;
}

export interface EmpresaConfig {
  id: string;
  nombre: string;
  guion_agente: GuionAgente;
  voz_agente: string | null;
  tts_provider: string | null;
  campos_personalizados: CampoPersonalizado[];
  etiquetas_disponibles: EtiquetaDisponible[];
  duracion_maxima_llamada_segundos: number;
  timeout_timbrado_segundos: number;
  tiempo_respuesta_segundos: number;
  enrutamiento_llamadas: { modo: ModoEnrutamiento; turno_actual?: number };
  retencion_grabaciones_dias: number;
  api_key: string | null;
  central_propia_activa: boolean;
  central_propia_dominio: string | null;
  central_propia_auth_tipo: "ip" | "credenciales" | null;
  central_propia_usuario: string | null;
  central_propia_saliente: boolean;
  central_propia_entrante: boolean;
  central_propia_tiene_password: boolean;
}

export async function obtenerEmpresa(): Promise<EmpresaConfig> {
  const url = new URL("/api/empresa", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo empresa: HTTP ${res.status}`);
  return res.json();
}

export async function actualizarEmpresa(data: {
  nombre: string;
  guion_agente: GuionAgente;
  voz_agente: string | null;
  tts_provider: string | null;
  campos_personalizados: CampoPersonalizado[];
  etiquetas_disponibles: EtiquetaDisponible[];
  duracion_maxima_llamada_segundos: number;
  timeout_timbrado_segundos: number;
  tiempo_respuesta_segundos: number;
}): Promise<void> {
  const res = await fetch(new URL("/api/empresa", BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, ...data }),
  });
  if (!res.ok) throw new Error(`Error actualizando empresa: HTTP ${res.status}`);
}

export async function actualizarCentralPropia(data: {
  activa?: boolean;
  dominio?: string;
  authTipo?: "ip" | "credenciales";
  usuario?: string;
  password?: string;
  saliente?: boolean;
  entrante?: boolean;
}): Promise<void> {
  const res = await fetch(new URL("/api/empresa/central-propia", BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, ...data }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error actualizando la central propia: HTTP ${res.status}`);
  }
}

export async function iniciarLlamadaSaliente(numero: string): Promise<{ callSid: string }> {
  const res = await fetch(new URL("/api/llamadas/salientes", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, numero }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error originando llamada: HTTP ${res.status}`);
  }
  return res.json();
}

export async function colgarLlamada(callSid?: string, agenteCallSid?: string): Promise<void> {
  const res = await fetch(new URL("/api/llamadas/colgar", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, callSid, agenteCallSid }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error colgando llamada: HTTP ${res.status}`);
  }
}

export async function iniciarLlamadaNormal(
  numero: string,
  colaId?: string | null,
  usuarioId?: string | null
): Promise<{ callSid: string }> {
  const res = await fetch(new URL("/api/llamadas/normal", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, numero, colaId: colaId || undefined, usuarioId: usuarioId || undefined }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error originando llamada: HTTP ${res.status}`);
  }
  return res.json();
}

// Token del softphone (Twilio Voice SDK): con esto el navegador del operador
// se registra para recibir las "llamadas normales" sin salir de la plataforma.
export async function obtenerTokenVoz(usuarioId?: string | null): Promise<{ token: string; identity: string }> {
  const url = new URL("/api/voice-token", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  if (usuarioId) url.searchParams.set("usuarioId", usuarioId);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error obteniendo token de voz: HTTP ${res.status}`);
  }
  return res.json();
}

export async function loginAgentePin(pin: string): Promise<{ usuarioId: string; nombre: string; rol: string }> {
  const res = await fetch(new URL("/api/agentes/login", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, pin }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error de login: HTTP ${res.status}`);
  }
  return res.json();
}

export type EstadoPresencia = "disponible" | "descanso" | "desconectado";

export async function marcarPresenciaAgente(
  usuarioId: string,
  opcion: boolean | { estado: EstadoPresencia }
): Promise<void> {
  const body =
    typeof opcion === "boolean" ? { usuarioId, disponible: opcion } : { usuarioId, estado: opcion.estado };
  const res = await fetch(new URL("/api/agentes/presencia", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Error actualizando presencia: HTTP ${res.status}`);
}

export interface CampanaResumen {
  id: string;
  nombre: string;
  estado: "borrador" | "en_curso" | "pausada" | "completada";
  reintentos_max: number;
  horas_entre_reintentos: number;
  creado_en: string;
  total_contactos: string;
  completados: string;
  fallidos: string;
  pendientes: string;
  llamando: string;
  programada_para: string | null;
  etiqueta: string | null;
}

export interface CampanaContacto {
  id: string;
  numero: string;
  nombre: string | null;
  estado: "pendiente" | "llamando" | "completada" | "fallida";
  intentos: number;
  ultima_llamada_id: string | null;
  proximo_intento_en: string;
  creado_en: string;
}

export interface CampanaDetalle {
  campana: {
    id: string;
    empresa_id: string;
    nombre: string;
    estado: CampanaResumen["estado"];
    reintentos_max: number;
    horas_entre_reintentos: number;
    guion_override: GuionAgente | null;
    creado_en: string;
    programada_para: string | null;
    etiqueta: string | null;
  };
  contactos: CampanaContacto[];
}

export async function listarCampanas(): Promise<CampanaResumen[]> {
  const url = new URL("/api/campanas", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando campañas: HTTP ${res.status}`);
  const data = await res.json();
  return data.campanas;
}

export async function crearCampana(data: {
  nombre: string;
  contactos: { numero: string; nombre?: string; variables?: Record<string, string> }[];
  reintentosMax: number;
  horasEntreReintentos: number;
  guionOverride?: GuionAgente | null;
  programadaPara?: string | null;
  etiqueta?: string | null;
  promptId?: string | null;
}): Promise<{ campanaId: string }> {
  const res = await fetch(new URL("/api/campanas", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, ...data }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error creando campaña: HTTP ${res.status}`);
  }
  return res.json();
}

export async function obtenerCampana(id: string): Promise<CampanaDetalle> {
  const res = await fetch(new URL(`/api/campanas/${id}`, BACKEND_URL), { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo campaña: HTTP ${res.status}`);
  return res.json();
}

export async function iniciarCampana(id: string): Promise<void> {
  const res = await fetch(new URL(`/api/campanas/${id}/iniciar`, BACKEND_URL), { method: "POST" });
  if (!res.ok) throw new Error(`Error iniciando campaña: HTTP ${res.status}`);
}

export type RangoFecha = "hoy" | "ayer" | "semana" | "semana_pasada" | "mes";

export interface Resumen {
  rango: RangoFecha;
  llamadas_hoy: string;
  llamadas_activas: string;
  transferidas_hoy: string;
  entrantes_hoy: string;
  salientes_hoy: string;
  completadas_hoy: string;
  fallidas_hoy: string;
  campanas_activas: string;
  satisfaccion: {
    positivas: number;
    neutrales: number;
    negativas: number;
    total_evaluadas: number;
    porcentaje_positiva: number | null;
  };
  llamadas_por_dia: { dia: string; entrantes: string; salientes: string }[];
}

export async function obtenerResumen(colaId?: string | null, rango?: RangoFecha): Promise<Resumen> {
  const url = new URL("/api/resumen", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  if (colaId) url.searchParams.set("colaId", colaId);
  if (rango) url.searchParams.set("rango", rango);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo resumen: HTTP ${res.status}`);
  return res.json();
}

export interface TiempoConectadoAgente {
  id: string;
  nombre: string;
  rol: string;
  conectado_ahora: boolean;
  segundos_conectado: string;
}

export async function obtenerTiempoConectado(rango?: RangoFecha): Promise<TiempoConectadoAgente[]> {
  const url = new URL("/api/agentes/tiempo-conectado", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  if (rango) url.searchParams.set("rango", rango);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo tiempo conectado: HTTP ${res.status}`);
  const data = await res.json();
  return data.agentes;
}

export async function pausarCampana(id: string): Promise<void> {
  const res = await fetch(new URL(`/api/campanas/${id}/pausar`, BACKEND_URL), { method: "POST" });
  if (!res.ok) throw new Error(`Error pausando campaña: HTTP ${res.status}`);
}

export async function probarCampana(id: string, numero: string): Promise<{ callSid: string }> {
  const res = await fetch(new URL(`/api/campanas/${id}/probar`, BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ numero }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error originando llamada de prueba: HTTP ${res.status}`);
  }
  return res.json();
}

export interface CampanaReporte {
  total: string;
  completados: string;
  fallidos: string;
  pendientes: string;
  llamando: string;
  duracion_promedio_segundos: string | null;
  satisfaccion_positiva: string;
  satisfaccion_neutral: string;
  satisfaccion_negativa: string;
}

export async function obtenerReporteCampana(id: string): Promise<CampanaReporte> {
  const res = await fetch(new URL(`/api/campanas/${id}/reporte`, BACKEND_URL), { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo reporte de campaña: HTTP ${res.status}`);
  const data = await res.json();
  return data.reporte;
}

export interface ContactoResumen {
  id: string;
  numero: string;
  nombre: string | null;
  apellido: string | null;
  datos: Record<string, string>;
  etiquetas: string[];
  creado_en: string;
  actualizado_en: string;
  propietario_usuario_id: string | null;
  propietario_nombre: string | null;
}

export interface ContactoDetalle {
  contacto: ContactoResumen & { notas: string | null };
  llamadas: {
    id: string;
    direccion: "entrante" | "saliente";
    estado: string;
    duracion_segundos: number | null;
    iniciada_en: string;
  }[];
}

export async function listarContactos(q?: string, propietarioId?: string, visiblePara?: string): Promise<ContactoResumen[]> {
  const url = new URL("/api/contactos", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  if (q) url.searchParams.set("q", q);
  if (propietarioId) url.searchParams.set("propietarioId", propietarioId);
  if (visiblePara) url.searchParams.set("visiblePara", visiblePara);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando contactos: HTTP ${res.status}`);
  const data = await res.json();
  return data.contactos;
}

export async function listarContactosPorEtiqueta(etiqueta: string): Promise<ContactoResumen[]> {
  const url = new URL("/api/contactos", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  url.searchParams.set("etiqueta", etiqueta);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando contactos por etiqueta: HTTP ${res.status}`);
  const data = await res.json();
  return data.contactos;
}

export async function obtenerContacto(id: string, visiblePara?: string): Promise<ContactoDetalle> {
  const url = new URL(`/api/contactos/${id}`, BACKEND_URL);
  if (visiblePara) url.searchParams.set("visiblePara", visiblePara);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo contacto: HTTP ${res.status}`);
  return res.json();
}

export async function actualizarEtiquetasContacto(id: string, etiquetas: string[]): Promise<void> {
  const res = await fetch(new URL(`/api/contactos/${id}/etiquetas`, BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ etiquetas }),
  });
  if (!res.ok) throw new Error(`Error actualizando etiquetas: HTTP ${res.status}`);
}

export async function actualizarDatosContacto(id: string, datos: Record<string, string>): Promise<void> {
  const res = await fetch(new URL(`/api/contactos/${id}/datos`, BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ datos }),
  });
  if (!res.ok) throw new Error(`Error actualizando datos: HTTP ${res.status}`);
}

export async function eliminarContacto(id: string): Promise<void> {
  const res = await fetch(new URL(`/api/contactos/${id}`, BACKEND_URL), { method: "DELETE" });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error eliminando contacto: HTTP ${res.status}`);
  }
}

export async function actualizarInfoContacto(
  id: string,
  data: { nombre?: string; apellido?: string; numero?: string }
): Promise<void> {
  const res = await fetch(new URL(`/api/contactos/${id}/info`, BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error actualizando el contacto: HTTP ${res.status}`);
  }
}

export async function actualizarPropietarioContacto(id: string, propietarioUsuarioId: string | null): Promise<void> {
  const res = await fetch(new URL(`/api/contactos/${id}/propietario`, BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ propietarioUsuarioId }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error actualizando propietario: HTTP ${res.status}`);
  }
}

export interface WebhookRecibido {
  id: string;
  endpoint: "llamar-agente" | "llamadas" | "contactos" | "prueba";
  body: Record<string, unknown>;
  ok: boolean;
  error: string | null;
  es_prueba: boolean;
  call_sid: string | null;
  creado_en: string;
}

// Bitácora de qué llegó a los webhooks públicos (Configuración →
// Integraciones → "Probar antes de conectar").
export async function listarWebhooksRecientes(opts?: {
  limite?: number;
  offset?: number;
  endpoint?: string;
  ok?: boolean;
}): Promise<{ solicitudes: WebhookRecibido[]; total: number }> {
  const url = new URL("/api/webhooks/recientes", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  if (opts?.limite) url.searchParams.set("limite", String(opts.limite));
  if (opts?.offset) url.searchParams.set("offset", String(opts.offset));
  if (opts?.endpoint) url.searchParams.set("endpoint", opts.endpoint);
  if (opts?.ok !== undefined) url.searchParams.set("ok", String(opts.ok));
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando solicitudes recibidas: HTTP ${res.status}`);
  const data = await res.json();
  return { solicitudes: data.solicitudes, total: data.total ?? data.solicitudes.length };
}

export interface ReglaApiLlamadas {
  id: string;
  nombre: string;
  campo: string;
  operador: "igual" | "contiene" | "existe";
  valor: string;
  prompt_personalizado: string;
  // La IA puede consultar el prompt general de la empresa como referencia (sin cambiar su guion).
  usar_prompt_generico: boolean;
  activa: boolean;
  orden: number;
  // Horario opcional: espera en minutos y/o fecha fija (ISO) para la llamada.
  retraso_minutos: number | null;
  fecha_programada: string | null;
  // "HH:MM": la llamada sale la próxima vez que sea esa hora (en zona_horaria).
  hora_del_dia: string | null;
  zona_horaria: string | null;
}

export async function listarReglasApiLlamadas(): Promise<ReglaApiLlamadas[]> {
  const url = new URL("/api/reglas-api-llamadas", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando reglas: HTTP ${res.status}`);
  const data = await res.json();
  return data.reglas;
}

export async function crearReglaApiLlamadas(data: {
  nombre: string;
  campo: string;
  operador: string;
  valor: string;
  promptPersonalizado: string;
  usarPromptGenerico?: boolean;
  retrasoMinutos?: number | null;
  fechaProgramada?: string | null;
  horaDelDia?: string | null;
  zonaHoraria?: string | null;
}): Promise<void> {
  const res = await fetch(new URL("/api/reglas-api-llamadas", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, ...data }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error creando la regla: HTTP ${res.status}`);
  }
}

export async function actualizarReglaApiLlamadas(
  id: string,
  data: {
    nombre?: string;
    campo?: string;
    operador?: string;
    valor?: string;
    promptPersonalizado?: string;
    usarPromptGenerico?: boolean;
    activa?: boolean;
    // Si viene, reemplaza todo el horario de la regla.
    horario?: {
      retrasoMinutos: number | null;
      fechaProgramada: string | null;
      horaDelDia: string | null;
      zonaHoraria: string | null;
    };
  }
): Promise<void> {
  const url = new URL(`/api/reglas-api-llamadas/${id}`, BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `No se pudo actualizar la regla (HTTP ${res.status})`);
  }
}

export async function eliminarReglaApiLlamadas(id: string): Promise<void> {
  const url = new URL(`/api/reglas-api-llamadas/${id}`, BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) throw new Error(`Error eliminando la regla: HTTP ${res.status}`);
}

export interface ResultadoPruebaRegla {
  aplicada: { id: string; nombre: string } | null;
  evaluadas: { id: string; nombre: string; activa: boolean; coincide: boolean }[];
}

// Simula qué regla aplicaría para un body de ejemplo, sin llamar a nadie.
export async function probarReglasApiLlamadas(payload: unknown): Promise<ResultadoPruebaRegla> {
  const res = await fetch(new URL("/api/reglas-api-llamadas/probar", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, payload }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error probando las reglas: HTTP ${res.status}`);
  }
  return res.json();
}

export async function obtenerWebhookRecibido(id: string): Promise<WebhookRecibido> {
  const res = await fetch(new URL(`/api/webhooks/recientes/${id}`, BACKEND_URL), { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo la solicitud: HTTP ${res.status}`);
  const data = await res.json();
  return data.solicitud;
}

export type EndpointWebhookPrueba = "llamar-agente" | "llamadas" | "contactos";

// Dispara una solicitud REAL contra nuestro propio webhook (con el api_key
// real de la empresa, server-side, nunca expuesto al navegador) para que se
// pueda probar sin depender de tener ya lista la plataforma de terceros.
export async function probarWebhook(
  endpoint: EndpointWebhookPrueba,
  payload: Record<string, unknown>
): Promise<{ status: number; body: unknown }> {
  const empresa = await obtenerEmpresa();
  if (!empresa.api_key) {
    throw new Error("Genera un API key primero (arriba en esta misma página).");
  }
  const res = await fetch(new URL(`/api/webhooks/${endpoint}`, BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": empresa.api_key, "x-prueba-interna": "1" },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

export async function importarContactos(
  contactos: { numero: string; nombre?: string; apellido?: string; datos?: Record<string, string> }[]
): Promise<{ insertados: number; actualizados: number }> {
  const res = await fetch(new URL("/api/contactos/importar", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, contactos }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error importando contactos: HTTP ${res.status}`);
  }
  return res.json();
}

export type DisparadorFlujo =
  | "llamada_completada"
  | "llamada_no_contesta"
  | "llamada_transferida"
  | "cliente_no_interesado"
  | "cliente_interesado"
  | "etiqueta_agregada";
export type AccionFlujo =
  | "agregar_etiqueta"
  | "crear_solicitud"
  | "llamar_contacto"
  | "enviar_webhook"
  | "detener_seguimientos"
  | "pausar_numero";

export interface FlujoTrabajo {
  id: string;
  nombre: string;
  disparador: DisparadorFlujo;
  disparador_datos: { etiqueta?: string; variable?: string; valor?: string };
  accion: AccionFlujo;
  accion_datos: {
    etiqueta?: string;
    tipo?: string;
    descripcion?: string;
    modo?: "inmediato" | "programada";
    fecha?: string;
    retraso_minutos?: number | string;
    url?: string;
    incluir_transcripcion?: boolean | string;
    dias?: number | string;
  };
  activo: boolean;
  creado_en: string;
}

export async function listarFlujosTrabajo(): Promise<FlujoTrabajo[]> {
  const url = new URL("/api/flujos-trabajo", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando flujos: HTTP ${res.status}`);
  const data = await res.json();
  return data.flujos;
}

export async function crearFlujoTrabajo(data: {
  nombre: string;
  disparador: DisparadorFlujo;
  disparadorDatos?: Record<string, string>;
  accion: AccionFlujo;
  accionDatos: Record<string, string>;
}): Promise<void> {
  const res = await fetch(new URL("/api/flujos-trabajo", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, ...data }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error creando flujo: HTTP ${res.status}`);
  }
}

export async function activarFlujoTrabajo(id: string): Promise<void> {
  const res = await fetch(new URL(`/api/flujos-trabajo/${id}/activar`, BACKEND_URL), { method: "POST" });
  if (!res.ok) throw new Error(`Error activando flujo: HTTP ${res.status}`);
}

export async function desactivarFlujoTrabajo(id: string): Promise<void> {
  const res = await fetch(new URL(`/api/flujos-trabajo/${id}/desactivar`, BACKEND_URL), { method: "POST" });
  if (!res.ok) throw new Error(`Error desactivando flujo: HTTP ${res.status}`);
}

export interface NumeroPausado {
  id: string;
  numero: string;
  hasta: string | null;
  motivo: string | null;
  creado_en: string;
}

export async function listarNumerosPausados(): Promise<NumeroPausado[]> {
  const url = new URL("/api/numeros-pausados", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando números en pausa: HTTP ${res.status}`);
  return ((await res.json()) as { pausados: NumeroPausado[] }).pausados;
}

export async function quitarNumeroPausado(id: string): Promise<void> {
  const url = new URL(`/api/numeros-pausados/${id}`, BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) throw new Error(`Error quitando la pausa: HTTP ${res.status}`);
}

export async function eliminarFlujoTrabajo(id: string): Promise<void> {
  const res = await fetch(new URL(`/api/flujos-trabajo/${id}`, BACKEND_URL), { method: "DELETE" });
  if (!res.ok) throw new Error(`Error eliminando flujo: HTTP ${res.status}`);
}

// Agentes del softphone web (entran con PIN, no con contraseña todavía),
// organizados en colas, cada una con su propio modo de reparto de llamadas.
export type ModoEnrutamiento = "todos" | "round_robin" | "disponibilidad" | "menos_llamadas" | "ultimo_operador" | "operador_origen";

export interface Agente {
  id: string;
  nombre: string;
  email: string;
  telefono: string | null;
  // Id/código en un sistema externo (CRM, planilla, etc.) — puramente
  // informativo, para que una integración identifique a este usuario sin
  // depender del email. No lo usa nada de la plataforma internamente.
  id_externo: string | null;
  ids_externos: { fuente: string; valor: string }[];
  rol: string;
  pin: string | null;
  disponible: boolean;
  ultima_conexion: string | null;
  cola_id: string | null;
  cola_nombre: string | null;
  tiene_acceso_dashboard: boolean;
  tiene_avatar: boolean;
  totp_habilitado: boolean;
  estado_presencia: EstadoPresencia;
}

export interface Cola {
  id: string;
  nombre: string;
  enrutamiento: { modo: ModoEnrutamiento; turno_actual?: number };
  agentes_asignados: number;
  destino_llamadas: "plataforma" | "central" | "ambos" | null;
}

export async function listarAgentes(): Promise<Agente[]> {
  const url = new URL("/api/agentes", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando agentes: HTTP ${res.status}`);
  const data = await res.json();
  return data.agentes;
}

export async function obtenerAgentePropio(
  usuarioId: string
): Promise<{ id: string; nombre: string; disponible: boolean; estado_presencia: EstadoPresencia } | null> {
  const res = await fetch(new URL(`/api/agentes/${usuarioId}`, BACKEND_URL), { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Error obteniendo agente: HTTP ${res.status}`);
  const data = await res.json();
  return data.agente;
}

export async function crearAgente(data: {
  nombre: string;
  email: string;
  telefono?: string;
  idExterno?: string;
  pin?: string;
  password?: string;
  rol?: string;
  colaId?: string | null;
}): Promise<void> {
  const res = await fetch(new URL("/api/agentes", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, ...data }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error creando agente: HTTP ${res.status}`);
  }
}

export async function eliminarAgente(id: string): Promise<void> {
  const res = await fetch(new URL(`/api/agentes/${id}`, BACKEND_URL), { method: "DELETE" });
  if (!res.ok) throw new Error(`Error eliminando agente: HTTP ${res.status}`);
}

export async function actualizarIdExternoAgente(id: string, idExterno: string): Promise<void> {
  const res = await fetch(new URL(`/api/agentes/${id}`, BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ idExterno }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error actualizando el id externo: HTTP ${res.status}`);
  }
}

export async function guardarIdsExternosAgente(id: string, ids: { fuente: string; valor: string }[]): Promise<void> {
  const res = await fetch(new URL(`/api/agentes/${id}/ids-externos`, BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, ids }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error guardando los ids: HTTP ${res.status}`);
  }
}

export async function actualizarColaAgente(id: string, colaId: string | null): Promise<void> {
  const res = await fetch(new URL(`/api/agentes/${id}`, BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ colaId }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `No se pudo cambiar el departamento (HTTP ${res.status})`);
  }
}

export async function actualizarPasswordAgente(id: string, password: string): Promise<void> {
  const res = await fetch(new URL(`/api/agentes/${id}`, BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error actualizando la contraseña: HTTP ${res.status}`);
  }
}

export interface SesionUsuario {
  usuarioId: string;
  nombre: string;
  rol: string;
  colaId: string | null;
  permisos?: Permisos;
}

export type ResultadoLogin = SesionUsuario | { requiere2fa: true; desafioToken: string };

// Si el usuario tiene 2FA activo, el backend devuelve {requiere2fa,
// desafioToken} en vez de la sesión — ver verificar2FA() abajo, que
// completa el login con el código de la app autenticadora.
export async function loginUsuario(email: string, password: string): Promise<ResultadoLogin> {
  const res = await fetch(new URL("/api/auth/login", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, email, password }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error de login: HTTP ${res.status}`);
  }
  return res.json();
}

export async function verificar2FA(desafioToken: string, codigo: string): Promise<SesionUsuario> {
  const res = await fetch(new URL("/api/auth/verificar-2fa", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ desafioToken, codigo }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error verificando el código: HTTP ${res.status}`);
  }
  return res.json();
}

// Monitoreo de llamadas en vivo (solo admin): unirse a escuchar una
// "llamada normal" en curso, sin que cliente ni agente lo noten, y
// opcionalmente intervenir (hablar) desde ahí.
export async function escucharLlamada(
  llamadaId: string,
  adminUsuarioId: string
): Promise<{ conferenciaSid: string; participanteCallSid: string }> {
  const res = await fetch(new URL(`/api/llamadas/${llamadaId}/escuchar`, BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ adminUsuarioId }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error uniéndose a la llamada: HTTP ${res.status}`);
  }
  return res.json();
}

export async function intervenirLlamada(opts: {
  conferenciaSid: string;
  participanteCallSid: string;
  activar: boolean;
}): Promise<void> {
  const res = await fetch(new URL("/api/llamadas/intervenir", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, ...opts }),
  });
  if (!res.ok) throw new Error(`Error cambiando de modo: HTTP ${res.status}`);
}

export async function dejarDeEscucharLlamada(participanteCallSid: string): Promise<void> {
  const res = await fetch(new URL("/api/llamadas/dejar-de-escuchar", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, participanteCallSid }),
  });
  if (!res.ok) throw new Error(`Error saliendo de la llamada: HTTP ${res.status}`);
}

export interface RegistroAuditoria {
  id: string;
  usuario_nombre: string;
  accion: string;
  entidad: string;
  detalle: Record<string, unknown>;
  creado_en: string;
}

export async function listarAuditoria(): Promise<RegistroAuditoria[]> {
  const url = new URL("/api/auditoria", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando auditoría: HTTP ${res.status}`);
  const data = await res.json();
  return data.registros;
}

// Registra en el historial de auditoría quién hizo qué. `usuarioId`/`nombre`
// vienen de la sesión del que ejecuta la acción — se llama desde el propio
// server action de Configuración justo después de guardar con éxito.
export async function registrarAuditoria(opts: {
  usuarioId: string;
  usuarioNombre: string;
  accion: string;
  entidad: string;
  detalle?: Record<string, unknown>;
}): Promise<void> {
  await fetch(new URL("/api/auditoria", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, ...opts }),
  }).catch(() => {}); // la auditoría no debe romper el flujo si falla
}

export async function actualizarEnrutamiento(modo: ModoEnrutamiento): Promise<void> {
  const res = await fetch(new URL("/api/empresa/enrutamiento", BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, modo }),
  });
  if (!res.ok) throw new Error(`Error actualizando enrutamiento: HTTP ${res.status}`);
}

export async function actualizarRetencionGrabaciones(dias: number): Promise<void> {
  const res = await fetch(new URL("/api/empresa/retencion-grabaciones", BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, dias }),
  });
  if (!res.ok) throw new Error(`Error actualizando retención de grabaciones: HTTP ${res.status}`);
}

// Uso de almacenamiento (Configuración → Almacenamiento).
export interface AlmacenamientoUso {
  totalBytes: number;
  totalGrabaciones: number;
  porMes: { mes: string; bytes: number; cantidad: number }[];
}

export async function obtenerAlmacenamiento(): Promise<AlmacenamientoUso> {
  const url = new URL("/api/almacenamiento", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo uso de almacenamiento: HTTP ${res.status}`);
  return res.json();
}

export async function eliminarTodasGrabaciones(): Promise<{ borradas: number; pendientes: number }> {
  const url = new URL("/api/grabaciones", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { method: "DELETE" });
  return leerJson(res, "Error borrando las grabaciones");
}

// Conexión con Zoho WorkDrive (OAuth) — el cliente inicia sesión con su
// propia cuenta de Zoho, esto solo consulta/gestiona el estado ya conectado.
export interface EstadoZohoWorkDrive {
  configurado: boolean; // si la plataforma ya registró su app en Zoho
  conectado: boolean; // si ESTA empresa ya autorizó el acceso
  carpetaId: string | null;
}

export async function obtenerEstadoZoho(): Promise<EstadoZohoWorkDrive> {
  const url = new URL("/api/integraciones/zoho-workdrive/estado", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo estado de Zoho WorkDrive: HTTP ${res.status}`);
  return res.json();
}

export async function guardarCarpetaZoho(carpetaId: string): Promise<void> {
  const res = await fetch(new URL("/api/integraciones/zoho-workdrive/carpeta", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, carpetaId }),
  });
  if (!res.ok) throw new Error(`Error guardando carpeta de Zoho WorkDrive: HTTP ${res.status}`);
}

export async function desconectarZoho(): Promise<void> {
  const res = await fetch(new URL("/api/integraciones/zoho-workdrive/desconectar", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID }),
  });
  if (!res.ok) throw new Error(`Error desconectando Zoho WorkDrive: HTTP ${res.status}`);
}

// API key para que plataformas externas pidan llamadas vía webhook
// (POST /api/webhooks/llamadas) — Configuración → Integraciones.
export async function regenerarApiKey(): Promise<{ apiKey: string }> {
  const res = await fetch(new URL("/api/empresa/regenerar-api-key", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID }),
  });
  if (!res.ok) throw new Error(`Error generando API key: HTTP ${res.status}`);
  return res.json();
}

export async function listarColas(): Promise<Cola[]> {
  const url = new URL("/api/colas", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando colas: HTTP ${res.status}`);
  const data = await res.json();
  return data.colas;
}

export async function crearCola(nombre: string): Promise<void> {
  const res = await fetch(new URL("/api/colas", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, nombre }),
  });
  if (!res.ok) throw new Error(`Error creando cola: HTTP ${res.status}`);
}

export async function actualizarEnrutamientoCola(id: string, modo: ModoEnrutamiento): Promise<ModoEnrutamiento> {
  const res = await fetch(new URL(`/api/colas/${id}/enrutamiento`, BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ modo }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`No se pudo guardar el modo (HTTP ${res.status})`);
  const data = (await res.json().catch(() => ({}))) as { modo?: ModoEnrutamiento };
  return data.modo ?? modo;
}

export async function eliminarCola(id: string): Promise<void> {
  const res = await fetch(new URL(`/api/colas/${id}`, BACKEND_URL), { method: "DELETE" });
  if (!res.ok) throw new Error(`Error eliminando cola: HTTP ${res.status}`);
}

export type DestinoLlamadas = "plataforma" | "central" | "ambos";

export interface ExtensionCentral {
  id: string;
  numero: string;
  nombre: string | null;
  cola_id: string | null;
  cola_nombre: string | null;
  activa: boolean;
  // Vendedor dueño de este teléfono (para el reparto «Al operador que originó la llamada»).
  usuario_id: string | null;
  usuario_nombre: string | null;
  // Teléfono propio del vendedor: no entra al timbre del grupo del departamento.
  solo_directa: boolean;
}

// Contexto para quien atiende una llamada que la IA transfirió (panel de
// teléfono → pestaña "Contexto"). Ver backend routes/contexto-transferencias.ts.
export interface TransferenciaContexto {
  id: string;
  estado: string;
  iniciada_en: string;
  resumen_en: string | null;
  numero: string;
  cola_nombre: string | null;
  resumen_listo: boolean;
  contacto: {
    nombre: string | null;
    apellido: string | null;
    etiquetas: string[];
    datos: Record<string, unknown>;
  } | null;
  resumen: {
    motivo: string | null;
    solicitud: string | null;
    resultado: string | null;
    accion_pendiente: string | null;
    satisfaccion: "positiva" | "neutral" | "negativa" | null;
  };
  datos_capturados: { campo: string; valor: string }[];
  turnos: { hablante: "agente" | "cliente"; texto: string }[];
}

export async function listarTransferenciasRecientes(
  colaId?: string,
  usuarioId?: string
): Promise<{ activo: boolean; llamadas: TransferenciaContexto[] }> {
  const url = new URL("/api/llamadas/transferidas-recientes", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  if (colaId) url.searchParams.set("colaId", colaId);
  if (usuarioId) url.searchParams.set("usuarioId", usuarioId);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando transferencias: HTTP ${res.status}`);
  return res.json();
}

export async function actualizarResumenTransferencia(activo: boolean): Promise<void> {
  await enviarJson("/api/enrutamiento/resumen", "PUT", { empresaId: EMPRESA_ID, activo }, "Error guardando la opción");
}

// Cola de espera: clientes que la IA transfirió y esperan en línea porque no
// había asesores disponibles. Ver backend routes/cola-espera.ts.
export interface LlamadaEnCola {
  id: string;
  numero: string;
  desde: string;
  espera_segundos: number;
  cola_nombre: string | null;
  contacto_nombre: string | null;
  motivo: string | null;
  solicitud: string | null;
  dirigida_a?: string | null;
  dirigida_a_nombre?: string | null;
}

export async function listarColaEspera(colaId?: string, usuarioId?: string, verTodas = false): Promise<LlamadaEnCola[]> {
  const url = new URL("/api/cola-espera", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  if (colaId) url.searchParams.set("colaId", colaId);
  if (usuarioId) url.searchParams.set("usuarioId", usuarioId);
  if (verTodas) url.searchParams.set("verTodas", "true");
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando la cola de espera: HTTP ${res.status}`);
  const data = await res.json();
  return data.llamadas ?? [];
}

export async function atenderLlamadaCola(llamadaId: string, usuarioId?: string, verTodas = false): Promise<void> {
  await enviarJson(
    `/api/cola-espera/${encodeURIComponent(llamadaId)}/atender`,
    "POST",
    { empresaId: EMPRESA_ID, usuarioId, verTodas },
    "No se pudo atender la llamada"
  );
}

/** Cierra una llamada (cuelga al cliente): buzón de voz o nadie contesta. */
export async function cerrarLlamadaPorId(llamadaId: string): Promise<void> {
  await enviarJson(
    `/api/llamadas/${encodeURIComponent(llamadaId)}/cerrar`,
    "POST",
    { empresaId: EMPRESA_ID },
    "No se pudo cerrar la llamada"
  );
}

export type TipoEspera = "musica" | "audio" | "mensaje" | "mensaje_musica" | "silencio";

// Lo que oye el cliente mientras espera (en pausa o tras una transferencia).
export interface EsperaCliente {
  tipo: TipoEspera;
  audioUrl: string | null;
  mensaje: string | null;
  aviso: string | null;
}

export async function actualizarEsperaCliente(data: EsperaCliente): Promise<void> {
  await enviarJson("/api/enrutamiento/espera", "PUT", { empresaId: EMPRESA_ID, ...data }, "Error guardando la espera");
}

export async function actualizarColaEspera(activa: boolean, maxMinutos: number): Promise<void> {
  await enviarJson(
    "/api/enrutamiento/cola-espera",
    "PUT",
    { empresaId: EMPRESA_ID, activa, maxMinutos },
    "Error guardando la cola de espera"
  );
}

export async function obtenerEnrutamiento(): Promise<{
  destino: DestinoLlamadas;
  mostrarResumen: boolean;
  colaEspera: { activa: boolean; maxMinutos: number };
  espera: EsperaCliente;
  extensiones: ExtensionCentral[];
}> {
  const url = new URL("/api/enrutamiento", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo el enrutamiento: HTTP ${res.status}`);
  return res.json();
}

async function enviarJson(path: string, method: string, body: unknown, errorPrefijo: string): Promise<void> {
  const res = await fetch(new URL(path, BACKEND_URL), {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? `${errorPrefijo}: HTTP ${res.status}`);
  }
}

export async function actualizarDestinoEmpresa(destino: DestinoLlamadas): Promise<void> {
  await enviarJson("/api/enrutamiento/destino", "PUT", { empresaId: EMPRESA_ID, destino }, "Error guardando el destino");
}

export async function actualizarDestinoCola(colaId: string, destino: DestinoLlamadas | null): Promise<void> {
  await enviarJson(`/api/colas/${colaId}/destino`, "PUT", { empresaId: EMPRESA_ID, destino }, "Error guardando el destino de la cola");
}

export async function crearExtensionCentral(data: { numero: string; nombre?: string; colaId?: string | null; usuarioId?: string | null; soloDirecta?: boolean }): Promise<void> {
  await enviarJson("/api/extensiones", "POST", { empresaId: EMPRESA_ID, ...data }, "Error creando la extensión");
}

export async function actualizarExtensionCentral(
  id: string,
  data: { nombre?: string | null; colaId?: string | null; activa?: boolean; usuarioId?: string | null; soloDirecta?: boolean }
): Promise<void> {
  await enviarJson(`/api/extensiones/${id}`, "PUT", { empresaId: EMPRESA_ID, ...data }, "Error actualizando la extensión");
}

export async function eliminarExtensionCentral(id: string): Promise<void> {
  const url = new URL(`/api/extensiones/${id}`, BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) throw new Error(`Error eliminando la extensión: HTTP ${res.status}`);
}

export interface ImpactoEliminacionCatalogo {
  contactos: number;
  /** Solo campos: registros de datos capturados por la IA en llamadas. */
  registros?: number;
  flujos?: { id: string; nombre: string }[];
}

async function leerJson<T>(res: Response, errorPrefijo: string): Promise<T> {
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? `${errorPrefijo}: HTTP ${res.status}`);
  }
  return res.json();
}

function urlCatalogo(path: string, nombre: string): URL {
  const url = new URL(path, BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  url.searchParams.set("nombre", nombre);
  return url;
}

export async function obtenerImpactoEtiqueta(nombre: string): Promise<ImpactoEliminacionCatalogo> {
  const res = await fetch(urlCatalogo("/api/etiquetas/impacto", nombre), { cache: "no-store" });
  return leerJson(res, "Error calculando el impacto");
}

export async function eliminarEtiquetaCatalogo(nombre: string): Promise<void> {
  const res = await fetch(urlCatalogo("/api/etiquetas", nombre), { method: "DELETE" });
  await leerJson(res, "Error eliminando la etiqueta");
}

export async function obtenerImpactoCampo(nombre: string): Promise<ImpactoEliminacionCatalogo> {
  const res = await fetch(urlCatalogo("/api/campos-personalizados/impacto", nombre), { cache: "no-store" });
  return leerJson(res, "Error calculando el impacto");
}

export async function eliminarCampoCatalogo(nombre: string): Promise<void> {
  const res = await fetch(urlCatalogo("/api/campos-personalizados", nombre), { method: "DELETE" });
  await leerJson(res, "Error eliminando el campo");
}

export interface ElementoHuerfano {
  nombre: string;
  contactos: number;
}

// Etiquetas/campos que siguen guardados en contactos pero ya no existen en la
// configuración de la empresa.
export async function listarEtiquetasHuerfanas(): Promise<ElementoHuerfano[]> {
  const url = new URL("/api/etiquetas/huerfanas", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  const data = await leerJson<{ etiquetas: ElementoHuerfano[] }>(res, "Error listando etiquetas sin configurar");
  return data.etiquetas;
}

export async function listarCamposHuerfanos(): Promise<ElementoHuerfano[]> {
  const url = new URL("/api/campos-personalizados/huerfanos", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  const data = await leerJson<{ campos: ElementoHuerfano[] }>(res, "Error listando campos sin configurar");
  return data.campos;
}

// ───────────── Roles y permisos ─────────────
export interface Rol {
  id: string;
  clave: string;
  nombre: string;
  descripcion: string | null;
  permisos: Permisos;
  sistema: boolean;
  usuarios: number;
}

export async function listarRoles(): Promise<Rol[]> {
  const url = new URL("/api/roles", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  const data = await leerJson<{ roles: Rol[] }>(res, "Error listando roles");
  return data.roles;
}

export async function crearRol(data: { nombre: string; descripcion?: string; permisos: Permisos }): Promise<void> {
  await enviarJson("/api/roles", "POST", { empresaId: EMPRESA_ID, ...data }, "Error creando el rol");
}

export async function actualizarRol(
  id: string,
  data: { nombre?: string; descripcion?: string; permisos?: Permisos }
): Promise<void> {
  await enviarJson(`/api/roles/${id}`, "PUT", { empresaId: EMPRESA_ID, ...data }, "Error guardando el rol");
}

export async function eliminarRol(id: string): Promise<void> {
  const url = new URL(`/api/roles/${id}`, BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { method: "DELETE" });
  await leerJson<{ ok: boolean }>(res, "Error eliminando el rol");
}

export async function actualizarRolAgente(id: string, rol: string): Promise<void> {
  await enviarJson(`/api/agentes/${id}`, "PUT", { rol }, "No se pudo cambiar el rol");
}

// ───────────── Reporte de llamadas de IA ─────────────
export type TipoReporte = "entrante" | "campana" | "api" | "flujo" | "click_to_call";

export interface ReporteIA {
  periodo: { desde: string; hasta: string; zona: string; campanaId: string | null; tipo: TipoReporte | null };
  resumen: {
    total: number;
    entrantes: number;
    salientes: number;
    no_contestadas: number;
    buzon: number;
    numero_inexistente: number;
    cerradas_sin_contacto: number;
    otras_no_contestadas: number;
    con_conversacion: number;
    transferidas: number;
    atendidas_por_asesor: number;
    con_grabacion: number;
    duracion_promedio_segundos: number;
    segundos_totales: number;
    sat_positiva: number;
    sat_neutral: number;
    sat_negativa: number;
  };
  por_dia: { dia: string; total: number; con_conversacion: number; no_contestadas: number; transferidas: number }[];
  por_campana: {
    campana_id: string;
    campana_nombre: string;
    llamadas: number;
    con_conversacion: number;
    no_contestadas: number;
    buzon: number;
    transferidas: number;
  }[];
  motivos: { motivo: string; n: number }[];
  solicitudes: { tipo: string; n: number }[];
  por_tipo: {
    tipo: string;
    llamadas: number;
    con_conversacion: number;
    no_contestadas: number;
    transferidas: number;
    con_grabacion: number;
  }[];
  por_regla: { regla: string; llamadas: number; transferidas: number }[];
  por_departamento: { departamento: string; llamadas: number; transferidas: number }[];
}

export interface LlamadaReporte {
  id: string;
  fecha: string;
  direccion: "entrante" | "saliente";
  numero_cliente: string;
  tipo: string;
  tipo_texto: string;
  detalle: string;
  resultado: string;
  departamento: string;
  regla: string;
  departamento_recibido: string;
  transferida: boolean;
  duracion_segundos: number;
  asesor: string;
  satisfaccion: string;
  motivo: string;
  tiene_grabacion: boolean;
  grabacion_url: string | null;
  falta_grabacion: boolean;
}

export async function obtenerLlamadasReporteIA(params: {
  desde: string;
  hasta: string;
  campanaId?: string;
  tipo?: string;
  tz?: string;
  pagina?: number;
  limite?: number;
}): Promise<{ llamadas: LlamadaReporte[]; total: number; pagina: number; limite: number }> {
  const url = new URL("/api/reportes/ia/llamadas", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  url.searchParams.set("desde", params.desde);
  url.searchParams.set("hasta", params.hasta);
  if (params.campanaId) url.searchParams.set("campanaId", params.campanaId);
  if (params.tipo) url.searchParams.set("tipo", params.tipo);
  if (params.tz) url.searchParams.set("tz", params.tz);
  if (params.pagina) url.searchParams.set("pagina", String(params.pagina));
  if (params.limite) url.searchParams.set("limite", String(params.limite));
  const res = await fetch(url, { cache: "no-store" });
  return leerJson(res, "Error obteniendo las llamadas del reporte");
}

export async function obtenerReporteIA(params: {
  desde: string;
  hasta: string;
  campanaId?: string;
  tipo?: string;
  tz?: string;
}): Promise<ReporteIA> {
  const url = new URL("/api/reportes/ia", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  url.searchParams.set("desde", params.desde);
  url.searchParams.set("hasta", params.hasta);
  if (params.campanaId) url.searchParams.set("campanaId", params.campanaId);
  if (params.tipo) url.searchParams.set("tipo", params.tipo);
  if (params.tz) url.searchParams.set("tz", params.tz);
  const res = await fetch(url, { cache: "no-store" });
  return leerJson<ReporteIA>(res, "Error obteniendo el reporte");
}

// ── Cola de salida de llamadas de IA (envío masivo)

export interface EstadoColaIA {
  limite: number;
  en_aire: number;
  pendientes: number;
  pendientes_fuera_de_horario: number;
  proxima: string | null;
  enviadas_hoy: number;
  fallidas_hoy: number;
  horario: { desde: string | null; hasta: string | null; dias: number[] | null; zona: string };
  en_horario: boolean;
  diario?: { maximo: number | null; usadas: number };
}

export async function guardarLimiteDiarioIA(maximo: number | null): Promise<void> {
  const res = await fetch(new URL("/api/llamadas-ia/limite-diario", BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, maximo }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error guardando el límite: HTTP ${res.status}`);
  }
}

export async function obtenerColaIA(): Promise<EstadoColaIA> {
  const url = new URL("/api/llamadas-ia/cola", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error leyendo la cola: HTTP ${res.status}`);
  return res.json();
}

export async function guardarHorarioColaIA(data: {
  desde: string | null;
  hasta: string | null;
  dias: number[] | null;
  zona: string | null;
}): Promise<void> {
  const res = await fetch(new URL("/api/llamadas-ia/horario", BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, ...data }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error guardando el horario: HTTP ${res.status}`);
  }
}

export async function vaciarColaIA(): Promise<number> {
  const res = await fetch(new URL("/api/llamadas-ia/cola/vaciar", BACKEND_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID }),
  });
  if (!res.ok) throw new Error(`Error vaciando la cola: HTTP ${res.status}`);
  return (await res.json()).canceladas;
}

// ── Seguimiento de clientes por vendedor

export interface ClienteSeguimiento {
  id: string;
  numero: string;
  nombre: string | null;
  apellido: string | null;
  etiquetas: string[];
  propietario_usuario_id: string | null;
  propietario_nombre: string | null;
  seguimiento_fecha: string | null;
  seguimiento_nota: string | null;
  seguimiento_estado: "pendiente" | "hecho" | null;
  seguimiento_origen: "ia" | "vendedor" | null;
  propietario_externo: string | null;
  ultima_llamada_en: string;
  ultima_direccion: string;
  ultima_estado: string;
  total_llamadas: string | number;
  resumen_en: string | null;
  resumen_motivo: string | null;
  resumen_solicitud: string | null;
  resumen_resultado: string | null;
  accion_pendiente: string | null;
  satisfaccion: string | null;
  llamada_id: string | null;
}

export async function listarSeguimiento(params: {
  filtro?: string;
  q?: string;
  visiblePara?: string;
  propietarioId?: string;
}): Promise<ClienteSeguimiento[]> {
  const url = new URL("/api/seguimiento", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando el seguimiento: HTTP ${res.status}`);
  return (await res.json()).clientes;
}

export async function guardarSeguimiento(
  contactoId: string,
  datos: { estado: "pendiente" | "hecho" | null; fecha?: string | null; nota?: string | null },
  visiblePara?: string
): Promise<void> {
  const res = await fetch(new URL(`/api/contactos/${contactoId}/seguimiento`, BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, visiblePara, ...datos }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error guardando el seguimiento: HTTP ${res.status}`);
  }
}

export interface LlamadaConversacion {
  id: string;
  iniciada_en: string;
  direccion: "entrante" | "saliente";
  estado: string;
  duracion_segundos: number | null;
  transferida: boolean;
  resultado_automatico: string | null;
  texto_completo: unknown;
  resumen_motivo: string | null;
  resumen_solicitud: string | null;
  resumen_resultado: string | null;
  accion_pendiente: string | null;
  satisfaccion: string | null;
}

export interface ConversacionCliente {
  contacto: {
    id: string;
    numero: string;
    nombre: string | null;
    apellido: string | null;
    etiquetas: string[];
    propietario_usuario_id: string | null;
    propietario_nombre: string | null;
    propietario_externo: string | null;
    seguimiento_fecha: string | null;
    seguimiento_nota: string | null;
    seguimiento_estado: "pendiente" | "hecho" | null;
    seguimiento_origen: "ia" | "vendedor" | null;
  };
  llamadas: LlamadaConversacion[];
}

export async function obtenerConversacion(contactoId: string, visiblePara?: string): Promise<ConversacionCliente> {
  const url = new URL(`/api/seguimiento/${contactoId}/conversacion`, BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  if (visiblePara) url.searchParams.set("visiblePara", visiblePara);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo la conversación: HTTP ${res.status}`);
  return res.json();
}

export type TipoVariableEntrada = "texto" | "numero" | "fecha";

export interface VariableEntrada {
  nombre: string;
  etiqueta: string;
  tipo: TipoVariableEntrada;
  obligatoria: boolean;
  ejemplo: string;
  descripcion: string;
}

export async function obtenerVariablesEntrada(): Promise<VariableEntrada[]> {
  const url = new URL("/api/empresa/variables-entrada", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error obteniendo las variables: HTTP ${res.status}`);
  return ((await res.json()) as { variables: VariableEntrada[] }).variables;
}

export async function guardarVariablesEntrada(variables: VariableEntrada[]): Promise<void> {
  const res = await fetch(new URL("/api/empresa/variables-entrada", BACKEND_URL), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, variables }),
  });
  if (!res.ok) throw new Error(`Error guardando las variables: HTTP ${res.status}`);
}

export interface PromptLlamada {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  contenido: string;
  usar_prompt_generico: boolean;
  activo: boolean;
  creado_en: string;
  actualizado_en: string;
  usos_30d: number;
}

export async function listarPromptsLlamada(): Promise<PromptLlamada[]> {
  const url = new URL("/api/prompts-llamada", BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Error listando prompts: HTTP ${res.status}`);
  return ((await res.json()) as { prompts: PromptLlamada[] }).prompts;
}

export async function guardarPromptLlamada(data: {
  id?: string;
  codigo?: string;
  nombre: string;
  descripcion: string;
  contenido: string;
  usar_prompt_generico: boolean;
  activo: boolean;
}): Promise<void> {
  const { id, ...resto } = data;
  const res = await fetch(new URL(id ? `/api/prompts-llamada/${id}` : "/api/prompts-llamada", BACKEND_URL), {
    method: id ? "PUT" : "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ empresaId: EMPRESA_ID, ...resto }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Error guardando el prompt: HTTP ${res.status}`);
  }
}

export async function eliminarPromptLlamada(id: string): Promise<void> {
  const url = new URL(`/api/prompts-llamada/${id}`, BACKEND_URL);
  url.searchParams.set("empresaId", EMPRESA_ID);
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) throw new Error(`Error eliminando el prompt: HTTP ${res.status}`);
}
