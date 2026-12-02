import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"

const Tabs = TabsPrimitive.Root

// La lista mide la pestaña activa (data-state=active) y mueve un único indicador hasta ella; se vuelve a medir si cambia
// la pestaña, el tamaño de la lista o sus hijos.
const TabsList = React.forwardRef(({ className, children, ...props }, ref) => {
  const inner = React.useRef(null)
  const [ind, setInd] = React.useState({ left: 0, width: 0, height: 0, top: 0, show: false, ready: false })
  const setRefs = (node) => {
    inner.current = node
    if (typeof ref === "function") ref(node)
    else if (ref) ref.current = node
  }
  const measure = React.useCallback(() => {
    const list = inner.current
    const active = list?.querySelector('[data-state="active"]')
    if (!list || !active) { setInd(i => (i.show ? { ...i, show: false } : i)); return }
    setInd(i => {
      const next = { left: active.offsetLeft, top: active.offsetTop, width: active.offsetWidth, height: active.offsetHeight, show: true, ready: i.show || i.ready }
      return i.left === next.left && i.top === next.top && i.width === next.width && i.height === next.height && i.show ? i : next
    })
  }, [])
  React.useLayoutEffect(() => {
    measure()
    const list = inner.current
    if (!list) return undefined
    const mo = new MutationObserver(measure)
    mo.observe(list, { attributes: true, attributeFilter: ["data-state"], subtree: true, childList: true })
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null
    ro?.observe(list)
    return () => { mo.disconnect(); ro?.disconnect() }
  }, [measure])
  return (
    <TabsPrimitive.List
      ref={setRefs}
      className={cn(
        "relative inline-flex h-9 items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground",
        className
      )}
      {...props}>
      <span
        aria-hidden
        className={cn(
          "absolute left-0 top-0 rounded-md bg-background shadow-sm pointer-events-none",
          ind.show ? "opacity-100" : "opacity-0",
          ind.ready && "[transition-property:transform,width,height,opacity] duration-300"
        )}
        style={{ width: ind.width, height: ind.height, transform: `translate(${ind.left}px, ${ind.top}px)` }} />
      {children}
    </TabsPrimitive.List>
  )
})
TabsList.displayName = TabsPrimitive.List.displayName

const TabsTrigger = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "relative z-[1] inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium ring-offset-background transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:text-primary",
      className
    )}
    {...props} />
))
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-2 ring-offset-background data-[state=active]:animate-in data-[state=active]:fade-in-0 duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      className
    )}
    {...props} />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
