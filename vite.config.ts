import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [tailwindcss()],
  server: {
    cors: true,
  },
  preview: {
    cors: true,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    minify: "oxc",
    sourcemap: true,
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
      fileName: () => "dcr-widgets.min.js",
    },
    rolldownOptions: {
      output: {
        comments: {
          legal: true,
        },
      },
    },
  },
})
