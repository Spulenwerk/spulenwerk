import { fail } from '@sveltejs/kit';
import { alleSpulen } from '#lib/server/db.ts';
import { bereit, frage, type Wechsel } from '#lib/server/frage.ts';
import { Fehler, text } from '#lib/server/eingabe.ts';
import type { Actions, PageServerLoad } from './$types';
import { t } from '#lib/sprache.ts';

export const load: PageServerLoad = () => ({ bereit: bereit(), codes: alleSpulen().map((s) => s.code) });

function verlauf(roh: string): Wechsel[] {
	try {
		const l = JSON.parse(roh);
		return Array.isArray(l) ? l.slice(-4).map((w) => ({ frage: String(w?.frage ?? '').slice(0, 500), antwort: String(w?.antwort ?? '').slice(0, 3000) })).filter((w) => w.frage && w.antwort) : [];
	} catch { return []; }
}
export const actions: Actions = {
	default: async ({ request }) => {
		const f = await request.formData(), q = text(f, 'frage', 500);
		if (!q) return fail(400, { fehler: t('Was möchtest du wissen?') });
		try {
			return { frage: q, antwort: await frage(q, verlauf(String(f.get('verlauf') ?? ''))) };
		} catch (e) {
			if (e instanceof Fehler) return fail(400, { fehler: e.message });
			throw e;
		}
	}
};
