"use client";

import { useEffect, useState } from "react";

type Modo = "manual" | "ahora" | "espera" | "fecha";

const campo =
  "rounded-lg border border-edge bg-surface px-3 py-2 text-sm text-ink focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20";

/**
 * "¿Cuándo empieza el lote?": a mano, de inmediato, después de un tiempo (minutos / horas / días) o en una fecha y
 * hora exactas. La fecha exacta se convierte AQUÍ (en el navegador de quien configura) a ISO con zona, para que la hora
 * que elige sea la suya y no la del servidor.
 */
export function CampanaCuandoEmpieza() {
  const [modo, setModo] = useState<Modo>("manual");
  const [fechaLocal, setFechaLocal] = useState("");
  const [zona, setZona] = useState("");
  useEffect(() => setZona(Intl.DateTimeFormat().resolvedOptions().timeZone ?? ""), []);

  const fechaIso = fechaLocal && !Number.isNaN(new Date(fechaLocal).getTime()) ? new Date(fechaLocal).toISOString() : "";

  const opciones: [Modo, string][] = [
    ["manual", "Yo la inicio a mano"],
    ["ahora", "De inmediato"],
    ["espera", "Dentro de un tiempo"],
    ["fecha", "En una fecha y hora exactas"],
  ];

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed border-edge p-3">
      <p className="text-sm font-medium text-ink-2">¿Cuándo empieza a llamar?</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-ink-2">
        {opciones.map(([valor, texto]) => (
          <label key={valor} className="flex items-center gap-1.5">
            <input type="radio" name="inicio_modo" value={valor} checked={modo === valor} onChange={() => setModo(valor)} />
            {texto}
          </label>
        ))}
      </div>

      {modo === "espera" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">Empezar dentro de</span>
          <input name="inicio_cantidad" type="number" min={1} max={129600} defaultValue={1} required className={`${campo} w-24`} />
          <select name="inicio_unidad" defaultValue="dias" className={campo}>
            <option value="minutos">minutos</option>
            <option value="horas">horas</option>
            <option value="dias">días</option>
          </select>
          <span className="text-xs text-muted">(máximo 90 días)</span>
        </div>
      )}

      {modo === "fecha" && (
        <div className="flex flex-wrap items-center gap-2">
          <input type="datetime-local" value={fechaLocal} onChange={(e) => setFechaLocal(e.target.value)} required className={campo} />
          <input type="hidden" name="inicio_fecha_iso" value={fechaIso} />
          <span className="text-xs text-muted">{zona ? `(hora de ${zona})` : ""}</span>
        </div>
      )}

      <p className="text-xs text-muted">
        {modo === "manual" && "Queda en borrador hasta que pulses Iniciar."}
        {modo === "ahora" && "Empieza al crearla, respetando el horario permitido y el tope de llamadas simultáneas."}
        {(modo === "espera" || modo === "fecha") &&
          "Queda programada y arranca sola a esa hora (también respeta el horario permitido). Mientras tanto la puedes pausar o iniciar antes."}
      </p>
    </div>
  );
}
