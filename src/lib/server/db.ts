import { randomInt } from 'node:crypto';
import Database from 'better-sqlite3';
import { DB } from './pfade.ts';
import type { Buchung, Spule } from '#lib/typen.ts';

export const db = new Database(DB);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Jeder Eintrag ist ein Schritt; user_version merkt sich, wie weit die Datenbank ist.
const MIGRATIONEN = [
	`CREATE TABLE spools (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		code TEXT NOT NULL UNIQUE,
		catalog_id TEXT,
		brand TEXT NOT NULL,
		material TEXT NOT NULL,
		line TEXT NOT NULL,
		color TEXT NOT NULL,
		hexes TEXT NOT NULL,
		net_g INTEGER NOT NULL,
		tare_g INTEGER,
		location TEXT NOT NULL DEFAULT '',
		price_cents INTEGER,
		note TEXT NOT NULL DEFAULT '',
		created_at TEXT NOT NULL,
		archived_at TEXT
	);
	CREATE TABLE events (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		spool_id INTEGER NOT NULL REFERENCES spools(id) ON DELETE CASCADE,
		kind TEXT NOT NULL CHECK (kind IN ('voll','gewogen','geschaetzt','verbrauch')),
		set_g REAL,
		delta_g REAL,
		note TEXT NOT NULL DEFAULT '',
		at TEXT NOT NULL,
		CHECK ((set_g IS NULL) <> (delta_g IS NULL))
	);
	CREATE INDEX events_spool ON events(spool_id, id);`,
	// Etappe 2: Drucker. slot ist "<ams>-<fach>" oder "ext".
	`ALTER TABLE spools ADD COLUMN tray_uuid TEXT;
	CREATE UNIQUE INDEX spools_uuid ON spools(tray_uuid) WHERE tray_uuid IS NOT NULL;
	CREATE TABLE slots (
		slot TEXT PRIMARY KEY,
		spool_id INTEGER UNIQUE REFERENCES spools(id) ON DELETE SET NULL,
		vorige_id INTEGER REFERENCES spools(id) ON DELETE SET NULL,
		typ TEXT NOT NULL DEFAULT '',
		farbe TEXT NOT NULL DEFAULT '',
		uuid TEXT,
		leer INTEGER NOT NULL DEFAULT 0
	);
	CREATE TABLE prints (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		job TEXT NOT NULL UNIQUE,
		name TEXT NOT NULL,
		status TEXT NOT NULL CHECK (status IN ('laeuft','fertig','abgebrochen')),
		aktiv INTEGER NOT NULL DEFAULT 0,
		prozent INTEGER NOT NULL DEFAULT 0,
		hinweis TEXT NOT NULL DEFAULT '',
		started_at TEXT NOT NULL,
		ended_at TEXT
	);
	CREATE TABLE print_filaments (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		print_id INTEGER NOT NULL REFERENCES prints(id) ON DELETE CASCADE,
		slot TEXT NOT NULL,
		typ TEXT NOT NULL,
		farbe TEXT NOT NULL,
		g REAL NOT NULL,
		spool_id INTEGER REFERENCES spools(id) ON DELETE SET NULL,
		erledigt TEXT CHECK (erledigt IN ('gebucht','gewogen','ignoriert'))
	);
	CREATE INDEX print_filaments_print ON print_filaments(print_id);`,
	// Selbst gelernte Barcodes und genauere Chip-Angaben je Slot.
	`CREATE TABLE barcodes (code TEXT PRIMARY KEY, angaben TEXT NOT NULL);
	ALTER TABLE slots ADD COLUMN sorte TEXT NOT NULL DEFAULT '';
	ALTER TABLE slots ADD COLUMN prozent INTEGER;
	ALTER TABLE slots ADD COLUMN gewicht INTEGER;`,
	// Druckverlauf, Messwerte, Wartung.
	`ALTER TABLE prints ADD COLUMN plan_min INTEGER;
	CREATE TABLE print_images (print_id INTEGER PRIMARY KEY REFERENCES prints(id) ON DELETE CASCADE, png BLOB NOT NULL);
	CREATE TABLE messwerte (at INTEGER PRIMARY KEY, duese REAL, bett REAL, kammer REAL, feuchte REAL, ams_temp REAL);
	CREATE TABLE wartung (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		name TEXT NOT NULL, stunden INTEGER, tage INTEGER,
		erledigt_at TEXT NOT NULL, erledigt_h REAL NOT NULL DEFAULT 0
	);
	CREATE TABLE einstellungen (name TEXT PRIMARY KEY, wert TEXT NOT NULL);
	INSERT INTO wartung (name, stunden, tage, erledigt_at) VALUES
		('Druckplatte abwaschen', 40, 30, strftime('%Y-%m-%dT%H:%M:%fZ','now')),
		('Spindeln reinigen und fetten', 300, 120, strftime('%Y-%m-%dT%H:%M:%fZ','now')),
		('Führungen reinigen und ölen', 300, 120, strftime('%Y-%m-%dT%H:%M:%fZ','now')),
		('Düse prüfen', 400, NULL, strftime('%Y-%m-%dT%H:%M:%fZ','now')),
		('Luftfilter prüfen', 400, 180, strftime('%Y-%m-%dT%H:%M:%fZ','now'));`,
	// Figuren: Kalkulation, Bestand, Verkäufe.
	`CREATE TABLE figuren (
		id INTEGER PRIMARY KEY AUTOINCREMENT, nummer TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, preis_cents INTEGER,
		plan_g REAL, plan_min REAL, arbeit_min REAL NOT NULL DEFAULT 0, extra_cents INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
	);
	CREATE TABLE figur_drucke (
		print_id INTEGER PRIMARY KEY REFERENCES prints(id) ON DELETE CASCADE,
		figur_id INTEGER NOT NULL REFERENCES figuren(id) ON DELETE CASCADE,
		stueck INTEGER NOT NULL, gut INTEGER NOT NULL
	);
	CREATE TABLE figur_bewegungen (
		id INTEGER PRIMARY KEY AUTOINCREMENT, figur_id INTEGER NOT NULL REFERENCES figuren(id) ON DELETE CASCADE,
		art TEXT NOT NULL, stueck INTEGER NOT NULL, erloes_cents INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL
	);`,
	// Druckdateien (nach Inhalt abgelegt), Projekte aus Bambu Studio, Render-Aufträge für Blender.
	`CREATE TABLE dateien (hash TEXT PRIMARY KEY, groesse INTEGER NOT NULL, created_at TEXT NOT NULL);
	ALTER TABLE prints ADD COLUMN datei TEXT REFERENCES dateien(hash) ON DELETE SET NULL;
	CREATE TABLE projekte (
		id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, pfad TEXT UNIQUE, hash TEXT NOT NULL REFERENCES dateien(hash),
		quelle TEXT NOT NULL CHECK (quelle IN ('studio','upload')), plan_g REAL, plan_min REAL, bild BLOB,
		geaendert_at TEXT NOT NULL, created_at TEXT NOT NULL
	);
	CREATE TABLE renders (
		id INTEGER PRIMARY KEY AUTOINCREMENT, titel TEXT NOT NULL, hash TEXT REFERENCES dateien(hash) ON DELETE SET NULL,
		ansicht TEXT NOT NULL, stil TEXT NOT NULL, farbe TEXT NOT NULL,
		status TEXT NOT NULL CHECK (status IN ('offen','laeuft','fertig','fehler')), fehler TEXT NOT NULL DEFAULT '', png BLOB,
		created_at TEXT NOT NULL, started_at TEXT, ended_at TEXT
	);`,
	// Schichten mit geplanter Pause.
	`ALTER TABLE prints ADD COLUMN pausen TEXT NOT NULL DEFAULT '';`,
	// Zentrale: geslicte Platten vom PC, Warteschlange, gemessener Strom.
	`ALTER TABLE prints ADD COLUMN schichten INTEGER;
	ALTER TABLE prints ADD COLUMN kwh REAL;
	CREATE TABLE slices (
		id INTEGER PRIMARY KEY AUTOINCREMENT, hash TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
		schichten INTEGER NOT NULL, pausen TEXT NOT NULL DEFAULT '', plan_min INTEGER, filamente TEXT NOT NULL, at TEXT NOT NULL
	);
	CREATE TABLE warteschlange (
		id INTEGER PRIMARY KEY AUTOINCREMENT, projekt_id INTEGER NOT NULL UNIQUE REFERENCES projekte(id) ON DELETE CASCADE,
		filamente TEXT NOT NULL, created_at TEXT NOT NULL
	);`,
	// Verkauf: Lizenz der Modelle, Bestellungen aus dem Shop.
	`ALTER TABLE projekte ADD COLUMN lizenz TEXT;
	ALTER TABLE projekte ADD COLUMN designer TEXT NOT NULL DEFAULT '';
	ALTER TABLE projekte ADD COLUMN erlaubnis INTEGER NOT NULL DEFAULT 0;
	CREATE TABLE shop_posten (id TEXT PRIMARY KEY, daten TEXT NOT NULL, gedruckt INTEGER NOT NULL DEFAULT 0, seit TEXT NOT NULL);`,
	// Anmeldung im Browser. Gespeichert wird nur die Prüfsumme des Sitzungsschlüssels.
	`CREATE TABLE sitzungen (hash TEXT PRIMARY KEY, created_at INTEGER NOT NULL, gesehen_at INTEGER NOT NULL);
	DROP TABLE renders; DROP TABLE shop_posten;`,
	// Gekoppelte Spulenstationen. Auch hier nur die Prüfsumme des Schlüssels.
	`CREATE TABLE stationen (id INTEGER PRIMARY KEY AUTOINCREMENT, hash TEXT NOT NULL UNIQUE, version TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, gesehen_at INTEGER NOT NULL);`
];
const stand = db.pragma('user_version', { simple: true }) as number;
if (stand > MIGRATIONEN.length) throw new Error('Die Datenbank stammt aus einer neueren Version von Spulenwerk. / This database was created by a newer version of Spulenwerk.');
// Vor jeder Umstellung eine Kopie daneben legen, falls etwas schiefgeht.
if (stand && stand < MIGRATIONEN.length && DB !== ':memory:') db.prepare('VACUUM INTO ?').run(`${DB}.v${stand}-${Date.now()}`);
for (let v = stand; v < MIGRATIONEN.length; v++) {
	db.transaction(() => {
		db.exec(MIGRATIONEN[v]);
		db.pragma(`user_version = ${v + 1}`);
	})();
}

