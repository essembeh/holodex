import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

export default defineConfig({
  // Relative URLs: the same build serves from the root (Docker) and from /holodex/ (GitHub Pages)
  base: "./",
  // Set by npm for its scripts: the version of package.json
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version) },
  server: { host: true, port: 8000, strictPort: true },
  preview: { host: true, port: 8000, strictPort: true },
  build: { chunkSizeWarningLimit: 1024 },
  plugins: [
    // Loaded by the vision worker with importScripts, next to it (spec 001 §7.1)
    viteStaticCopy({
      targets: [
        {
          src: ["node_modules/@techstark/opencv-js/dist/opencv.js", "node_modules/@techstark/opencv-js/LICENSE"],
          dest: "opencv",
          rename: { stripBase: true },
        },
      ],
    }),
  ],
});
