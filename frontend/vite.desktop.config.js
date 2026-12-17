import { defineConfig } from 'vite';

// Keep the web build intact. The app uses an in-process bridge instead of HTTP or WebSocket.
export default defineConfig({
    build: { target: 'safari16', outDir: '../build/web', emptyOutDir: true },
    plugins: [{
        name: 'flumind-mac',
        transformIndexHtml: {
            order: 'pre',
            handler(html) {
                return html.replace('src="api-client.js"', 'src="desktop/entry.js"')
                    .replace(/<script [^>]*src="websocket-manager[^>]*><\/script>/, '')
                    .replace(/<link rel="manifest"[^>]*>/, '')
                    .replace(/<script>[\s\S]*?<\/script>/g, '')
                    .replace('<meta charset="UTF-8">', `<meta charset="UTF-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' flumind:; style-src 'self' flumind: 'unsafe-inline'; font-src 'self' flumind: data:; img-src 'self' flumind: data: blob:; frame-src 'self' about:; base-uri 'none'; form-action 'none'">`);
            }
        }
    }]
});