const now = () => new Date().toISOString();
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // ohne 0/O, 1/I/L
const neuerCode = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

// Rest = letzter Ankerwert (voll/gewogen/geschätzt) + alle Verbräuche danach
const SELECT = `
	SELECT s.id, s.code, s.brand, s.material, s.line, s.color, s.hexes, s.net_g, s.tare_g, s.location,
		s.price_cents, s.note, s.created_at, s.archived_at, a.kind AS basis,
		MAX(0, ROUND(a.set_g + COALESCE((SELECT SUM(u.delta_g) FROM events u
			WHERE u.spool_id = s.id AND u.id > a.id), 0))) AS rest
	FROM spools s
	JOIN events a ON a.id = (SELECT MAX(id) FROM events WHERE spool_id = s.id AND set_g IS NOT NULL)`;

type Row = Omit<Spule, 'hexes'> & { hexes: string };
const aus = (r: Row): Spule => ({ ...r, hexes: JSON.parse(r.hexes) });

export const alleSpulen = (): Spule[] => (db.prepare(`${SELECT} ORDER BY s.id DESC`).all() as Row[]).map(aus);
export function spule(code: string): Spule | null {
	const r = db.prepare(`${SELECT} WHERE s.code = ?`).get(code.toUpperCase()) as Row | undefined;
	return r ? aus(r) : null;
}
export const buchungen = (id: number) =>
	db.prepare('SELECT id, kind, set_g, delta_g, note, at FROM events WHERE spool_id = ? ORDER BY id DESC').all(id) as Buchung[];

