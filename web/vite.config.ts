import { reactRouter } from "@react-router/dev/vite"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"

const headers = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  optimizeDeps: { entries: ["app/root.tsx", "app/routes/*.tsx"] },
  server: { headers },
  preview: { headers },
  plugins: [
    {
      name: "ghostfleet-isolation",
      configureServer(server) {
        server.middlewares.use((_request, response, next) => {
          for (const [key, value] of Object.entries(headers)) response.setHeader(key, value)
          next()
        })
      },
    },
    tailwindcss(),
    reactRouter(),
  ],
})
