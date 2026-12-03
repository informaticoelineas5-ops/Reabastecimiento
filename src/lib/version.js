// Versión del sistema. La fuente única es "version" en package.json; Vite la inyecta al compilar (vite.config.js → define).
// Para publicar una versión nueva: subir el número en package.json, añadir su entrada en src/data/changelog.js
// y etiquetar el commit (git tag vX.Y.Z). Ver README.md → «Versiones y despliegue».
/* global __APP_VERSION__, __BUILD_DATE__ */
export const APP_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev";
export const BUILD_DATE = typeof __BUILD_DATE__ !== "undefined" ? __BUILD_DATE__ : null;
