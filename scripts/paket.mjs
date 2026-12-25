/**
 * Baut die fertigen Pakete nach dist/. Vorher: pnpm install && pnpm build
 * Aufruf: node scripts/paket.mjs [linux-x64] [linux-arm64] [win-x64]
 * Für Windows braucht es makensis und x86_64-w64-mingw32-gcc (Debian/Ubuntu: nsis, gcc-mingw-w64-x86-64).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const NODE = '22.24.0', wurzel = path.resolve(import.meta.dirname, '..'), dist = path.join(wurzel, 'dist'), lager = path.join(dist, '.lager');
const { version } = JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8'));
const lauf = (p, a, o = {}) => execFileSync(p, a, { stdio: ['ignore', 'ignore', 'inherit'], ...o });
const kopiere = (a, b) => fs.cpSync(path.join(wurzel, a), b, { recursive: true });

/** Node von nodejs.org, geprüft gegen die dort veröffentlichte Prüfsumme. */
async function node(ziel) {
	const name = `node-v${NODE}-${ziel}.${ziel.startsWith('win') ? 'zip' : 'tar.xz'}`, datei = path.join(lager, name), basis = `https://nodejs.org/dist/v${NODE}`;
	if (!fs.existsSync(datei)) {
		console.log(`Lade ${name}`);
		lauf('curl', ['-fsSL', '--retry', '3', '-o', `${datei}.teil`, `${basis}/${name}`]);
		const summen = execFileSync('curl', ['-fsSL', '--retry', '3', `${basis}/SHASUMS256.txt`], { encoding: 'utf8' }), soll = summen.split('\n').find((z) => z.endsWith(`  ${name}`))?.slice(0, 64);
		const ist = createHash('sha256').update(fs.readFileSync(`${datei}.teil`)).digest('hex');
		if (!soll || soll !== ist) throw new Error(`Prüfsumme von ${name} stimmt nicht`);
		fs.renameSync(`${datei}.teil`, datei);
	}
	const o = path.join(lager, `node-v${NODE}-${ziel}`);
	if (!fs.existsSync(o)) lauf(ziel.startsWith('win') ? 'unzip' : 'tar', ziel.startsWith('win') ? ['-q', datei, '-d', lager] : ['-xf', datei, '-C', lager]);
	return o;
}
/** Programm samt Abhängigkeiten, ohne Entwicklerwerkzeug und ohne Teile für andere Systeme. */
function programm(o, prebuild) {
	fs.mkdirSync(o, { recursive: true });
	for (const f of ['build', 'katalog', 'station/firmware', 'certs', 'server.mjs', 'package.json', 'pnpm-lock.yaml', 'LICENSE', 'THIRD-PARTY.md']) kopiere(f, path.join(o, f));
	lauf('pnpm', ['install', '--prod', '--frozen-lockfile', '--ignore-scripts', '--ignore-workspace', '--config.node-linker=hoisted'], { cwd: o });
	const sql = path.join(o, 'node_modules/better-sqlite3');
	for (const weg of ['deps', 'src', 'build']) fs.rmSync(path.join(sql, weg), { recursive: true, force: true });
	for (const f of fs.readdirSync(path.join(sql, 'prebuilds'))) if (f !== `${prebuild}.node`) fs.rmSync(path.join(sql, 'prebuilds', f));
	for (const f of ['pnpm-lock.yaml', 'node_modules/.pnpm', 'node_modules/.modules.yaml', 'node_modules/.bin', 'node_modules/.pnpm-workspace-state-v1.json']) fs.rmSync(path.join(o, f), { recursive: true, force: true });
}

const ziele = process.argv.slice(2).length ? process.argv.slice(2) : ['linux-x64', 'linux-arm64', 'win-x64'];
fs.mkdirSync(lager, { recursive: true });
for (const z of ziele) {
	const n = await node(z), name = `spulenwerk-${version}-${z}`, o = path.join(dist, name);
	fs.rmSync(o, { recursive: true, force: true });
	if (z === 'win-x64') {
		programm(path.join(o, 'app'), 'win32-x64');
		fs.copyFileSync(path.join(n, 'node.exe'), path.join(o, 'node.exe'));
		fs.writeFileSync(path.join(o, 'LICENSE.txt'), `${fs.readFileSync(path.join(wurzel, 'LICENSE'), 'utf8')}\n\n---- Node.js ----\n\n${fs.readFileSync(path.join(n, 'LICENSE'), 'utf8')}`);
		const w = path.join(wurzel, 'pakete/windows'), res = path.join(lager, 'starter.res');
		lauf('x86_64-w64-mingw32-windres', ['-O', 'coff', `-DVERSION_KOMMA=${version.split('.').join(',')},0`, `-DVERSION_TEXT=\\"${version}\\"`, 'starter.rc', res], { cwd: w });
		lauf('x86_64-w64-mingw32-gcc', ['-O2', '-Wall', '-municode', '-mwindows', '-static', '-s', '-finput-charset=UTF-8', '-o', path.join(o, 'Spulenwerk.exe'), 'starter.c', res, '-lwinhttp', '-lshell32', '-lole32', '-luuid', '-ladvapi32'], { cwd: w });
		const setup = path.join(dist, `Spulenwerk-Setup-${version}.exe`);
		lauf('makensis', ['-V2', '-INPUTCHARSET', 'UTF8', `-DVERSION=${version}`, `-DQUELLE=${o}`, `-DZIEL=${setup}`, 'setup.nsi'], { cwd: w });
		console.log(setup);
	} else {
		programm(path.join(o, 'app'), z);
		fs.copyFileSync(path.join(n, 'bin/node'), path.join(o, 'node')); fs.chmodSync(path.join(o, 'node'), 0o755);
		fs.copyFileSync(path.join(n, 'LICENSE'), path.join(o, 'LICENSE-node.txt'));
		for (const f of fs.readdirSync(path.join(wurzel, 'pakete/linux'))) kopiere(`pakete/linux/${f}`, path.join(o, f));
		const paket = `${o}.tar.gz`;
		lauf('tar', ['--owner=0', '--group=0', '-czf', paket, '-C', dist, name]);
		console.log(paket);
	}
}
