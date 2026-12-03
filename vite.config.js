import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'
import { readFileSync } from 'fs'

// Versión única del sistema: la de package.json (se muestra en la barra lateral y en «Novedades»)
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    // Trozos más pequeños: el build usa mucha menos memoria (con un único bundle gigante se quedaba sin RAM)
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (/[\/](xlsx|exceljs)[\/]/.test(id)) return 'vendor-xlsx';
          if (/[\/](jspdf|jspdf-autotable|pdfjs-dist|html2canvas)[\/]/.test(id)) return 'vendor-pdf';
          if (/[\/](recharts|d3-[^\/]+)[\/]/.test(id)) return 'vendor-charts';
          return 'vendor';
        },
      },
    },
  },
  server: {
    watch: {
      usePolling: true,
      interval: 300,
    },
  },
});
