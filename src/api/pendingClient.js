// Resumen de pendientes del usuario para la campana (contrato §8: GET /reports/pending-summary). Si el servidor aún no lo
// tiene (404) se calcula aquí con las operaciones ya disponibles. Las ofertas pendientes van aparte (useQuery en Layout).
import { reabRequest } from "./reabApiClient";
import { listOperations } from "./operationsClient";
import { nextSteps, missingFieldsFor, OP_EXITS } from "@/utils/operationFlow";

const unwrap = (res) => (res && typeof res === "object" && "data" in res ? res.data : res);
let mode = null;

/** { containers_port_overdue, containers_port_warning, my_operations_missing_fields } */
export async function getPendingSummary(user, { onlyMine = false } = {}) {
  if (mode !== "demo") {
    try { const r = unwrap(await reabRequest("GET", "/reports/pending-summary")); mode = "server"; return r ?? {}; }
    catch (e) { if (e?.status !== 404) throw e; mode = "demo"; }
  }
  const { rows } = await listOperations();
  const me = [user?.full_name, user?.email].filter(Boolean).map(v => String(v).toLowerCase());
  const ops = rows.filter(o => !OP_EXITS.includes(o.status) && (!onlyMine || me.includes(String(o.comercial ?? "").toLowerCase())));
  return {
    containers_port_overdue: ops.filter(o => String(o.port_alert ?? "").startsWith("overdue")).length,
    containers_port_warning: ops.filter(o => o.port_alert === "warning").length,
    my_operations_missing_fields: ops.filter(o => { const n = nextSteps(o)[0]; return n && missingFieldsFor(o, n.value).length > 0; }).length,
  };
}
