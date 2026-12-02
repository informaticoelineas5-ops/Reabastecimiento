
const c = (name) => `color-mix(in oklch, var(--${name}) calc(<alpha-value> * 100%), transparent)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      // Colores de la marca (src/index.css, en oklch). color-mix permite las opacidades de Tailwind (bg-primary/10).
      colors: {
        background: c("background"),
        foreground: c("foreground"),
        card: { DEFAULT: c("card"), foreground: c("card-foreground") },
        popover: { DEFAULT: c("popover"), foreground: c("popover-foreground") },
        primary: { DEFAULT: c("primary"), foreground: c("primary-foreground") },
        secondary: { DEFAULT: c("secondary"), foreground: c("secondary-foreground") },
        muted: { DEFAULT: c("muted"), foreground: c("muted-foreground") },
        accent: { DEFAULT: c("accent"), foreground: c("accent-foreground") },
        destructive: { DEFAULT: c("destructive"), foreground: c("destructive-foreground") },
        border: c("border"),
        input: c("input"),
        ring: c("ring"),
        warning: { DEFAULT: c("warning"), foreground: c("warning-foreground") },
        urgent: c("urgent"),
        info: { DEFAULT: c("info"), foreground: c("info-foreground") },
        success: { DEFAULT: c("success"), foreground: c("success-foreground") },
        brand: { blue: c("brand-blue"), gray: c("brand-gray"), red: c("brand-red"), ink: c("brand-ink"), "ink-card": c("brand-ink-card") },
        sidebar: {
          DEFAULT: c("sidebar"),
          background: c("sidebar"),
          foreground: c("sidebar-foreground"),
          primary: c("sidebar-primary"),
          "primary-foreground": c("sidebar-primary-foreground"),
          accent: c("sidebar-accent"),
          "accent-foreground": c("sidebar-accent-foreground"),
          border: c("sidebar-border"),
          ring: c("sidebar-ring"),
        },
        chart: { 1: c("chart-1"), 2: c("chart-2"), 3: c("chart-3"), 4: c("chart-4"), 5: c("chart-5") },
      },
      // El azul como texto usa --primary-text (en oscuro, el azul de marca aclarado para que se lea)
      textColor: {
        primary: { DEFAULT: c("primary-text"), foreground: c("primary-foreground") },
        success: { DEFAULT: c("success-text"), foreground: c("success-foreground") },
        warning: { DEFAULT: c("warning-text"), foreground: c("warning-foreground") },
        info: { DEFAULT: c("info-text"), foreground: c("info-foreground") },
        destructive: { DEFAULT: c("destructive-text"), foreground: c("destructive-foreground") },
        urgent: c("urgent-text"),
      },
      // Radios de la guía: controles 8 px (md), contenedores 10 px (lg), acción destacada 14 px (xl)
      borderRadius: {
        sm: "calc(var(--radius) * 0.6)",
        md: "calc(var(--radius) * 0.8)",
        lg: "var(--radius)",
        xl: "calc(var(--radius) * 1.4)",
        "2xl": "calc(var(--radius) * 1.8)",
        "3xl": "calc(var(--radius) * 2.2)",
        "4xl": "calc(var(--radius) * 2.6)",
      },
      fontFamily: {
        sans: ["var(--font-body)"],
        heading: ["var(--font-heading)"],
      },
      // Una sola curva de movimiento para todas las transiciones (salida exponencial)
      transitionTimingFunction: {
        DEFAULT: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      // Sombras neutras y discretas (negro al 5–10 %), nunca de color
      boxShadow: {
        sm: "0 1px 2px rgb(0 0 0 / .05)",
        DEFAULT: "0 1px 2px rgb(0 0 0 / .05)",
        md: "0 4px 6px -1px rgb(0 0 0 / .1), 0 2px 4px -2px rgb(0 0 0 / .1)",
        lg: "0 10px 15px -3px rgb(0 0 0 / .1), 0 4px 6px -4px rgb(0 0 0 / .1)",
        xl: "0 10px 15px -3px rgb(0 0 0 / .1), 0 4px 6px -4px rgb(0 0 0 / .1)",
        layered: "0 8px 16px rgb(0 0 0 / .08), 0 16px 32px rgb(0 0 0 / .06), 0 24px 48px rgb(0 0 0 / .04), inset 0 0 0 1px rgb(0 0 0 / .06)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