export type NeueSpule = {
	catalog_id: string | null;
	brand: string;
	material: string;
	line: string;
	color: string;
	hexes: string[];
	net_g: number;
	tare_g: number | null;
	location: string;
	price_cents: number | null;
};

export const anlegen = db.transaction((n: NeueSpule, start: { kind: Spule['basis']; g: number }, anzahl = 1): string[] => {
	const codes: string[] = [];
	const frei = db.prepare('SELECT 1 FROM spools WHERE code = ?');
	for (let i = 0; i < anzahl; i++) {
		let code = neuerCode();
		while (frei.get(code)) code = neuerCode();
		const { lastInsertRowid } = db
			.prepare(
				`INSERT INTO spools (code, catalog_id, brand, material, line, color, hexes, net_g, tare_g, location, price_cents, created_at)
				 VALUES (@code, @catalog_id, @brand, @material, @line, @color, @hexes, @net_g, @tare_g, @location, @price_cents, @at)`
			)
			.run({ ...n, code, hexes: JSON.stringify(n.hexes), at: now() });
		db.prepare('INSERT INTO events (spool_id, kind, set_g, at) VALUES (?, ?, ?, ?)').run(lastInsertRowid, start.kind, start.g, now());
		codes.push(code);
	}
	return codes;
});

export const setzeRest = (id: number, kind: Spule['basis'], g: number) =>
	db.prepare('INSERT INTO events (spool_id, kind, set_g, at) VALUES (?, ?, ?, ?)').run(id, kind, g, now());

