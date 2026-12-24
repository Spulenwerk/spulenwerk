/** Lizenz und Designer aus dem Kopf der 3MF. MakerWorld und Bambu Studio tragen beides dort ein. */
import { Unzip, UnzipInflate } from 'fflate';
import { t } from '../sprache.ts';

const KOPF_MAX = 1_000_000, STUECK = 64 * 1024;
const klar = (s: string) => { for (let i = 0; i < 2; i++) s = s.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" })[e]!); return s.trim().slice(0, 120); };

export function leseLizenz(buf: Uint8Array): { lizenz: string; designer: string } {
	const teile: Buffer[] = [];
	let n = 0, genug = false;
	const zip = new Unzip((f) => {
		if (f.name !== '3D/3dmodel.model') return;
		f.ondata = (e, teil, ende) => {
			if (e) { genug = true; return; }
			teile.push(Buffer.from(teil)); n += teil.length;
			// Die Angaben stehen vor den Netzen, die über 100 MB groß sein können.
			if (ende || n > KOPF_MAX || teile[teile.length - 1].includes('<resources')) genug = true;
		};
		f.start();
	});
	zip.register(UnzipInflate);
	try { for (let i = 0; i < buf.length && !genug; i += STUECK) zip.push(buf.subarray(i, i + STUECK), i + STUECK >= buf.length); } catch { /* unlesbar: unbekannt */ }
	const t = Buffer.concat(teile).toString('utf8'), feld = (k: string) => klar(new RegExp(`<metadata name="${k}">([^<]*)</metadata>`).exec(t)?.[1] ?? '');
	return { lizenz: feld('License'), designer: feld('Designer') };
}

export type Ampel = { farbe: 'gruen' | 'gelb' | 'rot' | 'offen'; kurz: string; text: string };
/** Darf man Drucke dieses Modells verkaufen? Grobe Einordnung nach der Angabe in der Datei, ersetzt keine Prüfung der Modellseite. */
export function ampel(p: { lizenz: string | null; designer: string; erlaubnis: number }): Ampel {
	const l = (p.lizenz ?? '').toUpperCase().replace(/^CC[ -](?=BY)/, '').replace(/[ _]/g, '-').replace(/-\d.*$/, ''), von = p.designer ? t(' von {0}', p.designer) : '';
	if (p.erlaubnis) return { farbe: 'gruen', kurz: t('Verkauf erlaubt'), text: t('Du hast eingetragen, dass du das Modell{0} verkaufen darfst.', von) };
	if (/^CC0|^PUBLIC/.test(l)) return { farbe: 'gruen', kurz: t('Verkauf erlaubt'), text: t('Gemeinfrei (CC0){0}.', von) };
	if (/^BY/.test(l)) {
		if (l.includes('NC')) return { farbe: 'rot', kurz: t('Nicht verkaufen'), text: t('Lizenz {0}{1}: nur nicht kommerziell.', p.lizenz, von) };
		return { farbe: 'gruen', kurz: t('Verkauf erlaubt'), text: t('Lizenz {0}{1}: Designer nennen{2}.', p.lizenz, von, l.includes('ND') ? t(', nichts verändern') : l.includes('SA') ? t(', Bearbeitungen unter derselben Lizenz') : '') };
	}
	if (l) return { farbe: 'gelb', kurz: t('Erst Erlaubnis holen'), text: t('{0}{1}: Verkauf nur mit Zustimmung, zum Beispiel über eine kommerzielle Mitgliedschaft.', p.lizenz, von) };
	return { farbe: 'offen', kurz: t('Lizenz unbekannt'), text: t('In der Datei steht keine Lizenz{0}. Eigene Modelle darfst du verkaufen, fremde nur mit Erlaubnis.', von ? t(', Modell{0}', von) : '') };
}
