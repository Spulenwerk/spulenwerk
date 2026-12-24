import fs from 'node:fs';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const paket = JSON.parse(fs.readFileSync('package.json', 'utf8')) as { version: string; repository?: { url?: string } };
export default defineConfig({
	define: { __VERSION__: JSON.stringify(paket.version), __QUELLCODE__: JSON.stringify(paket.repository?.url ?? '') },
	plugins: [sveltekit({
		adapter: adapter({ out: 'build' }),
		csp: { mode: 'auto', directives: { 'default-src': ['self'], 'script-src': ['self', 'wasm-unsafe-eval'], 'style-src': ['self', 'unsafe-inline'], 'img-src': ['self', 'data:', 'blob:'], 'media-src': ['self', 'blob:'], 'object-src': ['none'], 'base-uri': ['none'], 'form-action': ['self'], 'frame-ancestors': ['none'] } }
	})],
	server: { host: '127.0.0.1', port: 5180 }
});
