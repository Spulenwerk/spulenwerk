import { fail, redirect } from '@sveltejs/kit';
import { abmelden, anmelden, erfolg, fehlversuch, gesperrt, passwortStimmt } from '#lib/server/anmeldung.ts';
import type { Actions, PageServerLoad } from './$types';
import { t } from '#lib/sprache.ts';

export const load: PageServerLoad = ({ locals }) => { if (locals.innen) redirect(303, '/'); };
/** Nur Pfade auf dieser Seite, keine fremden Adressen. */
const ziel = (w: string | null) => (w && /^\/(?![/\\])[^\\\s]*$/.test(w) ? w : '/');

export const actions: Actions = {
	anmelden: async ({ request, cookies, url, getClientAddress }) => {
		const wer = getClientAddress(), warte = gesperrt(wer);
		if (warte) return fail(429, { fehler: t('Zu viele Versuche. Warte noch {0} Sekunden.', warte) });
		if (!(await passwortStimmt(String((await request.formData()).get('passwort') ?? '')))) { fehlversuch(wer); return fail(400, { fehler: t('Das Passwort stimmt nicht.') }); }
		erfolg(wer);
		anmelden(cookies, url.protocol === 'https:');
		redirect(303, ziel(url.searchParams.get('weiter')));
	},
	abmelden: ({ cookies }) => { abmelden(cookies); redirect(303, '/anmelden'); }
};
