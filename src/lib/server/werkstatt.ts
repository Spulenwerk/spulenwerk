/** Slots und Drucke: was steckt wo, was wurde verdruckt, was ist abzubuchen. */
import { db, verbrauche } from './db.ts';
import { verdruckt, type Druck, type DruckFilament, type Slot } from '../typen.ts';
import type { Filament, SlotStand } from './bambu.ts';
import { t } from '../sprache.ts';

const now = () => new Date().toISOString();

// ---------- Slots ----------
export const slots = () => db.prepare('SELECT * FROM slots ORDER BY slot').all() as Slot[];
const slot = (s: string) => db.prepare('SELECT * FROM slots WHERE slot = ?').get(s) as Slot | undefined;
const belege = (s: string, id: number | null) => {
	if (id !== null) db.prepare('UPDATE slots SET vorige_id = spool_id, spool_id = NULL WHERE spool_id = ? AND slot <> ?').run(id, s);
	db.prepare('UPDATE slots SET vorige_id = COALESCE(spool_id, vorige_id), spool_id = ? WHERE slot = ?').run(id, s);
};

/** Meldung des Druckers übernehmen. Chip gewinnt; ohne Chip gilt die Zuordnung, bis sich sichtbar etwas ändert. */
export const slotsMelden = db.transaction((neu: SlotStand[]) => {
	for (const roh of neu) {
		let n = roh;
		db.prepare('UPDATE slots SET sorte = ?, prozent = ?, gewicht = ? WHERE slot = ?').run(n.sorte ?? '', n.prozent ?? null, n.gewicht ?? null, n.slot);
		const alt = slot(n.slot);
		// Manchmal meldet das AMS ein Fach als belegt, aber ohne Material und Farbe. Das ist kein Spulenwechsel: letzte Angaben behalten.
		if (alt && !alt.leer && !alt.uuid && !n.leer && !n.uuid && !n.typ) n = { ...n, typ: alt.typ, farbe: alt.farbe };
		if (alt && alt.uuid === n.uuid && alt.typ === n.typ && alt.farbe === n.farbe && !!alt.leer === n.leer) continue;
		db.prepare(
			`INSERT INTO slots (slot, typ, farbe, uuid, leer, sorte, prozent, gewicht) VALUES (@slot, @typ, @farbe, @uuid, @leer, @sorte, @prozent, @gewicht)
			 ON CONFLICT (slot) DO UPDATE SET typ = @typ, farbe = @farbe, uuid = @uuid, leer = @leer`
		).run({ sorte: '', prozent: null, gewicht: null, ...n, leer: n.leer ? 1 : 0 });
		if (n.uuid) {
			const s = db.prepare('SELECT id FROM spools WHERE tray_uuid = ? AND archived_at IS NULL').get(n.uuid) as { id: number } | undefined;
			if (s) belege(n.slot, s.id);
			else if (alt?.uuid !== n.uuid) belege(n.slot, null);
		} else if (n.leer || alt?.uuid) belege(n.slot, null);
		// Typ oder Farbe am Drucker umgestellt, nachdem schon etwas eingestellt war: andere Spule.
		else if (alt && !alt.leer && alt.typ && (alt.typ !== n.typ || alt.farbe !== n.farbe)) belege(n.slot, null);
	}
});

/** Nutzer sagt: diese Spule steckt hier (null = keine). Merkt sich bei Bambu-Spulen den Chip. */
export const zuordnen = db.transaction((s: string, id: number | null): boolean => {
	if (id !== null && !db.prepare('SELECT 1 FROM spools WHERE id = ? AND archived_at IS NULL').get(id)) return false;
	if (s === 'ext') db.prepare("INSERT OR IGNORE INTO slots (slot) VALUES ('ext')").run();
	const da = slot(s);
	if (!da) return false;
	belege(s, id);
	if (da.uuid) {
		db.prepare('UPDATE spools SET tray_uuid = NULL WHERE tray_uuid = ?').run(da.uuid);
		if (id !== null) db.prepare('UPDATE spools SET tray_uuid = ? WHERE id = ?').run(da.uuid, id);
	}
	// Läuft gerade ein Druck aus diesem Slot, gehört er zu dieser Spule.
	if (id !== null)
		db.prepare(
			`UPDATE print_filaments SET spool_id = ? WHERE slot = ? AND spool_id IS NULL AND erledigt IS NULL
			 AND print_id IN (SELECT id FROM prints WHERE status = 'laeuft')`
		).run(id, s);
	return true;
});
export const slotVon = (id: number) => (db.prepare('SELECT slot FROM slots WHERE spool_id = ?').get(id) as { slot: string } | undefined)?.slot ?? null;

