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
      entry: "src/widgets/search-box/index.ts",
      formats: ["es"],
      fileName: () => "dcr-search-box.min.js",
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
