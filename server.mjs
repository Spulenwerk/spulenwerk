#!/usr/bin/env node
/** Startet Spulenwerk. Aufruf: node server.mjs [--passwort-zuruecksetzen | --reset-password] */
import http from 'node:http';
import path from 'node:path';

const APP = import.meta.dirname, env = process.env;
env.SPULENWERK_APP ??= APP;
env.SPULENWERK_DATEN ??= path.resolve('data');
const port = Number(env.PORT ?? 5180), host = env.HOST ?? '0.0.0.0';

if (process.argv.some((a) => a === '--passwort-zuruecksetzen' || a === '--reset-password')) {
	const { default: Database } = await import('better-sqlite3');
	const db = new Database(env.SPULENWERK_DB ?? path.join(env.SPULENWERK_DATEN, 'spulenwerk.sqlite'), { fileMustExist: true });
	db.exec("DELETE FROM einstellungen WHERE name = 'passwort'; DELETE FROM sitzungen;");
	db.close();
	console.log('Passwort entfernt. Beim nächsten Öffnen legst du ein neues fest. / Password removed. Open Spulenwerk to set a new one.');
	process.exit(0);
}

env.BODY_SIZE_LIMIT ??= '160M';
env.PROTOCOL_HEADER = 'x-spulenwerk-schema';
const { handler } = await import('./build/handler.js');

/** http oder https, wie es der Browser sieht. Kommt die Anfrage von unserer eigenen Seite, sagt es der Origin; so geht es auch hinter Proxys, die nichts melden. */
function schema(req) {
	const o = URL.parse(req.headers.origin ?? '');
	if (o && o.host === req.headers.host && /^https?:$/.test(o.protocol)) return o.protocol.slice(0, -1);
	return /^https\b/.test(String(req.headers['x-forwarded-proto'] ?? '')) ? 'https' : 'http';
}
const server = http.createServer((req, res) => {
	req.headers['x-spulenwerk-schema'] = schema(req);
	handler(req, res, () => { res.statusCode = 404; res.end(); });
});
server.on('error', (e) => {
	console.error(e.code === 'EADDRINUSE' ? `Port ${port} ist belegt. / Port ${port} is already in use.` : e.message);
	process.exit(e.code === 'EADDRINUSE' ? 98 : 1);
});
server.listen(port, host, () => console.log(`Spulenwerk: http://localhost:${port}`));

let ende = false;
function beenden() {
	if (ende) return;
	ende = true;
	process.emit('sveltekit:shutdown', 'SIGTERM');
	server.close(() => process.exit(0));
	server.closeIdleConnections();
	setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', beenden);
process.on('SIGINT', beenden);
// Unter Windows gibt es kein SIGTERM: Der Starter schließt stattdessen unsere Eingabe.
if (env.SPULENWERK_TRAY) process.stdin.on('end', beenden).on('error', beenden).resume();