// ---------- Drucke ----------
type Zeile = Omit<Druck, 'filamente'> & { job: string; aktiv: number };
const laufend = () => db.prepare("SELECT * FROM prints WHERE status = 'laeuft' ORDER BY id DESC LIMIT 1").get() as Zeile | undefined;
const filamente = (id: number) =>
	db.prepare('SELECT id, slot, typ, farbe, g, spool_id, erledigt FROM print_filaments WHERE print_id = ? ORDER BY id').all(id) as DruckFilament[];
const mit = (z: Zeile): Druck => ({ ...z, filamente: filamente(z.id) });

export const drucke = (limit = 15) => (db.prepare('SELECT * FROM prints ORDER BY id DESC LIMIT ?').all(limit) as Zeile[]).map(mit);
export const druckNr = (id: number) => { const z = db.prepare('SELECT * FROM prints WHERE id = ?').get(id) as Zeile | undefined; return z ? mit(z) : null; };
export const laufenderDruck = () => { const z = laufend(); return z ? mit(z) : null; };
/** Beendete Drucke, bei denen noch eine Spule fehlt. */
export const offeneDrucke = () =>
	(db.prepare(
		`SELECT * FROM prints p WHERE status <> 'laeuft' AND EXISTS
		 (SELECT 1 FROM print_filaments f WHERE f.print_id = p.id AND f.erledigt IS NULL) ORDER BY id DESC LIMIT 30`
	).all() as Zeile[]).map(mit);

const jobNr = (p: Record<string, unknown>) => { const t = String(p.task_id ?? ''); return t && t !== '0' ? t : null; };

/** Druckauftrag kam an. Gibt die Nummer zurück, wenn es ein neuer ist. */
export const druckBeginnt = db.transaction((p: Record<string, unknown>, hinweis = ''): number | null => {
	const l = laufend(), nr = jobNr(p);
	const name = String(p.subtask_name ?? '').slice(0, 120) || t('Ohne Namen');
	if (nr && db.prepare('SELECT 1 FROM prints WHERE job = ?').get(nr)) return null;
	// Aufträge ohne Nummer (LAN): doppelte Meldung binnen einer Minute ist derselbe.
	if (!nr && l && !l.aktiv && l.name === name && Date.now() - Date.parse(l.started_at) < 60_000) return null;
	if (l) beenden(l, l.prozent >= 98 ? 'fertig' : 'abgebrochen');
	return Number(db.prepare("INSERT INTO prints (job, name, status, hinweis, started_at) VALUES (?, ?, 'laeuft', ?, ?)")
		.run(nr ?? `lan-${Date.now()}`, name, hinweis, now()).lastInsertRowid);
});

export const druckFilamente = db.transaction((id: number, fil: Filament[], zuordnung: (string | null)[]) => {
	for (const f of fil) {
		const s = zuordnung[f.index] ?? '';
		const spool = s ? (slot(s)?.spool_id ?? null) : null;
		db.prepare('INSERT INTO print_filaments (print_id, slot, typ, farbe, g, spool_id) VALUES (?, ?, ?, ?, ?, ?)').run(id, s, f.typ, f.farbe, f.g, spool);
	}
	const z = db.prepare('SELECT * FROM prints WHERE id = ?').get(id) as Zeile;
	if (z.status !== 'laeuft') buchen(id);
});
export const druckDatei = (id: number, hash: string) => db.prepare('UPDATE prints SET datei = ? WHERE id = ?').run(hash, id);
/** pausen: Schichten mit geplanter Pause, mit Komma getrennt. */
export const druckPlatte = (id: number, p: { pausen: number[]; schichten: number }) => db.prepare('UPDATE prints SET pausen = ?, schichten = ? WHERE id = ?').run(p.pausen.join(','), p.schichten || null, id);
export const druckHinweis = (id: number, text: string) => db.prepare('UPDATE prints SET hinweis = ? WHERE id = ?').run(text, id);

