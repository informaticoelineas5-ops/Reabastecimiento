import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { useRevealRoot, revealShell } from "@/lib/reveal";
import RevealTitle from "@/components/common/RevealTitle";
import WhatsNewModal from "@/components/WhatsNewModal";
import WelcomeSetupModal from "@/components/WelcomeSetupModal";
import SupportRequestDialog from "@/components/support/SupportRequestDialog";
import PageErrorBoundary from "@/components/common/PageErrorBoundary";
import { getUserPreferences } from "@/api/userPreferencesClient";
import { CURRENT_VERSION } from "@/data/changelog";
import { APP_VERSION, BUILD_DATE } from "@/lib/version";
import { Link, useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { userRoles, esSoloCardista, puedeVerBodegones } from "@/utils/bodegonRoles";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useContactAvisos, useOfertaAvisos } from "@/hooks/useReabAvisos";
import { listQuotes } from "@/api/quotesClient";
import { useOrderReviewAvisos } from "@/hooks/useOrderReview";
import { getPendingSummary } from "@/api/pendingClient";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarRail, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard,
  Package,
  ChevronRight,
  Moon,
  Sun,
  LogOut,
  BookOpen,
  RefreshCw,
  ShoppingBag,
  CheckCircle,
  ClipboardList,
  Building2,
  FileSpreadsheet,
  FileSignature,
  TrendingUp,
  Users,
  Bell,
  PhoneCall,
  Flame,
  ChevronDown,
  X,
  Settings2,
  ListChecks,
  PackageX,
  CalendarDays,
  Warehouse,
  ArrowRightLeft,
  ClipboardCheck,
  Store,
  Ship,
  LifeBuoy,
  MessageSquareWarning,
} from "lucide-react";

const navItems = [
  { name: "Panel de Control",     page: "Dashboard",                         icon: LayoutDashboard },
  { name: "Catálogo",             page: "Catalog",                           icon: Package },
  { name: "Índices de Ventas",    page: "SalesIndexImport",                  icon: TrendingUp,    roles: ["admin", "supervisor", "inventario", "comercial", "analista", "revisor"] },
  { name: "Ranking Ventas",       page: "SalesRanking",                      icon: TrendingUp,    roles: ["admin", "supervisor", "comercial", "inventario", "analista", "revisor"] },
  { name: "── Reabastecimiento ──", page: null, icon: null, isSeparator: true },
  { name: "Panel Compras",        page: "procurement/ProcurementDashboard",  icon: ShoppingBag,   roles: ["admin", "supervisor", "comercial", "analista", "revisor"] },
  { name: "Agenda",               page: "procurement/Agenda",                icon: CalendarDays,  roles: ["admin", "supervisor", "comercial", "analista", "revisor"] },
  { name: "Pedidos de Compra",    page: "procurement/PurchaseOrders",        icon: ClipboardList, roles: ["admin", "supervisor", "comercial", "analista", "revisor", "inventario"] },
  { name: "Reab. Directo",       page: "procurement/DirectReplenishment",   icon: PackageX,      roles: ["admin", "supervisor", "comercial", "analista", "revisor"] },
  { name: "Catálogos Proveedor",  page: "procurement/Offers",             icon: FileSpreadsheet, roles: ["admin", "supervisor", "comercial", "analista", "revisor"] },
  { name: "Proveedores",          page: "procurement/Suppliers",             icon: Building2,     roles: ["admin", "supervisor", "comercial", "analista", "revisor"] },
  { name: "Ofertas",              page: "procurement/Quotes",                icon: FileSignature, roles: ["admin", "supervisor", "comercial", "analista", "revisor"] },
  { name: "Operaciones",          page: "procurement/Operations",           icon: Ship,          roles: ["admin", "supervisor", "comercial", "analista", "revisor", "inventario"] },
  { name: "── Reab. Bodegones ──", page: null, icon: null, isSeparator: true, roles: ["admin", "supervisor", "analista", "revisor", "cardista"] },
  { name: "Propuesta Bodegones",  page: "bodegones/Propuesta",    icon: Warehouse,       roles: ["admin", "supervisor", "cardista"] },
  { name: "Distribución Externos",       page: "bodegones/Distribucion", icon: ArrowRightLeft,  roles: ["admin", "supervisor", "analista", "revisor"] },
  { name: "Proveedores Bodegón",  page: "bodegones/ProveedoresBodegon", icon: Building2, roles: ["admin", "supervisor", "analista"] },
  { name: "U/C Pendientes",       page: "bodegones/UCPendientes", icon: ClipboardCheck,  roles: ["admin", "supervisor", "analista", "inventario"] },
  { name: "── Reab. FF ──",       page: null, icon: null, isSeparator: true, roles: ["admin", "supervisor", "analista", "revisor"] },
  { name: "Propuesta FF",         page: "ff/Propuesta",           icon: Store,           roles: ["admin", "supervisor", "analista", "revisor"] },
  { name: "── Soporte ──",        page: null, icon: null, isSeparator: true },
  { name: "Solicitudes",          page: "support/SupportRequests",          icon: LifeBuoy },
  { name: "── Admin ──",          page: null, icon: null, isSeparator: true, roles: ["admin"] },
  { name: "Variables del sistema", page: "procurement/VariablesGlobales",     icon: Settings2,     roles: ["admin", "supervisor"] },
  { name: "Validación de Datos",  page: "procurement/DataValidation",        icon: ListChecks,    roles: ["admin", "supervisor"] },
  { name: "Usuarios",             page: "admin/UserManagement",              icon: Users,         roles: ["admin"] },
];

