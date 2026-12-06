import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [tailwindcss()],
  build: {
    outDir: "dist",
    emptyOutDir: false,
    minify: "oxc",
    sourcemap: true,
    lib: {
      entry: "src/widgets/catalog-list/index.ts",
      formats: ["es"],
      fileName: () => "dcr-catalog-list.min.js",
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
