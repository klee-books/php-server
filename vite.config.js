import { defineConfig } from "vite";

export default defineConfig({
    base: "./",

    build: {
        outDir: "dist",
        emptyOutDir: true,

        lib: {
            entry: "klee-server.js",
            formats: ["es"],
            fileName: "klee-server.js"
        },

        rolldownOptions: {
            input: "klee-server.js"
        },

        assetsInlineLimit: 0
    }
});