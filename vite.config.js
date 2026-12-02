import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'

export default defineConfig({
  plugins: [react()],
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
