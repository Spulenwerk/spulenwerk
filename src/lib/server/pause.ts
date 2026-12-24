/** Pausen im Druck: geplante stehen in der Druckdatei, laufende meldet der Drucker. */
import { Unzip, UnzipInflate } from 'fflate';
import { GcodeLeser, type Platte } from './gcode.ts';
import { t } from '../sprache.ts';

const STUECK = 512 * 1024;
/** G-Code einer Platte aus der Druckdatei. Die Pausen fügt Bambu Studio vor der jeweiligen Schicht ein. */
export async function lesePlatte(buf: Uint8Array, plattenNr: number): Promise<Platte> {
	const l = new GcodeLeser();
	let fehler: Error | null = null;
	const zip = new Unzip((f) => {
		if (f.name !== `Metadata/plate_${plattenNr}.gcode`) return;
		f.ondata = (e, teil) => { if (e) fehler = e; else l.stueck(teil); };
		f.start();
	});
	zip.register(UnzipInflate);
	for (let i = 0; i < buf.length && !fehler; i += STUECK) {
		zip.push(buf.subarray(i, i + STUECK), i + STUECK >= buf.length);
		await new Promise((r) => setImmediate(r)); // die Webseite soll dabei weiter antworten
	}
	if (fehler) throw fehler;
	return l.fertig();
}

// Gründe aus Bambu Studio (get_stage_string), soweit sie den Druck anhalten.
export const GRUND: Record<number, string> = {
	6: 'Das Filament ist leer', 17: 'Die Haube am Druckkopf ist ab', 20: 'Problem mit der Düsentemperatur', 21: 'Problem mit der Betttemperatur',
	23: 'Der Drucker hat Schritte verloren', 26: 'Das AMS ist nicht verbunden', 27: 'Der Lüfter am Druckkopf läuft zu langsam',
	28: 'Problem mit der Kammertemperatur', 32: 'Die Düse ist verklumpt', 33: 'Problem mit dem Filamentschneider', 34: 'Fehler in der ersten Schicht', 35: 'Die Düse ist verstopft'
};
const VOM_NUTZER = 16, IM_GCODE = [5, 30];

/** art: kommt = steht noch bevor, einlegen = geplante Pause, halt = ungeplant, selbst = am Drucker oder in der App pausiert. */
export type Pause = { id: string; art: 'kommt' | 'einlegen' | 'halt' | 'selbst'; zeile: string; titel: string; text: string };
type Lage = { zustand: string; schicht: number; stufe: number | null };

export function pauseLage(druck: { id: number; name: string; pausen: string } | null, l: Lage): Pause | null {
	if (!druck) return null;
	const geplant = druck.pausen.split(',').map(Number).filter((n) => n > 0);
	const nfc = /nfc|ntag/i.test(druck.name);
	const p = (art: Pause['art'], titel: string, text: string, zeile = titel, schicht = l.schicht): Pause => ({ id: `${druck.id}-${schicht}-${art}`, art, zeile, titel, text });
	if (l.zustand === 'PAUSE') {
		const grund = l.stufe === null ? undefined : GRUND[l.stufe];
		if (l.stufe === VOM_NUTZER) return p('selbst', t('Druck ist pausiert'), '');
		if (grund) return p('halt', t('Druck angehalten'), t('{0}. Schau am Drucker nach.', t(grund)));
		if (geplant.includes(l.schicht) || IM_GCODE.includes(l.stufe ?? -1))
			return nfc
				? p('einlegen', t('Jetzt NFC-Tag einlegen'), t('Flach in die Vertiefung kleben, dann am Drucker auf Fortsetzen tippen.'))
				: p('einlegen', t('Geplante Pause'), t('Teil oder NFC-Tag einlegen, dann am Drucker auf Fortsetzen tippen.'));
		return p('halt', t('Druck angehalten'), t('Den Grund zeigt der Drucker.'));
	}
	// Beim Vorbereiten meldet der Drucker noch die letzte Schicht des vorigen Drucks.
	const jetzt = l.zustand === 'RUNNING' ? l.schicht : 0;
	const n = geplant.find((x) => x > jetzt);
	if (!n || !l.zustand) return null;
	const noch = n - jetzt;
	return p('kommt', nfc ? t('NFC-Tag einlegen in Schicht {0}', n) : t('Geplante Pause in Schicht {0}', n), noch === 1 ? t('noch 1 Schicht') : t('noch {0} Schichten', noch), t('{0} in Schicht {1}, noch {2}', nfc ? t('NFC-Tag') : t('Pause'), n, noch), n);
}