// Grupo de cada página (el que abre cada separador de navItems) y página de la barra lateral que se marca en las de detalle
const PAGE_GROUP = (() => {
  const m = {}; let g = "General";
  for (const it of navItems) { if (it.isSeparator) g = it.name.replace(/──\s?/g, "").trim(); else m[it.page] = g; }
  return m;
})();
const DETAIL_PARENT = {
  "procurement/SupplierOfferDetail": "procurement/Offers",
  "procurement/PurchaseOrderDetail": "procurement/PurchaseOrders",
  "procurement/OperationDetail": "procurement/Operations",
  "procurement/QuoteDetail": "procurement/Quotes",
};

const PAGE_NAMES = {
  Dashboard:                          "Panel de Control",
  Catalog:                            "Catálogo",
  SalesIndexImport:                   "Índices de Ventas",
  SalesRanking:                       "Ranking de Ventas",
  "procurement/ProcurementDashboard": "Panel Compras",
  "procurement/Agenda":               "Agenda de Reabastecimiento",
  "procurement/SupplierOfferDetail":  "Detalle del catálogo",
  "procurement/PurchaseOrders":       "Pedidos de Compra",
  "procurement/PurchaseOrderDetail":  "Detalle de Pedido",
  "procurement/Suppliers":            "Proveedores",
  "procurement/Offers":               "Catálogos de proveedores",
  "procurement/Operations":           "Operaciones",
  "procurement/Quotes":               "Ofertas",
  "procurement/QuoteDetail":          "Detalle de la oferta",
  "procurement/OperationDetail":      "Detalle de Operación",
  "procurement/SupplierPortfolio":    "Cartera de Proveedores",
  "support/SupportRequests":          "Solicitudes",
  "admin/UserManagement":             "Usuarios",
  "procurement/VariablesGlobales":    "Variables Globales de Precios",
  "procurement/DirectReplenishment":  "Reabastecimiento Directo",
  "bodegones/Propuesta":              "Propuesta Bodegones",
  "bodegones/Distribucion":           "Distribución Externos",
  "bodegones/ProveedoresBodegon":     "Proveedores Bodegón",
  "bodegones/UCPendientes":           "Productos sin U/C",
  "ff/Propuesta":                     "Propuesta FF",
  ImportConfig:                       "Importación",
  Connectors:                         "Conectores",
};

