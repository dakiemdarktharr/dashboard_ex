import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// The hosted site sends the page first and the 3D code, fonts and pictures as files of their own. `--mode packed` puts everything in one script and one style sheet for tools/single-file.mjs.
export default defineConfig(({ mode }) => ({ plugins: [react()], base: './', build: { cssCodeSplit: false, target: 'es2022', chunkSizeWarningLimit: 3000, ...(mode === 'packed' && { outDir: 'node_modules/.packed', assetsInlineLimit: 1e8, rolldownOptions: { output: { codeSplitting: false } } }) }, server: { port: 5190, strictPort: true, watch: { ignored: ['**/shots/**'] } } }))
