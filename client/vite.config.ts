import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";
// import { VitePWA } from "vite-plugin-pwa";
import path from "path";
// https://vite.dev/config/
export default defineConfig({
    envPrefix: "CLIENT_",
    server: {
        fs: {
            allow: [".."],
        },
    },
    plugins: [
        react(),
        // Parity instrumentation: keep config identical across baseline/migrated branches.
        // Emits a static HTML treemap report (no auto-open) with gzip/brotli sizes for
        // apples-to-apples bundle analysis without changing bundling semantics.
        visualizer({
            filename: "dist/bundle-stats.html",
            template: "treemap",
            gzipSize: true,
            brotliSize: true,
            open: false,
        }),
        // VitePWA({
        //   registerType: "autoUpdate",
        //   includeAssets: ["favicon.svg", "robots.txt", "icons/*"],
        //   manifest: {
        //     name: "The Tavlo",
        //     short_name: "Tavlo",
        //     description: "Gestión inteligente de tareas, reuniones y documentos",
        //     theme_color: "#ffffff",
        //     background_color: "#ffffff",
        //     display: "standalone",
        //     start_url: "/",
        //     icons: [
        //       {
        //         src: "icons/icon-192x192.png",
        //         sizes: "192x192",
        //         type: "image/png",
        //       },
        //       {
        //         src: "icons/icon-512x512.png",
        //         sizes: "512x512",
        //         type: "image/png",
        //       },
        //       {
        //         src: "icons/icon-512x512.png",
        //         sizes: "512x512",
        //         type: "image/png",
        //         purpose: "any maskable",
        //       },
        //     ],
        //   },
        //   devOptions: {
        //     enabled: true,
        //   },
        // }),
    ],
    base: "/",
    resolve: {
        alias: {
            "#components": path.resolve(import.meta.dirname, "src/components"),
            "#core": path.resolve(import.meta.dirname, "src/core"),
            "#features": path.resolve(import.meta.dirname, "src/features"),
            "#shared": path.resolve(import.meta.dirname, "src/shared"),
            "#pages": path.resolve(import.meta.dirname, "src/pages"),
            "#elements": path.resolve(import.meta.dirname, "src/elements"),
        },
    },
    build: {
        outDir: "./dist",
        emptyOutDir: true,
        target: "es2020",
        minify: true,
        sourcemap: false
    },
    esbuild: {
        drop: ["console", "debugger"],
    },
    assetsInclude: ["robots.txt", "sitemap.xml"],
});