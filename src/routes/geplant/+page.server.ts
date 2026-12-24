import { fail } from '@sveltejs/kit';
import { austragen, eingereiht, einreihen, schlange } from '#lib/server/schlange.ts';
import { projekte } from '#lib/server/projekte.ts';
import { Fehler } from '#lib/server/eingabe.ts';
import type { Actions, PageServerLoad } from './$types';
import { t } from '#lib/sprache.ts';

export const load: PageServerLoad = () => {
	const drin = eingereiht();
	return { schlange: schlange(), projekte: projekte().filter((p) => !drin.has(p.id)).map((p) => ({ id: p.id, name: p.name })) };
};
export const actions: Actions = {
	einreihen: async ({ request }) => {
		const id = Number((await request.formData()).get('projekt'));
		if (!id) return fail(400, { fehler: t('Wähl zuerst ein Projekt.') });
		try { einreihen(id); return { ok: t('Eingereiht.') }; } catch (e) { if (e instanceof Fehler) return fail(400, { fehler: e.message }); throw e; }
	},
	austragen: async ({ request }) => (austragen(Number((await request.formData()).get('id'))) ? { ok: t('Entfernt.') } : fail(404, { fehler: t('Der Eintrag ist schon weg.') }))
};
