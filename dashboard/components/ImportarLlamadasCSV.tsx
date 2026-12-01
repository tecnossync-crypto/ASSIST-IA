"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";

/** Carga un CSV tal cual (con su encabezado) en el cuadro de texto de la campaña. */
export function ImportarLlamadasCSV({ onImportar }: { onImportar: (texto: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [mensaje, setMensaje] = useState("");

  async function manejarArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    try {
      onImportar((await archivo.text()).replace(/^﻿/, ""));
      setMensaje(`Se cargó ${archivo.name}.`);
    } catch {
      setMensaje("No se pudo leer el archivo. Verifica que sea un CSV válido.");
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex w-fit items-center gap-1.5 rounded-md border border-edge px-3 py-1.5 text-sm text-ink-2 hover:border-indigo-400 hover:text-indigo-700"
      >
        <Upload size={14} />
        Cargar un CSV
      </button>
      <input ref={inputRef} type="file" accept=".csv,text/csv" onChange={manejarArchivo} className="hidden" />
      {mensaje && <p className="text-xs text-muted">{mensaje}</p>}
    </div>
  );
}
