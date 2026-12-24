import { fail } from '@sveltejs/kit';
import { druckerStand } from '#lib/server/drucker.ts';
import { druckstunden, duese, dueseNeu, messwerte, vorher, wartung, wartungAendern, wartungErledigt } from '#lib/server/verlauf.ts';
import { setze } from '#lib/server/einstellungen.ts';
import { Fehler, gramm, zahl } from '#lib/server/eingabe.ts';
import type { Actions, PageServerLoad } from './$types';
import { t } from '#lib/sprache.ts';

const SPANNEN: Record<string, number> = { '24h': 1, '7t': 7, '90t': 90 };
export const load: PageServerLoad = ({ url }) => {
	const zeit = url.searchParams.get('zeit') ?? '24h', tage = Object.hasOwn(SPANNEN, zeit) ? SPANNEN[zeit] : 1;
	const jetzt = Math.floor(Date.now() / 1000);
	return { zeit: Object.hasOwn(SPANNEN, zeit) ? zeit : '24h', werte: messwerte(jetzt - tage * 86400, jetzt), wartung: wartung(), duese: duese(), stunden: druckstunden(), vorher: vorher(), stand: druckerStand() };
};
export const actions: Actions = {
	erledigt: async ({ request }) => (wartungErledigt(Number((await request.formData()).get('id'))) ? { ok: t('Erledigt. Die Zeit läuft ab jetzt neu.') } : fail(400, { fehler: t('Das hat nicht geklappt.') })),
	duese: () => { dueseNeu(); return { ok: t('Neue Düse eingetragen, der Zähler beginnt bei null.') }; },
	speichern: async ({ request }) => {
		const f = await request.formData();
		try {
			if (f.has('id')) wartungAendern(Number(f.get('id')), gramm(f, 'stunden') || null, gramm(f, 'tage') || null);
			else setze('stunden_vorher', String(zahl(f, 'vorher') ?? 0));
			return { ok: t('Gespeichert.') };
		} catch (e) {
			if (e instanceof Fehler) return fail(400, { fehler: e.message });
			throw e;
		}
	}
};
