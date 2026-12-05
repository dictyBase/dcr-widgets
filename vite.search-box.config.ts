import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [tailwindcss()],
  build: {
    outDir: "dist",
    emptyOutDir: false,
    lib: {
      entry: "src/widgets/search-box/index.ts",
      formats: ["es"],
      fileName: () => "dcr-search-box.js",
    },
  },
})