const ROLE_LABELS = {
  admin:      "Administrador",
  supervisor: "Supervisor",
  comercial:  "Comercial",
  analista:   "Analista IC",
  revisor:    "Revisor",
  inventario: "Inventario",
  auditor:    "Auditor",
};

// Agrupa la navegación visible por sus separadores; los grupos que se quedan sin enlaces no se muestran
function groupNav(items) {
  const groups = [];
  let cur = { label: null, items: [] };
  for (const it of items) {
    if (it.isSeparator) { if (cur.items.length) groups.push(cur); cur = { label: it.name.replace(/──\s?/g, "").trim(), items: [] }; }
    else cur.items.push(it);
  }
  if (cur.items.length) groups.push(cur);
  return groups;
}

/** Barra lateral (componente sidebar de shadcn): marca y sistema en la cabecera, enlaces agrupados debajo. */
function AppSidebar({ groups, activePage, sidebarRef }) {
  const { isMobile, setOpenMobile } = useSidebar();
  return (
    <Sidebar ref={sidebarRef} collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex h-12 items-center gap-2.5 px-1 group-data-[collapsible=icon]:px-0">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <RefreshCw className="size-4" />
          </div>
          <div className="min-w-0 leading-tight group-data-[collapsible=icon]:hidden">
            <p className="truncate font-heading text-lg font-extrabold tracking-wide"><span className="text-accent">E</span><span className="text-primary">líneas</span></p>
            <p className="truncate text-xs text-muted-foreground">Reabastecimiento</p>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Navegación principal">
          {groups.map((g, gi) => (
            <SidebarGroup key={g.label ?? gi}>
              {g.label && <SidebarGroupLabel className="text-[10px] font-semibold uppercase tracking-widest">{g.label}</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu>
                  {g.items.map(item => {
                    const active = activePage === item.page;
                    return (
                      <SidebarMenuItem key={item.page}>
                        <SidebarMenuButton asChild isActive={active} tooltip={item.name}
                          className="relative h-9 data-[active=true]:font-semibold data-[active=true]:text-primary">
                          <Link to={createPageUrl(item.page)} aria-current={active ? "page" : undefined} onClick={() => { if (isMobile) setOpenMobile(false); }}>
                            {/* Indicador de la página actual: barra roja de 4 px (acento de marca) */}
                            {active && <span aria-hidden className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-accent" />}
                            <item.icon />
                            <span>{item.name}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
      {/* Versión en producción (estándar del departamento: la versión actual se ve dentro del sistema) */}
      <SidebarFooter className="border-t border-sidebar-border px-3 py-2 group-data-[collapsible=icon]:px-0">
        <p className="truncate text-center text-[11px] tabular-nums text-muted-foreground group-data-[collapsible=icon]:text-[10px]"
          title={BUILD_DATE ? `Versión ${APP_VERSION} · compilada el ${new Date(BUILD_DATE).toLocaleString("es")}` : `Versión ${APP_VERSION}`}>
          v{APP_VERSION}
        </p>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}


export default function Layout({ children, currentPageName }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { logout: authLogout } = useAuth();
  const [sidebarOpen, setSidebarOpen]  = useState(() => { try { return localStorage.getItem("reab_sidebar_collapsed") !== "1"; } catch { return true; } });
  const [reportOpen,  setReportOpen]   = useState(false);   // «Errores y mejoras»: solicitud desde cualquier pantalla
  const [dark,        setDark]         = useState(() => document.documentElement.classList.contains("dark"));
  const changeSidebar = (open) => {
    setSidebarOpen(open);
    try { localStorage.setItem("reab_sidebar_collapsed", open ? "0" : "1"); } catch { /* sin almacenamiento */ }
  };
  const [user,        setUser]         = useState(() => {
    try { return JSON.parse(localStorage.getItem("reab_user") || "null"); } catch { return null; }
  });

  // WhatsNew modal
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  useEffect(() => {
    const key = `reab_changelog_seen_v${CURRENT_VERSION}`;
    if (!localStorage.getItem(key)) {
      const t = setTimeout(() => setShowWhatsNew(true), 800);
      return () => clearTimeout(t);
    }
  }, []);
  const handleCloseWhatsNew = () => {
    localStorage.setItem(`reab_changelog_seen_v${CURRENT_VERSION}`, "1");
    setShowWhatsNew(false);
  };

  // Notifications
  const [notifOpen,     setNotifOpen]     = useState(false);
  const [userMenuOpen,  setUserMenuOpen]  = useState(false);
  const notifRef    = useRef(null);
  const userMenuRef = useRef(null);

  useEffect(() => {
    base44.auth.me().then(u => {
      setUser(u);
      try { localStorage.setItem("reab_user", JSON.stringify(u)); } catch {}
    }).catch(() => {});
    // El tema (oscuro por defecto) ya lo aplica index.html antes del primer pintado
  }, []);

  const userRole = user?.role || "";
  const esAuditor = userRole === "auditor";

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = e => {
      if (notifRef.current    && !notifRef.current.contains(e.target))    setNotifOpen(false);
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) setUserMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const toggleTheme = (e) => {
    const next = !dark;
    const apply = () => {
      document.documentElement.classList.toggle("dark", next);
      try { localStorage.setItem("theme", next ? "dark" : "light"); } catch { /* sin almacenamiento */ }
      setDark(next);
    };
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduce) { apply(); return; }
    const r = e?.currentTarget?.getBoundingClientRect?.();
    const x = r ? r.left + r.width / 2 : window.innerWidth - 40;
    const y = r ? r.top + r.height / 2 : 40;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const t = document.startViewTransition(() => { flushSync(apply); });
    t.ready.then(() => document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 450, easing: "cubic-bezier(.65,0,.35,1)", pseudoElement: "::view-transition-new(root)" },
    )).catch(() => {});
  };

  const activePage = DETAIL_PARENT[currentPageName] ?? currentPageName;
  const crumbs = (() => {
    const page = currentPageName || "Dashboard";
    const parent = DETAIL_PARENT[page];
    const out = [];
    const group = PAGE_GROUP[parent ?? page];
    if (group) out.push({ label: group });
    if (parent) out.push({ label: PAGE_NAMES[parent] ?? parent, page: parent });
    out.push({ label: PAGE_NAMES[page] || page });
    return out;
  })();

  const myNavRoles = userRoles(user);
  // El cardista no ve nada de Reab. normal: solo lo que lista explícitamente su rol
  const soloCardista = esSoloCardista(user);
  const filteredNav = navItems.filter(item => soloCardista
    ? item.roles?.includes("cardista")
    : !item.roles || item.roles.some(r => myNavRoles.includes(r)) || userRole === "admin" || esAuditor);   // el auditor ve todas las vistas

  // Entrada de las vistas: tarjetas en cascada, filas, títulos; y la entrada única del shell al abrir la app
  const asideRef = useRef(null);
  const headerRef = useRef(null);
  const pageRef = useRef(null);
  useLayoutEffect(() => { revealShell(asideRef.current, headerRef.current); }, []);
  useRevealRoot(pageRef, currentPageName);
  const navGroups = groupNav(filteredNav);

  // Acceso directo por URL: el cardista solo entra a su propuesta, y la propuesta de bodegones solo la ven cardista/admin
  const bloqueada = !!user && (
    (soloCardista && currentPageName !== "bodegones/Propuesta") ||
    (currentPageName === "bodegones/Propuesta" && !puedeVerBodegones(user))
  );
  useEffect(() => {
    if (bloqueada) navigate(soloCardista ? "/bodegones/Propuesta" : "/", { replace: true });
  }, [bloqueada, soloCardista, navigate]);

  // Campana de compras (rediseño nov‑2026): la revisión es de la OFERTA, no del pedido.
  //  · Analista (IC): ofertas «Pendiente IC» · Revisor (M/E): ofertas «Pendiente M/E» · Comercial: sus ofertas rechazadas.
  const quoteNotifStatus = userRole === "analista" ? "pendiente_ic" : userRole === "revisor" ? "pendiente_me" : userRole === "comercial" ? "rechazado_ic,rechazado_me" : null;
  const { data: quoteNotifs = [] } = useQuery({
    queryKey: ["supplier-quotes", "notif", quoteNotifStatus, user?.email],
    queryFn: async () => (await listQuotes({ status_in: quoteNotifStatus })).rows,
    select: rows => (userRole === "comercial"
      ? rows.filter(q => [user?.email, user?.full_name].filter(Boolean).map(v => String(v).toLowerCase()).includes(String(q.created_by ?? q.comercial ?? "").toLowerCase())
          || String(q.comercial ?? "").toLowerCase() === String(user?.full_name ?? "").toLowerCase())
      : rows).slice(0, 20),
    enabled: !!quoteNotifStatus && !!user?.email,
    refetchInterval: 60_000,
    meta: { silent: true },
  });

  // Avisos de reabastecimiento: proveedores que toca contactar y catálogos con productos urgentes (los calcula el Panel de Control)
  const avisosActivos = userRole === "comercial" || userRole === "admin";
  const contactAvisos = useContactAvisos(avisosActivos);
  const ofertaAvisos = useOfertaAvisos(avisosActivos);
  const extraAvisos = [...contactAvisos, ...ofertaAvisos];

  // Primera entrada: si aún no tiene almacenes configurados se le da la bienvenida y se le pide configurarlos.
  // «Lo haré más tarde» lo oculta solo mientras la página siga abierta con ese usuario: al recargar o volver a entrar
  // (aunque sea en la misma pestaña) vuelve a salir, hasta que configure sus almacenes.
  const { data: prefsUsuario } = useQuery({
    queryKey: ["user-preferences"], queryFn: getUserPreferences, staleTime: 5 * 60 * 1000,
    enabled: !!user?.email && !soloCardista, meta: { silent: true },
  });
  const [welcomePospuesto, setWelcomePospuesto] = useState(false);
  useEffect(() => { setWelcomePospuesto(false); }, [user?.email]);   // otro usuario (o nueva entrada) → se vuelve a preguntar
  const sinConfigurar = !!prefsUsuario && !prefsUsuario.almacenes?.length && !prefsUsuario.almacen;
  const mostrarBienvenida = sinConfigurar && !welcomePospuesto && !bloqueada;
  const cerrarBienvenida = (guardado) => {
    if (guardado) return;   // al guardar, las preferencias se recargan y el modal deja de cumplir la condición
    setWelcomePospuesto(true);
  };

  // Comercial y admin: plazos de Mariel y operaciones a las que les faltan datos para avanzar (contrato §8)
  const { data: pend } = useQuery({
    queryKey: ["pending-summary", user?.email, userRole],
    queryFn: () => getPendingSummary(user, { onlyMine: userRole === "comercial" }),
    enabled: !!user?.email && (userRole === "comercial" || userRole === "admin"),
    staleTime: 5 * 60_000, refetchInterval: 10 * 60_000, meta: { silent: true },
  });
  const pendingItems = [
    pend?.containers_port_overdue > 0 && { id: "port-overdue", tone: "destructive", title: `${pend.containers_port_overdue} operación(es) con el plazo de Mariel vencido`, desc: "Extracción o devolución del contenedor fuera de plazo: genera cobros.", link: "/procurement/Operations" },
    pend?.containers_port_warning > 0 && { id: "port-warning", tone: "warning", title: `${pend.containers_port_warning} operación(es) con el plazo de Mariel por vencer`, desc: "Quedan pocos días para extraer o devolver un contenedor.", link: "/procurement/Operations" },
    pend?.my_operations_missing_fields > 0 && { id: "missing-fields", tone: "warning", title: `${pend.my_operations_missing_fields} operación(es) con datos por completar`, desc: "Les falta algún dato para pasar al paso siguiente.", link: "/procurement/Operations" },
  ].filter(Boolean);

  // Pedidos en revisión IC / M/E, rechazados o aprobados (revisión del pedido, reunión 10-dic; de momento modo de prueba)
  const orderAvisos = useOrderReviewAvisos(["admin", "supervisor"].includes(userRole) ? "admin" : ["analista", "revisor", "comercial"].includes(userRole) ? userRole : null, user);

  const unreadCount = quoteNotifs.length + pendingItems.length + extraAvisos.length + orderAvisos.length;

  return (
    <SidebarProvider open={sidebarOpen} onOpenChange={changeSidebar} className="h-svh overflow-hidden bg-background">
      <AppSidebar groups={navGroups} activePage={activePage} sidebarRef={asideRef} />

      {/* ── Main ────────────────────────────────────────── */}
      <SidebarInset className="h-svh min-h-0 min-w-0 overflow-hidden">

        {/* Barra superior (escritorio y móvil) */}
        <header ref={headerRef} className="flex items-center justify-between h-14 px-4 border-b border-border bg-background flex-shrink-0 gap-3 relative z-20">
          <SidebarTrigger className="-ml-1 h-9 w-9 text-muted-foreground hover:text-foreground" />
          <span aria-hidden className="h-5 w-px bg-border" />
          {/* Migas de pan: grupo › (página padre) › página. En móvil solo la página actual */}
          <nav aria-label="Migas de pan" className="flex items-center gap-1.5 flex-1 min-w-0 text-sm">
            {crumbs.map((c, i) => {
              const last = i === crumbs.length - 1;
              return (
                <React.Fragment key={i}>
                  {i > 0 && <ChevronRight size={13} className="text-muted-foreground/60 flex-shrink-0 hidden sm:block" />}
                  {last
                    ? <h2 key={currentPageName} className="font-heading font-semibold text-foreground truncate"><RevealTitle text={c.label} /></h2>
                    : c.page
                      ? <Link to={createPageUrl(c.page)} className="hidden sm:block text-muted-foreground hover:text-foreground transition-colors duration-150 truncate">{c.label}</Link>
                      : <span className="hidden sm:block text-muted-foreground truncate">{c.label}</span>}
                </React.Fragment>
              );
            })}
          </nav>

          {/* Right side */}
          <div className="flex items-center gap-1">

            {/* ── Errores y mejoras: el mismo botón, en el mismo sitio, en todos los sistemas del departamento ── */}
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="h-9 rounded-lg px-2 sm:px-2.5 flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-[color,background-color,transform] duration-150 active:scale-95"
              title="Reportar un error o pedir una mejora"
              aria-label="Reportar un error o pedir una mejora"
            >
              <MessageSquareWarning size={18} />
              <span className="hidden md:inline">Errores y mejoras</span>
            </button>

            {/* ── Tema claro / oscuro ── */}
            <button
              onClick={toggleTheme}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-[color,background-color,transform] duration-150 active:scale-90"
              title={dark ? "Modo claro" : "Modo oscuro"}
              aria-label={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {/* ── Notification bell ── */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => { setNotifOpen(o => !o); setUserMenuOpen(false); }}
                className="relative h-9 w-9 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-[color,background-color,transform] duration-150 active:scale-90"
                title="Notificaciones"
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 h-[14px] min-w-[14px] rounded-full bg-destructive text-[9px] font-bold text-destructive-foreground flex items-center justify-center px-0.5 leading-none animate-[pop_.35s_ease-out,glow-pulse_2s_ease-in-out_.4s_infinite]">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-11 w-80 bg-card border border-border rounded-lg shadow-md z-50 overflow-hidden origin-top-right animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 duration-150">
                  {/* Header */}
                  <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                    <h3 className="font-semibold text-sm">Notificaciones</h3>
                    <button onClick={() => setNotifOpen(false)} className="text-muted-foreground hover:text-foreground p-0.5">
                      <X size={14} />
                    </button>
                  </div>

                  {/* List */}
                  <div className="max-h-72 overflow-y-auto">
                    {unreadCount === 0 ? (
                      <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
                        <Bell size={24} className="opacity-25" />
                        <p className="text-sm">Sin notificaciones nuevas</p>
                      </div>
                    ) : (
                      <>
                        {/* Ofertas que le tocan a este perfil (IC, M/E) o que le rechazaron (comercial) */}
                        {quoteNotifs.map(q => {
                          const rech = q.status?.startsWith("rechazado");
                          return (
                            <button
                              key={q.id}
                              onClick={() => { setNotifOpen(false); navigate(`/procurement/QuoteDetail/${q.id}`); }}
                              className="w-full flex items-start gap-3 px-4 py-3 hover:bg-muted transition-all duration-200 border-b border-border/40 last:border-0 text-left"
                            >
                              <div className={`h-8 w-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${rech ? "bg-destructive/10" : "bg-warning/15"}`}>
                                {rech ? <ClipboardList size={14} className="text-destructive" /> : <CheckCircle size={14} className="text-warning" />}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold">{q.status === "pendiente_ic" ? "Oferta pendiente de revisión IC" : q.status === "pendiente_me" ? "Oferta pendiente de aprobación M/E" : "Te rechazaron una oferta"}</p>
                                <p className="text-xs text-muted-foreground truncate">{q.code} · {q.supplier_name}{rech && q.status_reason ? ` — ${q.status_reason}` : ""}</p>
                              </div>
                            </button>
                          );
                        })}

                        {/* Pedidos: revisión IC / M/E, rechazados o listos para enviar */}
                        {orderAvisos.map(a => (
                          <button
                            key={a.id}
                            onClick={() => { setNotifOpen(false); navigate(a.link); }}
                            className="w-full flex items-start gap-3 px-4 py-3 hover:bg-muted transition-all duration-200 border-b border-border/40 last:border-0 text-left"
                          >
                            <div className={`h-8 w-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${a.tone === "destructive" ? "bg-destructive/10" : a.tone === "success" ? "bg-success/15" : "bg-warning/15"}`}>
                              <ClipboardList size={14} className={a.tone === "destructive" ? "text-destructive" : a.tone === "success" ? "text-success" : "text-warning"} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold">{a.title}</p>
                              <p className="text-xs text-muted-foreground truncate">{a.desc}</p>
                            </div>
                          </button>
                        ))}

                        {/* Pendientes de operaciones (Mariel y datos que faltan) */}
                        {pendingItems.map(a => (
                          <button
                            key={a.id}
                            onClick={() => { setNotifOpen(false); navigate(a.link); }}
                            className="w-full flex items-start gap-3 px-4 py-3 hover:bg-muted transition-all duration-200 border-b border-border/40 last:border-0 text-left"
                          >
                            <div className={`h-8 w-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${a.tone === "destructive" ? "bg-destructive/10" : "bg-warning/15"}`}>
                              <Ship size={14} className={a.tone === "destructive" ? "text-destructive" : "text-warning"} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold">{a.title}</p>
                              <p className="text-xs text-muted-foreground">{a.desc}</p>
                            </div>
                          </button>
                        ))}

                        {/* Avisos de reabastecimiento */}
                        {extraAvisos.map(a => (
                          <button
                            key={a.id}
                            onClick={() => { setNotifOpen(false); navigate(a.link); }}
                            className="w-full flex items-start gap-3 px-4 py-3 hover:bg-muted transition-all duration-200 border-b border-border/40 last:border-0 text-left"
                          >
                            <div className={`h-8 w-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${a.kind === "contacto" ? "bg-info/15" : "bg-warning/15"}`}>
                              {a.kind === "contacto"
                                ? <PhoneCall size={14} className="text-info" />
                                : <Flame size={14} className="text-warning" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold truncate">{a.title}</p>
                              <p className={`text-xs truncate ${a.urgent ? "text-destructive font-medium" : "text-muted-foreground"}`}>{a.text}</p>
                            </div>
                          </button>
                        ))}
                      </>
                    )}
                  </div>

                </div>
              )}
            </div>

            {/* ── User menu ── */}
            {user && (
              <div className="relative" ref={userMenuRef}>
                <button
                  onClick={() => { setUserMenuOpen(o => !o); setNotifOpen(false); }}
                  className="group flex items-center gap-1.5 h-9 px-2 rounded-lg hover:bg-muted transition-[color,background-color,transform] duration-150 active:scale-95"
                  title={user.full_name || user.email}
                >
                  <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs flex-shrink-0 ring-2 ring-transparent transition-all duration-200 group-hover:ring-primary/30">
                    {(user.full_name || user.email || "U")[0].toUpperCase()}
                  </div>
                  <ChevronDown size={13} className="text-muted-foreground hidden sm:block" />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 top-11 w-64 bg-card border border-border rounded-lg shadow-md z-50 overflow-hidden origin-top-right animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 duration-150">
                    {/* Profile info */}
                    <div className="px-4 py-3 border-b border-border">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-base flex-shrink-0">
                          {(user.full_name || user.email || "U")[0].toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate leading-tight">
                            {user.full_name || "Sin nombre"}
                          </p>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-primary leading-tight mt-0.5">
                            {ROLE_LABELS[userRole] || userRole}
                          </p>
                          <p className="text-[10px] text-muted-foreground truncate leading-tight mt-0.5">
                            {user.email}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Options */}
                    <div className="py-1">
                      <button
                        onClick={(e) => { toggleTheme(e); setUserMenuOpen(false); }}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-foreground hover:bg-muted transition-all duration-200 text-left"
                      >
                        {dark ? <Sun size={15} /> : <Moon size={15} />}
                        {dark ? "Modo Claro" : "Modo Oscuro"}
                      </button>
                      <a
                        href="/manual-reabastecimiento.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-foreground hover:bg-muted transition-all duration-200 text-left"
                      >
                        <BookOpen size={15} />
                        Manual de Usuario
                      </a>
                      <button
                        onClick={() => { setUserMenuOpen(false); authLogout(); navigate('/login'); }}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-destructive hover:bg-destructive/10 transition-all duration-200 text-left"
                      >
                        <LogOut size={15} />
                        Cerrar sesión
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {esAuditor && (
          <div className="shrink-0 bg-warning/10 border-b border-warning/30 px-4 py-1.5 text-xs text-foreground text-center">
            Rol <strong>Auditor</strong>: puedes ver y descargar todo, pero no modificar datos.
          </div>
        )}

        {/* Page content */}
        <div className="flex-1 overflow-y-auto app-surface">
          <div key={currentPageName} ref={pageRef}>
            {/* Una pantalla rota no deja la página en blanco: aviso + incidencia automática */}
            <PageErrorBoundary>{bloqueada ? null : children}</PageErrorBoundary>
          </div>
        </div>
      </SidebarInset>

      <WelcomeSetupModal open={mostrarBienvenida} userName={(user?.full_name || "").split(" ")[0]} onLater={cerrarBienvenida} />
      <SupportRequestDialog open={reportOpen} onClose={() => setReportOpen(false)}
        contexto={{ pantalla: PAGE_NAMES[currentPageName] ?? currentPageName, ruta: window.location.hash.replace(/^#/, "") || "/" }} />
      <WhatsNewModal open={showWhatsNew && !mostrarBienvenida} onClose={handleCloseWhatsNew} />
    </SidebarProvider>
  );
}
