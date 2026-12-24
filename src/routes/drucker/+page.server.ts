import { fail } from '@sveltejs/kit';
import { alleSpulen } from '#lib/server/db.ts';
import { laufenderDruck, nachbuchen, offeneDrucke, slots, zuordnen } from '#lib/server/werkstatt.ts';
import { druckerStand, pause } from '#lib/server/drucker.ts';
import { naechster } from '#lib/server/slices.ts';
import { kameraDa } from '#lib/server/kamera.ts';
import { text } from '#lib/server/eingabe.ts';
import type { Actions, PageServerLoad } from './$types';
import { t } from '#lib/sprache.ts';

export const load: PageServerLoad = () => ({
	spulen: alleSpulen(), slots: slots(), druck: laufenderDruck(), offen: offeneDrucke(), stand: druckerStand(), pause: pause(), kamera: kameraDa(), naechster: naechster()
});
const nr = (f: FormData, k: string) => Number(text(f, k)) || null;

export const actions: Actions = {
	zuordnen: async ({ request }) => {
		const f = await request.formData();
		const slot = text(f, 'slot', 12), id = nr(f, 'spule');
		if (!zuordnen(slot, id)) return fail(400, { fehler: t('Das hat nicht geklappt. Lade die Seite neu.') });
		return { ok: t('Slot gespeichert.') };
	},
	nachbuchen: async ({ request }) => {
		const f = await request.formData();
		const spule = nr(f, 'spule');
		if (!spule && !f.has('ignorieren')) return fail(400, { fehler: t('Wähle zuerst eine Spule.') });
		const wie = nachbuchen(nr(f, 'id') ?? 0, f.has('ignorieren') ? null : spule);
		if (wie === 'gebucht') return { ok: t('Abgebucht.') };
		if (wie === 'gewogen') return { ok: t('Nicht abgebucht: Die Spule wurde erst nach diesem Druck gewogen oder erfasst, der Rest stimmt also schon.') };
		return wie ? { ok: t('Wird nicht abgebucht.') } : fail(400, { fehler: t('Dieser Posten ist schon erledigt.') });
	}
};
