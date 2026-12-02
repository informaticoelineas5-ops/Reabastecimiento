// Datos del pedido que el servidor aún no tiene dónde guardar (p. ej. la configuración con la que el comercial armó las
// cantidades). Mientras el backend no añada campos propios, viajan al final de las «Observaciones» del pedido
// (`notes`) como un bloque `[[REAB:{…}]]` que la interfaz oculta. PROVISIONAL: ver PEDIDO_BACKEND_PEDIDO_ANALISIS.md.
const TAG = /\n?\[\[REAB:(\{[\s\S]*?\})\]\]\s*$/;

/** Separa las observaciones visibles del bloque de datos. Devuelve { text, meta } (meta = null si no hay). */
export function splitNotes(notes) {
  const s = typeof notes === "string" ? notes : "";
  const m = s.match(TAG);
  if (!m) return { text: s, meta: null };
  let meta = null;
  try { meta = JSON.parse(m[1]); } catch { /* bloque dañado: se ignora */ }
  return { text: s.slice(0, m.index).trimEnd(), meta };
}

/** Observaciones visibles + bloque de datos. */
export function joinNotes(text, meta) {
  const t = (text ?? "").trimEnd();
  return meta ? `${t}${t ? "\n" : ""}[[REAB:${JSON.stringify(meta)}]]` : t;
}
