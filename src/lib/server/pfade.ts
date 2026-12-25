/** Wo was liegt. APP: Programmordner mit Katalog und Zertifikaten, DATEN: alles, was der Nutzer behalten will. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const APP = process.env.SPULENWERK_APP ?? process.cwd();
export const DATEN = process.env.SPULENWERK_DATEN ?? path.resolve('data');
export const DB = process.env.SPULENWERK_DB ?? path.join(DATEN, 'spulenwerk.sqlite');
if (DB !== ':memory:') fs.mkdirSync(path.dirname(DB), { recursive: true, mode: 0o700 });

/** Adresse, unter der andere Geräte im Heimnetz uns erreichen. Leer, wenn wir es nicht wissen (localhost in einem Container). */
export function heimnetz(url: URL): string {
	if (!/^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(url.hostname)) return url.origin;
	if (fs.existsSync('/.dockerenv')) return '';
	const ip = Object.entries(os.networkInterfaces()).filter(([n]) => !/^(docker|br-|veth|vEthernet|tailscale|wg|tun|utun|virbr|vmnet|VirtualBox|VMware)/i.test(n))
		.flatMap(([, a]) => a ?? []).find((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))?.address;
	return ip ? `${url.protocol}//${ip}${url.port ? `:${url.port}` : ''}` : '';
}
