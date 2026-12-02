// Colores de la categoría de ventas (Cat.V). Cada letra tiene un tono distinto para que no se confundan:
// A verde · B azul · C naranja · D gris. Sirven en modo claro y oscuro.
export const CATV_CLASSES = {
  A: "bg-success/15 text-success ",
  B: "bg-info/15 text-info ",
  C: "bg-warning/15 text-warning ",
  D: "bg-muted text-muted-foreground",
};

export const catVClass = (c) => CATV_CLASSES[c] ?? "bg-muted text-muted-foreground";
