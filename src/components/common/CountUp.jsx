import { useEffect, useRef, useState } from "react";

// Número que «cuenta» rápido hasta su valor (0 → 136). Si el valor cambia después (p. ej. llegan más datos),
// sigue contando desde donde estaba. Respeta «reducir movimiento» del sistema (entonces muestra el número directo).
export default function CountUp({ value, duration = 1100, className }) {
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [shown, setShown] = useState(0);
  const fromRef = useRef(0);
  const rafRef = useRef(0);

  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || duration <= 0) { setShown(target); fromRef.current = target; return undefined; }

    const from = fromRef.current;
    if (from === target) { setShown(target); return undefined; }
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);                 // frena al final
      const v = Math.round(from + (target - from) * eased);
      fromRef.current = v;
      setShown(v);
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration]);

  return <span className={className}>{shown.toLocaleString()}</span>;
}
