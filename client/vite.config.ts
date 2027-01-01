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
            "#components": path.resolve(__dirname, "src/components"),
            "#core": path.resolve(__dirname, "src/core"),
            "#features": path.resolve(__dirname, "src/features"),
            "#shared": path.resolve(__dirname, "src/shared"),
            "#pages": path.resolve(__dirname, "src/pages"),
            "#elements": path.resolve(__dirname, "src/elements"),
        },
    },
    build: {
        outDir: "./dist",
        emptyOutDir: true,
        target: "es2020",
        minify: true,
        sourcemap: false,
        // Computing gzip/brotli sizes for every chunk slows CI builds; the visualizer
        // plugin already emits dist/bundle-stats.html with gzip/brotli for analysis.
        reportCompressedSize: false,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (!id.includes("node_modules")) return;

                    // Keep the React runtime together for stable caching.
                    if (
                        id.includes("/node_modules/react/") ||
                        id.includes("/node_modules/react-dom/") ||
                        id.includes("/node_modules/react-router") ||
                        id.includes("/node_modules/scheduler/")
                    ) {
                        return "vendor-react";
                    }

                    // Split Firebase by product so auth-only flows don't require the
                    // Firestore/WebChannel payload in the same cacheable chunk.
                    if (id.includes("/node_modules/firebase/") || id.includes("/node_modules/@firebase/")) {
                        if (id.includes("/auth")) return "firebase-auth";
                        if (id.includes("/firestore") || id.includes("/webchannel")) return "firebase-firestore";
                        if (id.includes("/analytics") || id.includes("/installations")) return "firebase-analytics";
                        return "firebase-core";
                    }

                    if (id.includes("/node_modules/d3")) return "d3";
                    if (id.includes("/node_modules/gsap") || id.includes("/node_modules/@gsap/")) return "gsap";
                    if (
                        id.includes("/node_modules/react-grid-layout/") ||
                        id.includes("/node_modules/react-resizable/") ||
                        id.includes("/node_modules/react-draggable/")
                    ) {
                        return "grid-layout";
                    }

                    // Markdown/dirty-note rendering path (kept out of the app shell).
                    if (id.includes("/node_modules/marked/") || id.includes("/node_modules/dompurify/")) {
                        return "markdown";
                    }
                },
            },
        },
    },
    esbuild: {
        drop: ["console", "debugger"],
    },
    assetsInclude: ["robots.txt", "sitemap.xml"],
});