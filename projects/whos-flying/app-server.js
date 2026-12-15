import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const PUBLIC_DIR = fileURLToPath(new URL('./public/', import.meta.url));
const API_PATH = '/api/planes';
const INDEX_FILE = 'index.html';
const STATIC_MAX_AGE_SECONDS = 3600;
const UNAVAILABLE_MESSAGE = 'Flight data is not available right now.';
const CONTENT_TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json',
};
const TEXT = { 'Content-Type': 'text/plain; charset=utf-8' };

const acceptsGzip = request => /\bgzip\b/.test(request.headers['accept-encoding'] ?? '');

function send(request, response, status, headers, body, gzipped) {
	const useGzip = gzipped && acceptsGzip(request);
	response.writeHead(status, { ...headers, Vary: 'Accept-Encoding', ...(useGzip && { 'Content-Encoding': 'gzip' }) });
	response.end(useGzip ? gzipped : body);
}

export function createAppServer(planeCache) {
	const files = new Map();
	let planes = { body: null, gzipped: null };

	async function loadFile(pathname) {
		if (files.has(pathname)) return files.get(pathname);
		try {
			const path = normalize(join(PUBLIC_DIR, pathname === '/' ? INDEX_FILE : decodeURIComponent(pathname)));
			if (!path.startsWith(PUBLIC_DIR)) return null;
			const body = await readFile(path);
			const file = { body, gzipped: gzipSync(body), type: CONTENT_TYPES[extname(path)] ?? 'application/octet-stream' };
			files.set(pathname, file);
			return file;
		} catch {
			return null;
		}
	}

	async function sendPlanes(request, response) {
		const body = await planeCache.get();
		if (!body) return send(request, response, 503, TEXT, UNAVAILABLE_MESSAGE);
		if (body !== planes.body) planes = { body, gzipped: gzipSync(body) };
		send(request, response, 200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, planes.body, planes.gzipped);
	}

	async function sendFile(request, response, pathname) {
		const file = await loadFile(pathname);
		if (!file) return send(request, response, 404, TEXT, 'Not found');
		send(request, response, 200, { 'Content-Type': file.type, 'Cache-Control': `max-age=${STATIC_MAX_AGE_SECONDS}` }, file.body, file.gzipped);
	}

	return createServer((request, response) => {
		const { pathname } = new URL(request.url, 'http://localhost');
		if (pathname === API_PATH) return sendPlanes(request, response);
		return sendFile(request, response, pathname);
	});
}
