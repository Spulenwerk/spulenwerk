import { fail } from '@sveltejs/kit';
import { ANNAHMEN, annahmen, annahmenSetzen, leseAnnahmen } from '#lib/server/figuren.ts';
import { t, waehrung } from '#lib/sprache.ts';
import { Fehler } from '#lib/server/eingabe.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => { const a = annahmen(); return { felder: Object.entries(ANNAHMEN).map(([k, x]) => ({ k, name: t(x.name), einheit: t(x.einheit, waehrung()), wert: Math.round((a[k as keyof typeof a] / (x.teil ?? 1)) * 10_000) / 10_000 })) }; };
export const actions: Actions = {
	default: async ({ request }) => {
		try { annahmenSetzen(leseAnnahmen(await request.formData())); return { ok: t('Gespeichert. Alle Produkte sind neu berechnet.') }; } catch (e) {
			if (e instanceof Fehler) return fail(400, { fehler: e.message });
			throw e;
		}
	}
};
