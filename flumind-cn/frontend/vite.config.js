import { defineConfig } from 'vite';

export default defineConfig({
    root: '.',
    server: {
        port: 5666,
        open: false,
        proxy: {
            '/api': {
                target: 'http://localhost:5555',
                changeOrigin: true,
                bypass(req) {
                    if (!req.url.startsWith('/api/') && req.url !== '/api') {
                        return req.url;
                    }
                }
            },
            '/ws': {
                target: 'ws://localhost:5555',
                ws: true
            },
            '/uploads': {
                target: 'http://localhost:5555',
                changeOrigin: true
            }
        }
    },
    resolve: {
        alias: {
            '@': '.'
        }
    }
});
