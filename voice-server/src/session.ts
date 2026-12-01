import type OpenAI from "openai";
import { construirSystemPrompt, correrTurno, generarResumen, generarSaludoInicial } from "./llm.js";
import {
  getEmpresaConfig,
  getEmpresaConfigDeCampana,
  getEmpresaConfigDeWebhook,
  guardarTranscripcion,
} from "./backend-client.js";
import type { EmpresaConfig, TurnoConversacion } from "./types.js";

/**
 * Estado de una llamada mientras dura la conexión WebSocket con
 * ConversationRelay. Vive en memoria — una instancia por llamada, se
 * descarta al colgar. Nada de esto es constancia todavía; la constancia
 * real es la grabación + lo que se guarda en Postgres al final.
 */
export class ConversationSession {
  private historial: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];
  private turnos: TurnoConversacion[] = [];
  private systemPrompt = "";
  private empresa: EmpresaConfig | null = null;
  private saludo = "";

  // ConversationRelay puede mandar varios "prompt" con last=true casi
  // seguidos para lo que en realidad es una sola frase del cliente (corta
  // la transcripción cuando detecta una pausa, aunque el cliente no haya
  // terminado de hablar). Sin esto, cada uno disparaba su propia llamada
  // al LLM + síntesis de voz de forma independiente, y las respuestas
  // (casi idénticas) se reproducían una tras otra — el cliente escuchaba
  // el mismo mensaje repetido. Cada prompt entrante pide un turno nuevo;
  // solo la respuesta del turno MÁS RECIENTE se llega a decir.
  private turnoVigente = 0;

  constructor(
    public readonly callSid: string,
    public readonly empresaId: string,
    public readonly campanaContactoId?: string,
    public readonly webhookLlamadaId?: string,
    public readonly numeroCliente?: string
  ) {}

  async inicializar() {
    // Campaña y webhook ya resuelven el número del cliente por su cuenta
    // (viene de su propia fila); solo la llamada "normal" necesita que se
    // lo pasemos, para poder mapear {{variables}} con el contacto si ya lo
    // conocemos.
    this.empresa = this.campanaContactoId
      ? await getEmpresaConfigDeCampana(this.campanaContactoId)
      : this.webhookLlamadaId
        ? await getEmpresaConfigDeWebhook(this.webhookLlamadaId)
        : await getEmpresaConfig(this.empresaId, this.numeroCliente);
    this.systemPrompt = construirSystemPrompt(this.empresa);

    // El saludo lo genera el mismo modelo con el mismo system prompt, para
    // que nunca quede desincronizado del guion/prompt real de la empresa.
    // Se guarda también en el historial: si no, el modelo no "recuerda"
    // haberlo dicho y el siguiente turno pierde contexto.
    this.saludo = await generarSaludoInicial(this.systemPrompt, this.esSaliente(), this.empresa?.nombre);
    this.historial.push({ role: "assistant", content: this.saludo });
  }

  /** Segundos antes de que el gestor de llamadas corte la llamada por límite de duración. */
  duracionMaximaSegundos(): number {
    return this.empresa?.duracion_maxima_llamada_segundos ?? 600;
  }

  /** Pausa artificial antes de que el bot responda, para que no se sienta instantáneo. */
  tiempoRespuestaSegundos(): number {
    return this.empresa?.tiempo_respuesta_segundos ?? 0;
  }

  /** Las llamadas de campaña y las pedidas por webhook/API las origina la plataforma: el cliente contesta NUESTRA llamada. */
  esSaliente(): boolean {
    return Boolean(this.campanaContactoId || this.webhookLlamadaId);
  }

  saludoInicial(): string {
    return (
      this.saludo ||
      (this.esSaliente()
        ? `Hola, le llamamos de ${this.empresa?.nombre ?? "nuestra empresa"}. ¿Tiene un momento?`
        : `Gracias por llamar a ${this.empresa?.nombre ?? "nuestra empresa"}, ¿en qué le puedo ayudar?`)
    );
  }

  /** Si true, hay que sintetizar el audio nosotros mismos (ver server.ts,
   *  hablar()) en vez de dejar que ConversationRelay lo haga — el
   *  ttsProvider="ElevenLabs" nativo de Twilio no soporta voces clonadas
   *  privadas, solo su propio catálogo (ver lib/elevenlabs.ts). */
  usaVozClonada(): boolean {
    return this.empresa?.tts_provider === "elevenlabs" && !!this.empresa?.voz_agente;
  }

  /** Lo último que dijo el bot (para detectar si lo que "contesta el cliente" es el eco de su propia voz). */
  ultimosTextosAgente(n: number): string[] {
    return this.turnos
      .filter((t) => t.hablante === "agente")
      .slice(-n)
      .map((t) => t.texto);
  }

  /** Lo último que se le dijo al cliente — para retomarlo si lo interrumpió un ruido. */
  ultimoTextoAgente = "";

  registrarTurnoAgente(texto: string) {
    this.turnos.push({ hablante: "agente", texto, timestamp: new Date().toISOString() });
  }

  /** Solo anota lo que dijo el cliente en la transcripción, sin pasarlo al modelo
   *  (ej. el "¿aló?" con el que contesta, que se responde con el saludo fijo). */
  registrarTurnoCliente(texto: string) {
    this.turnos.push({ hablante: "cliente", texto, timestamp: new Date().toISOString() });
  }

  /** Reserva un turno nuevo — llamar justo al recibir cada "prompt" final. */
  nuevoTurno(): number {
    this.turnoVigente += 1;
    return this.turnoVigente;
  }

  /** Falso si ya llegó un "prompt" más nuevo mientras este turno se procesaba. */
  esTurnoVigente(idTurno: number): boolean {
    return idTurno === this.turnoVigente;
  }

  /**
   * Procesa lo que dijo el cliente y devuelve el texto que el agente debe
   * responder (y si hay que transferir, el número destino).
   */
  async procesarMensajeCliente(voicePrompt: string) {
    this.turnos.push({ hablante: "cliente", texto: voicePrompt, timestamp: new Date().toISOString() });
    this.historial.push({ role: "user", content: voicePrompt });

    const resultado = await correrTurno({
      systemPrompt: this.systemPrompt,
      historial: this.historial,
      callSid: this.callSid,
    });

    if (resultado.textoRespuesta) {
      this.registrarTurnoAgente(resultado.textoRespuesta);
    }

    return resultado;
  }

  /**
   * Al terminar la llamada: genera el resumen (motivo/solicitud/resultado/
   * acción pendiente) con una llamada aparte al LLM y guarda todo junto con
   * la transcripción cruda en Postgres. Si el resumen falla, igual se
   * guarda la transcripción — la constancia no debe depender del resumen.
   */
  async finalizar() {
    if (this.turnos.length === 0) return;

    const resumen = await generarResumen(this.turnos, this.empresa?.nombre ?? "la empresa");

    await guardarTranscripcion(this.callSid, {
      textoCompleto: this.turnos,
      resumenMotivo: resumen?.motivo,
      resumenSolicitud: resumen?.solicitud,
      resumenResultado: resumen?.resultado,
      accionPendiente: resumen?.accionPendiente,
      seguimientoFecha: resumen?.seguimientoFecha || undefined,
      seguimientoZona: resumen?.seguimientoZona,
      satisfaccion: resumen?.satisfaccion ?? undefined,
      interes: resumen?.interes ?? undefined,
    }).catch((err) => {
      console.error(`[${this.callSid}] error guardando transcripción:`, err);
    });
  }
}