/** Statusmeldung des Druckers verarbeiten. */
export const druckStand = db.transaction((p: Record<string, unknown>): { ende: 'fertig' | 'abgebrochen'; name: string } | void => {
	const st = String(p.gcode_state ?? ''), nr = jobNr(p);
	let l = laufend();
	const laeuft = st === 'RUNNING' || st === 'PAUSE';
	if (laeuft && nr && l?.job !== nr && !l?.job.startsWith('lan-')) {
		druckBeginnt(p, t('Der Druckstart wurde verpasst, deshalb fehlen die Grammzahlen.'));
		l = laufend();
	}
	if (!l || (nr && l.job !== nr && !l.job.startsWith('lan-'))) return;
	if (laeuft || st === 'PREPARE') {
		const prozent = laeuft ? Math.min(100, Math.max(0, Number(p.mc_percent) || 0)) : 0;
		if (!l.aktiv || prozent !== l.prozent) db.prepare('UPDATE prints SET aktiv = 1, prozent = ? WHERE id = ?').run(prozent, l.id);
	} else if (l.aktiv) {
		// Endzustände zählen erst, wenn der Druck wirklich lief; davor stammen sie vom vorigen.
		if (st === 'FINISH') { beenden(l, 'fertig'); return { ende: 'fertig', name: l.name }; }
		else if (st === 'FAILED') { beenden(l, 'abgebrochen'); return { ende: 'abgebrochen', name: l.name }; }
		else if (st === 'IDLE') beenden(l, l.prozent >= 98 ? 'fertig' : 'abgebrochen');
	}
});

function beenden(l: Zeile, status: 'fertig' | 'abgebrochen') {
	if (!l.aktiv) return void db.prepare('DELETE FROM prints WHERE id = ?').run(l.id);
	db.prepare('UPDATE prints SET status = ?, prozent = ?, ended_at = ? WHERE id = ?').run(status, status === 'fertig' ? 100 : l.prozent, now(), l.id);
	buchen(l.id);
}

function buchen(id: number) {
	const z = db.prepare('SELECT * FROM prints WHERE id = ?').get(id) as Zeile;
	for (const f of filamente(id)) {
		if (f.erledigt) continue;
		const g = verdruckt(z, f.g);
		let wie: DruckFilament['erledigt'] = null;
		if (g < 0.05) wie = 'ignoriert';
		else if (f.spool_id !== null) {
			const a = db.prepare('SELECT at FROM events WHERE spool_id = ? AND set_g IS NOT NULL ORDER BY id DESC LIMIT 1').get(f.spool_id) as { at: string } | undefined;
			// Nach dem Druck gewogen oder erfasst: der Wert enthält den Druck schon.
			if (a && z.ended_at && a.at > z.ended_at) wie = 'gewogen';
			else {
				verbrauche(f.spool_id, Math.round(g * 100) / 100, t('Druck „{0}“{1}', z.name, z.status === 'abgebrochen' ? t(' (bei {0} % abgebrochen, geschätzt)', z.prozent) : ''));
				wie = 'gebucht';
			}
		}
		if (wie) db.prepare('UPDATE print_filaments SET erledigt = ? WHERE id = ?').run(wie, f.id);
	}
}

/** Offenen Posten nachträglich einer Spule zuschlagen oder (null) fallen lassen. */
export const nachbuchen = db.transaction((filId: number, spoolId: number | null): DruckFilament['erledigt'] => {
	const f = db.prepare(
		`SELECT f.print_id FROM print_filaments f JOIN prints p ON p.id = f.print_id WHERE f.id = ? AND f.erledigt IS NULL AND p.status <> 'laeuft'`
	).get(filId) as { print_id: number } | undefined;
	if (!f) return null;
	if (spoolId === null) db.prepare("UPDATE print_filaments SET erledigt = 'ignoriert' WHERE id = ?").run(filId);
	else {
		if (!db.prepare('SELECT 1 FROM spools WHERE id = ?').get(spoolId)) return null;
		db.prepare('UPDATE print_filaments SET spool_id = ? WHERE id = ?').run(spoolId, filId);
		buchen(f.print_id);
	}
	return filamente(f.print_id).find((x) => x.id === filId)!.erledigt;
});
