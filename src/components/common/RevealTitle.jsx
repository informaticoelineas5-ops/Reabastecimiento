import React, { useLayoutEffect, useRef } from "react";
import { EASE_POWER4, prefersReducedMotion } from "@/lib/reveal";

/**
 * Título cuyas letras suben desde una máscara, de una en una (como en el demo de referencia).
 * Se anima al montarse y cada vez que cambia el texto; con «reducir movimiento» aparece directamente.
 */
export default function RevealTitle({ text, className }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || typeof el.animate !== "function") return;
    el.querySelectorAll("[data-ch]").forEach((c, i) => {
      try {
        c.animate(
          [{ transform: "translateY(115%) rotate(6deg)" }, { transform: "none" }],
          { duration: 850, delay: i * 22, easing: EASE_POWER4, fill: "backwards" },
        );
      } catch { /* sin soporte */ }
    });
  }, [text]);

  const words = String(text ?? "").split(" ");
  return (
    <span ref={ref} className={className} aria-label={text}>
      {words.map((w, wi) => (
        <React.Fragment key={wi}>
          {wi > 0 && " "}
          {/* La máscara recorta cada palabra mientras sus letras suben */}
          <span aria-hidden className="inline-block overflow-hidden align-top pb-[0.12em] -mb-[0.12em]">
            {[...w].map((ch, ci) => <span key={ci} data-ch className="inline-block">{ch}</span>)}
          </span>
        </React.Fragment>
      ))}
    </span>
  );
}
