"use client";

import { useState } from "react";
import { crearFlujoAction } from "@/app/(app)/configuracion/flujos/actions";
import { FormConFeedback } from "./FormConFeedback";
import type { VariableEntrada } from "@/lib/api";

const campo =
  "rounded-md border border-edge px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500";

const DISPARADORES = [
  { valor: "llamada_completada", label: "La llamada termina completada (sin transferir)" },
  { valor: "llamada_transferida", label: "La llamada termina transferida a un humano" },
  { valor: "llamada_no_contesta", label: "El cliente no contesta / falla / ocupado" },
  { valor: "cliente_no_interesado", label: "El cliente dice que NO le interesa" },
  { valor: "cliente_interesado", label: "El cliente muestra interés" },
];

type Accion = "enviar_webhook" | "crear_solicitud" | "detener_seguimientos" | "pausar_numero";

export function FlujoTrabajoForm({ variables }: { variables: VariableEntrada[] }) {
  const [accion, setAccion] = useState<Accion>("enviar_webhook");

  return (
    <FormConFeedback action={crearFlujoAction} submitLabel="Crear regla" mensajeExito="Regla creada." className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="nombre" className="text-sm font-medium text-ink-2">
          Nombre de la regla
        </label>
        <input id="nombre" name="nombre" required placeholder="Ej: Avisar a Zoho cuando la renovación termina" className={campo} />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="disparador" className="text-sm font-medium text-ink-2">
          Cuando…
        </label>
        <select id="disparador" name="disparador" required className={campo}>
          {DISPARADORES.map((d) => (
            <option key={d.valor} value={d.valor}>
              {d.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2 rounded-md border border-dashed border-edge p-3">
        <p className="text-sm text-ink-2">Solo si… (opcional)</p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            name="variable_filtro"
            list="variables-filtro"
            placeholder="variable (ej: aseguradora)"
            className={`${campo} w-48 font-mono`}
          />
          <datalist id="variables-filtro">
            {variables.map((v) => (
              <option key={v.nombre} value={v.nombre}>
                {v.etiqueta}
              </option>
            ))}
          </datalist>
          <span className="text-sm text-muted">sea igual a</span>
          <input name="valor_filtro" placeholder="valor (ej: Mapfre)" className={`${campo} w-48`} />
        </div>
        <p className="text-xs text-muted">
          Compara con lo que tu sistema mandó en <span className="font-mono">variables</span> al pedir la llamada. Así
          una regla solo aplica a un tipo de cliente o de renovación. Vacío = aplica siempre.
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="accion" className="text-sm font-medium text-ink-2">
          Entonces…
        </label>
        <select id="accion" name="accion" value={accion} onChange={(e) => setAccion(e.target.value as Accion)} className={campo}>
          <option value="enviar_webhook">Enviar el resultado a mi sistema (CRM)</option>
          <option value="crear_solicitud">Crear una solicitud de seguimiento</option>
          <option value="detener_seguimientos">Dejar de insistir: cancelar sus llamadas y seguimientos pendientes</option>
          <option value="pausar_numero">No volver a llamarle (por un tiempo o siempre)</option>
        </select>
      </div>

      {accion === "enviar_webhook" && (
        <div className="flex flex-col gap-3 rounded-md border border-dashed border-edge p-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="url_webhook" className="text-sm text-ink-2">
              Dirección de tu sistema (https)
            </label>
            <input id="url_webhook" name="url_webhook" required type="url" placeholder="https://tu-sistema.com/llamadas/resultado" className={campo} />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="clave_webhook" className="text-sm text-ink-2">
              Clave para tu sistema (opcional)
            </label>
            <input id="clave_webhook" name="clave_webhook" autoComplete="off" placeholder="Se manda en el encabezado x-api-key" className={campo} />
          </div>
          <label className="flex items-center gap-2 text-sm text-ink-2">
            <input type="checkbox" name="incluir_transcripcion" />
            Incluir la transcripción completa
          </label>
          <p className="text-xs text-muted">
            Se envía por POST (JSON): resultado de la llamada, duración, tu <span className="font-mono">referencia</span> y{" "}
            <span className="font-mono">variables</span>, el resumen, los datos que el bot capturó y un enlace a la
            grabación (válido 7 días). Se manda unos 2 minutos después de colgar, para que la grabación y el resumen estén
            listos; si tu sistema no responde se reintenta 3 veces.
          </p>
        </div>
      )}

      {accion === "pausar_numero" && (
        <div className="flex flex-col gap-2 rounded-md border border-dashed border-edge p-3">
          <label htmlFor="dias_pausa" className="text-sm text-ink-2">
            ¿Cuántos días no se le llama?
          </label>
          <input id="dias_pausa" name="dias_pausa" type="number" min={0} max={3650} defaultValue={90} className={`${campo} w-28`} />
          <p className="text-xs text-muted">
            0 = sin fecha de fin. Durante la pausa se rechazan las solicitudes de llamada a ese número (tu CRM recibe
            ok con <span className="font-mono">omitida: true</span>), no se hacen reintentos y no entra a campañas. Además se
            cancelan sus llamadas pendientes. Puedes quitar la pausa antes desde esta pantalla.
          </p>
        </div>
      )}

      {accion === "detener_seguimientos" && (
        <p className="rounded-md border border-dashed border-edge p-3 text-xs text-muted">
          Cancela las llamadas pendientes de ese número (reintentos, seguimientos escalonados, cola) y el seguimiento que
          propuso la IA. No bloquea llamadas nuevas: si tu CRM lo vuelve a pedir, se le llama.
        </p>
      )}

      {accion === "crear_solicitud" && (
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="tipo" className="text-sm text-ink-2">
              Tipo de solicitud
            </label>
            <input id="tipo" name="tipo" placeholder="seguimiento" className={campo} />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="descripcion" className="text-sm text-ink-2">
              Descripción
            </label>
            <input id="descripcion" name="descripcion" placeholder="Opcional" className={campo} />
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 rounded-md border border-dashed border-edge p-3">
        <label htmlFor="retraso_cantidad" className="text-sm text-ink-2">
          ¿Esperar un tiempo antes de ejecutarla?
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input id="retraso_cantidad" name="retraso_cantidad" type="number" min={0} max={43200} defaultValue={0} className={`${campo} w-24`} />
          <select name="retraso_unidad" defaultValue="minutos" className={campo}>
            <option value="minutos">minutos</option>
            <option value="horas">horas</option>
            <option value="dias">días</option>
          </select>
        </div>
        <p className="text-xs text-muted">Máximo 30 días. Si la regla se apaga mientras espera, ya no se ejecuta.</p>
      </div>
    </FormConFeedback>
  );
}
