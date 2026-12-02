"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Muestra un texto técnico (p. ej. un identificador) con un botón para copiarlo. */
export function CopiarTexto({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 1500);
        } catch {
          /* sin permiso de portapapeles: no pasa nada */
        }
      }}
      title="Copiar"
      className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-surface-2 px-2 py-1 font-mono text-xs text-ink-2 hover:border-indigo-300 hover:text-indigo-700"
    >
      {texto}
      {copiado ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
    </button>
  );
}
