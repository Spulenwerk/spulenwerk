/** Hört dem Drucker zu. Gesendet wird nur die Statusabfrage „pushall“, nie ein Steuerbefehl. */
import fs from 'node:fs';
import path from 'node:path';
import mqtt from 'mqtt';
import { unzipSync } from 'fflate';
import { darfLaden, leseBelegung, leseFehler, leseGramm, leseMinuten, leseWerte, leseSlots, leseZuordnung, platte, type SlotStand } from './bambu.ts';
import { merkeBild, messen } from './verlauf.ts';
import type { Werte } from '../typen.ts';
import { druckBeginnt, druckDatei, druckFilamente, druckHinweis, druckPlatte, druckStand, laufenderDruck, slotsMelden } from './werkstatt.ts';
import { lesePlatte, pauseLage } from './pause.ts';
import { findeVorlage } from './druckdaten.ts';
import { gedruckt } from './schlange.ts';
import { endeMelden, pauseMelden } from './meldung.ts';
import { einstellung } from './einstellungen.ts';
import { APP } from './pfade.ts';
import { datum } from '../typen.ts';
import { aufraeumen, MAX, speichere } from './dateien.ts';
import { t } from '../sprache.ts';

const zugang = () => ({ ip: einstellung('drucker_ip') ?? '', sn: einstellung('drucker_sn') ?? '', code: einstellung('drucker_code') ?? '' });
const stand = { eingerichtet: false, verbunden: false, problem: '', zustand: '', restMin: 0, schicht: 0, schichten: 0, stufe: null as number | null, werte: null as Werte | null, fehler: [] as string[] };
export const druckerStand = () => ({ ...stand });
export const pause = () => (stand.verbunden ? pauseLage(laufenderDruck(), stand) : null);

async function holeDatei(url: string) {
	const r = await fetch(url, { signal: AbortSignal.timeout(90_000), redirect: 'error' });
	if (!r.ok) throw new Error(`HTTP ${r.status}`);
	if (Number(r.headers.get('content-length') ?? 0) > MAX) throw new Error(t('Datei zu groß'));
	const teile: Uint8Array[] = [];
	let n = 0;
	for await (const teil of r.body!) {
		if ((n += teil.length) > MAX) throw new Error(t('Datei zu groß'));
		teile.push(teil);
	}
	return Buffer.concat(teile);
}

/** Gramm, Minuten und Vorschaubild einer Platte aus der Druckdatei. */
export function werteDruck(buf: Uint8Array, plattenNr: number) {
	const name = 'Metadata/slice_info.config';
	const bild = `Metadata/plate_${plattenNr}.png`;
	const zip = unzipSync(buf, { filter: (f) => (f.name === name || f.name === bild) && f.originalSize < 5_000_000 });
	if (!zip[name]) throw new Error(t('keine Gewichte in der Datei'));
	const xml = Buffer.from(zip[name]).toString('utf8');
	return { fil: leseGramm(xml, plattenNr), min: leseMinuten(xml, plattenNr), bild: zip[bild] as Uint8Array | undefined };
}

// Drucke ohne Datei: sobald der Drucker druckt und die Schichtzahl kennt, dieselbe Platte unter den bekannten suchen.
let lokal: { id: number; zuordnung: (string | null)[]; platte: number } | null = null, versucht = 0;
async function ergaenzen(status: Record<string, any>) {
	const l = laufenderDruck();
	// Ohne Hinweis lädt auftrag() noch. Mit Filamenten ist alles da.
	if (!l || !l.hinweis || l.filamente.length || versucht === l.id || stand.zustand !== 'RUNNING' || !stand.schichten || Date.now() - Date.parse(l.started_at) < 20_000) return;
	versucht = l.id;
	const a = lokal?.id === l.id ? lokal : { zuordnung: leseBelegung(status.mapping), platte: platte(status) };
	const v = await findeVorlage(l.name, stand.schichten, l.prozent <= 1 && stand.restMin ? stand.restMin : null, l.id, a.platte);
	if (!v) return console.log(t('Druck {0}: keine bekannte Datei dazu gefunden', l.id));
	druckPlatte(l.id, v);
	druckFilamente(l.id, v.fil, a.zuordnung);
	if (v.datei) druckDatei(l.id, v.datei);
	merkeBild(l.id, v.bild, v.min);
	druckHinweis(l.id, t('Nicht über die Cloud gestartet. Die Angaben stammen aus derselben Datei vom {0}.', datum(v.vom)));
	console.log(t('Druck {0}: aus bekannter Datei ergänzt{1}', l.id, v.pausen.length ? t(', Pause in Schicht {0}', v.pausen.join(', ')) : ''));
}

