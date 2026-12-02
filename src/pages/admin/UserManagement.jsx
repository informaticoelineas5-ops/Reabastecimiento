import React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import { Users, ShieldCheck, Info, Mail } from "lucide-react";

const ROLES = [
  { value: "admin",      label: "Admin",       desc: "Acceso total al sistema." },
  { value: "supervisor", label: "Supervisor",  desc: "Acceso amplio: compras, bodegones y catálogos." },
  { value: "comercial",  label: "Comercial",   desc: "Importa catálogos y arma pedidos de compra; solo ve y modifica los que él creó." },
  { value: "analista",   label: "Analista IC", desc: "Inteligencia Comercial: revisa y ajusta las cantidades de los pedidos; trabaja con Bodegones." },
  { value: "revisor",    label: "Revisor",     desc: "Aprueba los pedidos finales." },
  { value: "inventario", label: "Inventario",  desc: "Índices, ranking y catálogo; consulta de pedidos." },
  { value: "auditor",    label: "Auditor",     desc: "Ve todas las vistas y descarga PDF/Excel, pero no puede crear, editar ni eliminar nada." },
];

const ROLE_COLORS = {
  admin:      "bg-destructive/15 text-destructive border-destructive/25",
  supervisor: "bg-primary/15 text-primary border-primary/25",
  comercial:  "bg-info/15 text-info border-info/25",
  analista:   "bg-primary/15 text-primary border-primary/25",
  revisor:    "bg-warning/15 text-warning border-warning/25",
  inventario: "bg-success/15 text-success border-success/25",
  auditor:    "bg-muted/60 text-foreground border-border",
};

const roleLabel = (value) => ROLES.find(r => r.value === value)?.label ?? value;

export default function UserManagement() {
  const { user, isAdmin, isAuditor } = useProcurementUser();

  if (!isAdmin && !isAuditor) {
    return (
      <div className="p-6 text-center text-muted-foreground">
        <ShieldCheck size={32} className="mx-auto mb-2 opacity-30" />
        <p className="text-sm">Esta sección es solo para administradores.</p>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-4xl mx-auto">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2">
          <Users size={20} className="text-primary" />
          Usuarios
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Consulta de usuarios y roles de Reabastecimiento.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-info/25 bg-info/10 p-3 text-xs text-info ">
        <Info size={14} className="shrink-0 mt-0.5" />
        <span>
          Los usuarios, sus roles y sus permisos se crean y se modifican en <strong>Identity</strong>, no desde esta aplicación.
          Un cambio de rol hecho allí llega a las sesiones abiertas en menos de 30 segundos.
          Una persona sin ningún rol asignado para Reabastecimiento <strong>no puede entrar</strong>.
        </span>
      </div>

      {/* Sesión actual */}
      <Card className="p-4">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-3">Tu sesión</p>
        <div className="flex items-center gap-4 flex-wrap">
          <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold">
            {(user?.full_name || user?.email || "?").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{user?.full_name || "Sin nombre"}</p>
            <p className="text-xs text-muted-foreground flex items-center gap-1.5 truncate">
              <Mail size={11} /> {user?.email ?? "—"}
            </p>
          </div>
          {user?.role && (
            <Badge variant="outline" className={`ml-auto text-xs ${ROLE_COLORS[user.role] ?? ""}`}>
              {roleLabel(user.role)}
            </Badge>
          )}
        </div>
      </Card>

      {/* Roles del sistema */}
      <Card className="p-0 overflow-hidden">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground px-4 pt-4 pb-2">Roles del sistema</p>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-border bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-2 font-medium w-40 select-text">Rol</th>
              <th className="px-4 py-2 font-medium select-text">Qué puede hacer</th>
            </tr>
          </thead>
          <tbody>
            {ROLES.map(r => (
              <tr key={r.value} className="border-b border-border/50 last:border-0">
                <td className="px-4 py-2.5">
                  <Badge variant="outline" className={`text-xs ${ROLE_COLORS[r.value] ?? ""}`}>{r.label}</Badge>
                </td>
                <td className="px-4 py-2.5 text-muted-foreground text-xs">{r.desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
