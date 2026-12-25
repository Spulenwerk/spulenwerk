import { fail } from '@sveltejs/kit';
import { anmelden, OHNE, passwortSetzen, passwortStimmt } from '#lib/server/anmeldung.ts';
import { druckerStand, verbinde } from '#lib/server/drucker.ts';
import { Fehler, text } from '#lib/server/eingabe.ts';
import { einstellung, entferne, regionSetzen, setze } from '#lib/server/einstellungen.ts';
import { MODELL } from '#lib/server/frage.ts';
import { ffmpegDa } from '#lib/server/kamera.ts';
import { melden } from '#lib/server/meldung.ts';
import { DATEN, heimnetz } from '#lib/server/pfade.ts';
import { firmwareVersion, koppelcode, kopplungOffen, kopplungZu, stationen, stationWeg } from '#lib/server/station.ts';
import { studioAn, studioDa } from '#lib/server/studio.ts';
import { druckerSpeichern } from '#lib/server/zugang.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import { t } from '#lib/sprache.ts';

export const load: PageServerLoad = ({ url }) => ({
	station: { code: kopplungOffen(), alle: stationen(), firmware: firmwareVersion(), adresse: heimnetz(url) },
	drucker: { ip: einstellung('drucker_ip') ?? '', sn: einstellung('drucker_sn') ?? '', code: !!einstellung('drucker_code') }, stand: druckerStand(), ffmpeg: ffmpegDa(),
	meldung: { url: !!einstellung('meldung_url'), art: einstellung('meldung_art') ?? 'ntfy' }, adresse: einstellung('adresse') ?? '',
	openai: { da: !!einstellung('openai_key'), modell: einstellung('openai_modell') ?? '', standard: MODELL },
	studio: studioDa() ? { an: studioAn() } : null, ohne: OHNE, daten: DATEN
});

const mit = (tu: (f: FormData, e: RequestEvent) => string | Promise<string>) => async (e: RequestEvent) => {
	const f = await e.request.formData();
	try { return { ok: await tu(f, e) }; } catch (x) {
		if (x instanceof Fehler) return fail(400, { fehler: x.message });
		throw x;
	}
};
/** Adresse aus dem Formular, ohne Schrägstrich am Ende. Leer ist erlaubt. */
function adresse(f: FormData, k: string): string {
	const roh = text(f, k, 400);
	if (!roh) return '';
	const u = URL.parse(roh);
	if (!u || !/^https?:$/.test(u.protocol) || u.username) throw new Fehler(t('Die Adresse muss mit http:// oder https:// beginnen.'));
	return roh.replace(/\/+$/, '');
}

export const actions: Actions = {
	region: mit((f) => { regionSetzen({ sprache: text(f, 'sprache'), zone: text(f, 'zone'), waehrung: text(f, 'waehrung') }); return t('Gespeichert.'); }),
	drucker: mit((f) => {
		if (!druckerSpeichern(f)) { for (const k of ['drucker_ip', 'drucker_sn', 'drucker_code']) entferne(k); verbinde(); return t('Drucker entfernt.'); }
		verbinde();
		return t('Gespeichert. Die Verbindung wird aufgebaut.');
	}),
	meldung: mit(async (f) => {
		const url = adresse(f, 'url');
		if (f.has('weg')) { entferne('meldung_url'); return t('Mitteilungen sind aus.'); }
		if (!url && !einstellung('meldung_url')) throw new Fehler(t('Trag zuerst eine Adresse ein.'));
		const art = text(f, 'art') === 'webhook' ? 'webhook' : 'ntfy';
		if (url && art === 'ntfy' && new URL(url).pathname.length < 2) throw new Fehler(t('Bei ntfy gehört das Thema mit in die Adresse, zum Beispiel https://ntfy.sh/mein-thema.'));
		if (url) setze('meldung_url', url);
		setze('meldung_art', art);
		try { await melden({ art: 'test', titel: t('Spulenwerk ist verbunden'), text: t('Hier meldet sich dein Drucker, wenn er anhält oder fertig ist.'), druck: '' }); }
		catch { throw new Fehler(t('Gespeichert, aber die Testmeldung kam nicht an. Stimmt die Adresse?')); }
		return t('Gespeichert. Eine Testmeldung ist unterwegs.');
	}),
	adresse: mit((f) => { const a = adresse(f, 'adresse'); if (a) setze('adresse', a); else entferne('adresse'); return t('Gespeichert.'); }),
	openai: mit((f) => {
		if (f.has('weg')) { entferne('openai_key'); return t('Schlüssel entfernt.'); }
		const k = text(f, 'key', 300);
		if (k) setze('openai_key', k);
		else if (!einstellung('openai_key')) throw new Fehler(t('Trag zuerst den Schlüssel ein.'));
		setze('openai_modell', text(f, 'modell'));
		return t('Gespeichert.');
	}),
	koppeln: mit(() => { koppelcode(); return ''; }),
	kopplungZu: mit(() => { kopplungZu(); return ''; }),
	stationWeg: mit((f) => { stationWeg(Number(text(f, 'id'))); return t('Station entfernt. Sie kommt jetzt nicht mehr an deine Daten.'); }),
	studio: mit((f) => { setze('studio', f.has('an') ? '1' : '0'); return t('Gespeichert.'); }),
	passwort: mit(async (f, { cookies, url }) => {
		if (OHNE) return '';
		if (!(await passwortStimmt(String(f.get('alt') ?? '')))) throw new Fehler(t('Das bisherige Passwort stimmt nicht.'));
		await passwortSetzen(String(f.get('passwort') ?? ''), String(f.get('nochmal') ?? ''));
		anmelden(cookies, url.protocol === 'https:');
		return t('Passwort geändert. Alle anderen Geräte sind abgemeldet.');
	})
};
