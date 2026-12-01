import { Workflow, Tag, ClipboardList, PhoneCall, Send } from "lucide-react";
import { listarFlujosTrabajo, listarNumerosPausados, obtenerVariablesEntrada } from "@/lib/api";
import { ConfiguracionHeader } from "@/components/ConfiguracionHeader";
import { FlujoTrabajoForm } from "@/components/FlujoTrabajoForm";
import { BotonAccion } from "@/components/BotonAccion";
import { formatFechaHora } from "@/lib/format";
import { activarFlujoAction, desactivarFlujoAction, eliminarFlujoAction, quitarPausaAction } from "./actions";

const ETIQUETAS_DISPARADOR: Record<string, string> = {
  llamada_completada: "Llamada completada",
  llamada_transferida: "Llamada transferida",
  llamada_no_contesta: "No contesta / falla",
  cliente_no_interesado: "El cliente dice que no le interesa",
  cliente_interesado: "El cliente muestra interés",
  etiqueta_agregada: "Se agrega una etiqueta",
};

function describirDisparador(f: { disparador: string; disparador_datos: { etiqueta?: string; variable?: string; valor?: string } }): string {
  const filtro = f.disparador_datos?.variable ? ` y ${f.disparador_datos.variable} = ${f.disparador_datos.valor ?? ""}` : "";
  if (f.disparador === "etiqueta_agregada") {
    return `se agrega la etiqueta "${f.disparador_datos?.etiqueta ?? "?"}"`;
  }
  return (ETIQUETAS_DISPARADOR[f.disparador] ?? f.disparador) + filtro;
}

function describirEspera(minutos: number): string {
  if (minutos % 1440 === 0) return `${minutos / 1440} día(s)`;
  if (minutos % 60 === 0) return `${minutos / 60} hora(s)`;
  return `${minutos} minuto(s)`;
}

function describirAccion(f: {
  accion: string;
  accion_datos: { etiqueta?: string; tipo?: string; url?: string; dias?: number | string; modo?: string; fecha?: string; retraso_minutos?: number | string };
}): string {
  const espera = Number(f.accion_datos.retraso_minutos ?? 0);
  const cuando = espera > 0 ? `esperar ${describirEspera(espera)} y luego ` : "";
  if (f.accion === "detener_seguimientos") return `${cuando}cancelar sus llamadas y seguimientos pendientes`;
  if (f.accion === "pausar_numero") {
    const dias = Number(f.accion_datos.dias ?? 0);
    return `${cuando}no volver a llamarle ${dias > 0 ? `por ${dias} día(s)` : "(sin fecha de fin)"}`;
  }
  if (f.accion === "enviar_webhook") {
    let host = f.accion_datos.url ?? "?";
    try {
      host = new URL(host).host;
    } catch {}
    return `${cuando}enviar el resultado a ${host}`;
  }
  if (f.accion === "agregar_etiqueta") return `${cuando}agregar etiqueta "${f.accion_datos.etiqueta}"`;
  if (f.accion === "llamar_contacto") {
    return f.accion_datos.modo === "programada"
      ? `llamar con IA el ${formatFechaHora(f.accion_datos.fecha ?? "")}`
      : `${cuando}llamar con IA${espera > 0 ? "" : " de inmediato"}`;
  }
  return `${cuando}crear solicitud (${f.accion_datos.tipo ?? "seguimiento"})`;
}

export default async function FlujosTrabajoPage() {
  const [flujos, variables, pausados] = await Promise.all([
    listarFlujosTrabajo(),
    obtenerVariablesEntrada().catch(() => []),
    listarNumerosPausados().catch(() => []),
  ]);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <ConfiguracionHeader
        Icon={Workflow}
        titulo="Flujos de trabajo"
        descripcion="Reglas automáticas: cuando una llamada termina, la plataforma le manda el resultado a tu sistema o crea un seguimiento. Cada regla puede aplicar solo a ciertos clientes."
      />

      <section className="rounded-lg border border-edge bg-surface p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-ink">
          <Workflow size={16} className="text-indigo-600" />
          Nueva regla
        </div>
        <FlujoTrabajoForm variables={variables} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink-2">Reglas activas</h2>
        {flujos.length === 0 && (
          <p className="rounded-lg border border-dashed border-edge p-4 text-sm text-muted">
            No hay flujos de trabajo todavía.
          </p>
        )}
        {flujos.map((f) => (
          <div
            key={f.id}
            className="flex items-center justify-between gap-3 rounded-lg border border-edge bg-surface p-4"
          >
            <div className="flex items-start gap-3">
              {f.accion === "enviar_webhook" ? (
                <Send size={16} className="mt-0.5 text-indigo-500" />
              ) : f.accion === "agregar_etiqueta" ? (
                <Tag size={16} className="mt-0.5 text-indigo-500" />
              ) : f.accion === "llamar_contacto" ? (
                <PhoneCall size={16} className="mt-0.5 text-indigo-500" />
              ) : (
                <ClipboardList size={16} className="mt-0.5 text-indigo-500" />
              )}
              <div>
                <p className="text-sm font-medium text-ink">{f.nombre}</p>
                <p className="text-xs text-muted">
                  Cuando: {describirDisparador(f)} · Entonces: {describirAccion(f)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {f.activo ? (
                <BotonAccion
                  accion={desactivarFlujoAction.bind(null, f.id)}
                  mensajeExito="Desactivada."
                  className="text-xs text-amber-700 hover:underline"
                >
                  Desactivar
                </BotonAccion>
              ) : (
                <BotonAccion
                  accion={activarFlujoAction.bind(null, f.id)}
                  mensajeExito="Activada."
                  className="text-xs text-indigo-700 hover:underline"
                >
                  Activar
                </BotonAccion>
              )}
              <BotonAccion
                accion={eliminarFlujoAction.bind(null, f.id)}
                mensajeExito="Eliminada."
                mensajeConfirmar={`¿Eliminar la regla "${f.nombre}"?`}
              >
                Eliminar
              </BotonAccion>
            </div>
          </div>
        ))}
      </section>

      {pausados.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-ink-2">Números en pausa ({pausados.length})</h2>
          {pausados.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 rounded-lg border border-edge bg-surface p-4">
              <div>
                <p className="font-mono text-sm text-ink">{p.numero}</p>
                <p className="text-xs text-muted">
                  {p.hasta ? `Hasta el ${formatFechaHora(p.hasta)}` : "Sin fecha de fin"}
                  {p.motivo ? ` · ${p.motivo}` : ""}
                </p>
              </div>
              <BotonAccion
                accion={quitarPausaAction.bind(null, p.id)}
                mensajeExito="Pausa quitada: ya se le puede llamar."
                mensajeConfirmar={`¿Quitar la pausa de ${p.numero}? Volverá a recibir llamadas.`}
              >
                Quitar pausa
              </BotonAccion>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
