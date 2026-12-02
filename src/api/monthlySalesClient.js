/**
 * Ventas mensuales de un producto, tomadas del informe de TKC (GET /products/{code}/monthly-sales).
 *
 * El servidor consulta TKC con las credenciales de TKC de quien pregunta, que van en la cabecera
 * `X-Tkc-Credentials` como base64(JSON {username, password}) (formato para un front que llama directo).
 * El servidor no las guarda ni las registra; aquí tampoco: la contraseña solo vive el tiempo de la llamada.
 *
 *   fetchProductMonthlySales(code, { from, to, warehouseId?, groupBy?, q?, credentials })
 *     → Promise<[{ id, warehouseId, warehouseName, supplier, code, name, sales: [{month, quantity}],
 *                  total, lastSaleDate, availableDays }]>
 *
 *  - `from` / `to`: YYYY-MM-DD, obligatorios, como máximo 14 meses de calendario.
 *  - `groupBy`: "general" (por defecto, el producto en conjunto), "warehouse" (una fila por almacén) o "supplier".
 *  - `warehouseId`: id numérico del almacén en TKC (p. ej. "797"); sin él se consultan todos.
 *  - Respuesta cacheada 7 días por persona en el servidor.
 *  - Errores: `err.reason` dice qué hacer (tkc_credentials_required | tkc_credentials_invalid |
 *    tkc_credentials_rejected | tkc_unreachable | tkc_timeout | tkc_bad_response | tkc_not_configured…).
 */
import { reabRequest } from "./reabApiClient";

/** base64(JSON {username, password}) con soporte de caracteres no ASCII. */
export function encodeTkcCredentials({ username, password }) {
  const bytes = new TextEncoder().encode(JSON.stringify({ username, password }));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

const REASON_TEXT = {
  tkc_credentials_required: "Faltan las credenciales de TKC.",
  tkc_credentials_invalid: "Las credenciales de TKC no se pudieron leer o caducaron.",
  tkc_credentials_rejected: "TKC no aceptó el usuario o la contraseña.",
  tkc_unreachable: "TKC no responde.",
  tkc_timeout: "TKC tardó demasiado en responder.",
  tkc_bad_response: "TKC contestó algo inesperado.",
  tkc_not_configured: "La integración con TKC no está configurada en el servidor.",
};

export async function fetchProductMonthlySales(code, { from, to, warehouseId, groupBy, q, credentials }) {
  if (!credentials?.username || !credentials?.password) throw new Error(REASON_TEXT.tkc_credentials_required);
  try {
    const res = await reabRequest("GET", `/products/${encodeURIComponent(code)}/monthly-sales`, {
      params: { from, to, warehouseId, groupBy, q },
      headers: { "X-Tkc-Credentials": encodeTkcCredentials(credentials) },
    });
    return res?.data ?? [];
  } catch (err) {
    const reason = err.body?.error?.reason;
    if (reason) { err.reason = reason; err.message = REASON_TEXT[reason] ?? err.body?.error?.message ?? err.message; }
    throw err;
  }
}