export const verbrauche = (id: number, g: number, note: string) =>
	db.prepare("INSERT INTO events (spool_id, kind, delta_g, note, at) VALUES (?, 'verbrauch', ?, ?, ?)").run(id, -g, note, now());

/** Letzte Buchung zurücknehmen. Der erste Eintrag (Startwert) bleibt immer stehen. */
export const rueckgaengig = (id: number) =>
	db.prepare(
		`DELETE FROM events WHERE id = (SELECT MAX(id) FROM events WHERE spool_id = @id)
		 AND id <> (SELECT MIN(id) FROM events WHERE spool_id = @id)`
	).run({ id }).changes > 0;

export const aendern = (
	id: number,
	d: Pick<Spule, 'color' | 'hexes' | 'net_g' | 'tare_g' | 'location' | 'price_cents' | 'note'>
) =>
	db.prepare(
		`UPDATE spools SET color=@color, hexes=@hexes, net_g=@net_g, tare_g=@tare_g, location=@location,
		 price_cents=@price_cents, note=@note WHERE id=@id`
	).run({ ...d, hexes: JSON.stringify(d.hexes), id });

export const archivieren = db.transaction((id: number, leer: boolean) => {
	db.prepare('UPDATE spools SET archived_at = ? WHERE id = ?').run(leer ? now() : null, id);
	if (leer) {
		db.prepare('UPDATE slots SET spool_id = NULL WHERE spool_id = ?').run(id);
		db.prepare('UPDATE slots SET vorige_id = NULL WHERE vorige_id = ?').run(id);
	}
});
export const loeschen = (code: string) => db.prepare('DELETE FROM spools WHERE code = ?').run(code).changes > 0;

export const lagerorte = () =>
	(db.prepare("SELECT DISTINCT location FROM spools WHERE location <> '' ORDER BY location").all() as { location: string }[]).map((r) => r.location);
/** Meistgenutzte Marken zuerst, für die Schnellwahl. */
export const eigeneMarken = () =>
	(db.prepare('SELECT brand FROM spools GROUP BY brand ORDER BY COUNT(*) DESC LIMIT 6').all() as { brand: string }[]).map((r) => r.brand);
export const abzug = () => ({
	erstellt: now(),
	spools: db.prepare('SELECT * FROM spools ORDER BY id').all(),
	events: db.prepare('SELECT * FROM events ORDER BY id').all(),
	barcodes: db.prepare('SELECT * FROM barcodes ORDER BY code').all(),
	wartung: db.prepare('SELECT * FROM wartung ORDER BY id').all(),
	// Ohne Passwort, Zugangscode und Schlüssel: Die Datei soll man weitergeben können.
	einstellungen: db.prepare("SELECT * FROM einstellungen WHERE name NOT IN ('passwort','drucker_code','drucker_sn','drucker_ip','openai_key','meldung_url','studio_marken')").all(),
	slots: db.prepare('SELECT * FROM slots ORDER BY slot').all(),
	prints: db.prepare('SELECT * FROM prints ORDER BY id').all(),
	print_filaments: db.prepare('SELECT * FROM print_filaments ORDER BY id').all(),
	figuren: db.prepare('SELECT * FROM figuren ORDER BY id').all(),
	warteschlange: db.prepare('SELECT * FROM warteschlange ORDER BY id').all(),
	figur_drucke: db.prepare('SELECT * FROM figur_drucke ORDER BY print_id').all(),
	figur_bewegungen: db.prepare('SELECT * FROM figur_bewegungen ORDER BY id').all()
});