async function auftrag(p: Record<string, any>) {
	const id = druckBeginnt(p);
	if (id === null) return;
	// Zuordnung und Slots jetzt festhalten: während des Ladens könnte jemand umstecken.
	const zuordnung = leseZuordnung(p);
	lokal = { id, zuordnung, platte: platte(p) };
	if (!darfLaden(String(p.url ?? ''))) return void druckHinweis(id, t('Der Druck kam nicht über die Bambu-Cloud, deshalb fehlen die Grammzahlen und die Druckdatei.'));
	let buf: Buffer | null = null;
	for (let versuch = 1; versuch <= 4; versuch++) {
		try {
			buf ??= await holeDatei(p.url);
			// Die Adresse aus der Cloud gilt nur kurz. Deshalb gleich ablegen, auch wenn das Auswerten danach scheitert.
			try { druckDatei(id, speichere(buf)); aufraeumen(); } catch (e) { console.error(t('Druck {0}: Datei nicht abgelegt ({1})', id, e instanceof Error ? e.message : t('Fehler'))); }
			lesePlatte(buf, platte(p)).then((s) => { druckPlatte(id, s); if (s.pausen.length) console.log(t('Druck {0}: Pause in Schicht {1}', id, s.pausen.join(', '))); }).catch(() => console.error(t('Druck {0}: G-Code nicht lesbar', id)));
			const { fil, min, bild } = werteDruck(buf, platte(p));
			if (!fil.length) throw new Error(t('keine Gewichte in der Datei'));
			druckFilamente(id, fil, zuordnung);
			try { merkeBild(id, bild, min); } catch { /* Bild ist Beiwerk */ }
			console.log(t('Druck {0}: {1}', id, fil.map((f) => t('{0} g aus {1}', f.g, zuordnung[f.index] ?? '?')).join(', ')));
			return;
		} catch (e) {
			// Nie die Adresse loggen, sie enthält eine Zugangsberechtigung.
			console.error(t('Druck {0}, Versuch {1}: {2}', id, versuch, e instanceof Error ? e.message.replace(/https?:\S+/g, '[Adresse]') : t('Fehler')));
			if (buf) break; // Die Datei ist da, aber unlesbar: Neu laden hilft nicht.
			await new Promise((r) => setTimeout(r, versuch * 10_000));
		}
	}
	druckHinweis(id, t('Die Druckdatei ließ sich nicht laden, deshalb fehlen die Grammzahlen.'));
}

// Beim Einschalten meldet das AMS Fächer kurz als leer. Erst übernehmen, was 20 s unverändert bleibt.
let letzte = '', seit = 0, uebernommen = '';
function merkeSlots(s: SlotStand[]) {
	const k = JSON.stringify(s);
	if (k !== letzte) { letzte = k; seit = Date.now(); }
	if (k !== uebernommen && Date.now() - seit >= 20_000) { slotsMelden(s); uebernommen = k; }
}

/** Verständlicher Grund, warum die Verbindung nicht klappt. */
export function grund(e: Error & { code?: string | number }): string {
	if (e.code === 4 || e.code === 5 || /not authorized|bad user/i.test(e.message)) return t('Der Zugangscode stimmt nicht.');
	if (e.message === FALSCH) return t('Unter dieser Adresse antwortet ein Drucker mit einer anderen Seriennummer.');
	if (/certificate|self.signed|issuer/i.test(e.message)) return t('Das Gerät unter dieser Adresse weist sich nicht als Bambu-Drucker aus.');
	return t('Unter dieser Adresse antwortet kein Drucker. Ist er an und im selben Netz?');
}
const FALSCH = 'falsche Seriennummer';

