import { fail, redirect } from '@sveltejs/kit';
import { anmelden, OHNE, passwortSetzen } from '#lib/server/anmeldung.ts';
import { verbinde } from '#lib/server/drucker.ts';
import { Fehler, text } from '#lib/server/eingabe.ts';
import { einstellung, regionSetzen, setze } from '#lib/server/einstellungen.ts';
import { studioDa } from '#lib/server/studio.ts';
import { druckerSpeichern } from '#lib/server/zugang.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ ohne: OHNE, schonmal: einstellung('eingerichtet') === '1', studio: studioDa() });
export const actions: Actions = {
	sprache: async ({ request }) => { regionSetzen({ sprache: text(await request.formData(), 'sprache') }); redirect(303, '/einrichtung'); },
	fertig: async ({ request, cookies, url }) => {
		const f = await request.formData();
		regionSetzen({ sprache: text(f, 'sprache'), zone: text(f, 'zone'), waehrung: text(f, 'waehrung') });
		try {
			const drucker = druckerSpeichern(f);
			// Zuletzt, damit bei einem Fehler darüber alles noch einmal ausgefüllt werden kann.
			if (!OHNE) await passwortSetzen(String(f.get('passwort') ?? ''), String(f.get('nochmal') ?? ''));
			if (f.has('mit_studio')) setze('studio', f.has('studio') ? '1' : '0');
			setze('eingerichtet', '1');
			if (drucker) verbinde();
		} catch (e) {
			if (e instanceof Fehler) return fail(400, { fehler: e.message, ip: text(f, 'ip'), sn: text(f, 'sn') });
			throw e;
		}
		if (!OHNE) anmelden(cookies, url.protocol === 'https:');
		redirect(303, '/');
	}
};