let trenne: (() => void) | null = null;
/** Verbindet neu, zum Beispiel nach geänderten Einstellungen. */
export function verbinde() {
	trenne?.(); trenne = null;
	const { ip, sn, code } = zugang();
	Object.assign(stand, { eingerichtet: !!(ip && sn && code), verbunden: false, problem: '', zustand: '', werte: null, fehler: [] });
	if (!stand.eingerichtet) return void console.log(t('Kein Drucker eingerichtet.'));
	const c = mqtt.connect({
		protocol: 'mqtts', host: ip, port: 8883, username: 'bblp', password: code, reconnectPeriod: 20_000, connectTimeout: 10_000,
		ca: fs.readFileSync(path.join(APP, 'certs/bambu-ca.pem')),
		allowPartialTrustChain: true,
		// Der Ausweis des Druckers trägt die Seriennummer statt einer Adresse.
		checkServerIdentity: (_h: string, z: { subject: { CN: string | string[] } }) => (z.subject.CN === sn ? undefined : new Error(FALSCH))
	} as unknown as mqtt.IClientOptions);
	const frage = () => c.connected && c.publish(`device/${sn}/request`, JSON.stringify({ pushing: { sequence_id: '0', command: 'pushall' } }));
	let status: Record<string, any> = {}, fehler = '';
	c.on('connect', () => {
		status = {}; fehler = '';
		c.subscribe(`device/${sn}/report`, (e) => { if (e) return console.error(t('Drucker: Abo abgelehnt')); stand.verbunden = true; stand.problem = ''; console.log(t('Drucker verbunden')); frage(); });
	});
	c.on('close', () => { if (stand.verbunden) console.log(t('Drucker getrennt')); stand.verbunden = false; stand.zustand = ''; stand.werte = null; stand.fehler = []; letzte = ''; });
	c.on('error', (e) => { stand.problem = grund(e); if (e.message !== fehler) console.error(t('Drucker:'), (fehler = e.message)); });
	c.on('offline', () => { stand.problem ||= grund(new Error('offline')); });
	c.on('message', (_t, roh) => {
		try {
			const p = JSON.parse(roh.toString()).print;
			if (!p) return;
			if (p.command === 'project_file') {
				if (String(p.result ?? 'SUCCESS').toUpperCase() === 'SUCCESS') auftrag(p).catch((e) => console.error(t('Auftrag:'), e instanceof Error ? e.name : t('Fehler')));
				return;
			}
			if (p.command !== 'push_status') return;
			Object.assign(status, p);
			stand.zustand = String(status.gcode_state ?? '');
			stand.restMin = Number(status.mc_remaining_time) || 0;
			stand.schicht = Number(status.layer_num) || 0; stand.schichten = Number(status.total_layer_num) || 0;
			stand.stufe = status.stg_cur === undefined ? null : Number(status.stg_cur);
			stand.werte = leseWerte(status); stand.fehler = leseFehler(status);
			messen(stand.werte, stand.zustand === 'RUNNING');
			const s = p.ams ? leseSlots(p) : null;
			if (s?.length) merkeSlots(s);
			if (p.gcode_state !== undefined || p.mc_percent !== undefined) { const e = druckStand(status); if (e) { if (e.ende === 'fertig') gedruckt(e.name); void endeMelden(e.ende, e.name); } }
			ergaenzen(status).catch((e) => console.error(t('Ergänzen:'), e instanceof Error ? e.message : t('Fehler')));
			void pauseMelden(pause(), laufenderDruck()?.name ?? '');
		} catch (e) {
			console.error(t('Drucker-Meldung:'), e instanceof Error ? e.message : 'unlesbar');
		}
	});
	const takt = setInterval(frage, 10 * 60_000);
	trenne = () => { clearInterval(takt); c.end(true); };
}
process.once('sveltekit:shutdown', () => trenne?.());
