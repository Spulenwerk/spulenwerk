import { fail } from '@sveltejs/kit';
import { MAX } from '#lib/server/dateien.ts';
import { ampel } from '#lib/server/lizenz.ts';
import { erlaubnisSetzen, projektAblegen, projekte, projektLoeschen } from '#lib/server/projekte.ts';
import { eingereiht, einreihen } from '#lib/server/schlange.ts';
import { studioAn } from '#lib/server/studio.ts';
import { Fehler } from '#lib/server/eingabe.ts';
import type { Actions, PageServerLoad } from './$types';
import { t } from '#lib/sprache.ts';

export const load: PageServerLoad = () => ({ projekte: projekte().map((p) => ({ ...p, ampel: ampel(p) })), geplant: [...eingereiht()], studio: studioAn() });

export const actions: Actions = {
	hochladen: async ({ request }) => {
		const f = (await request.formData()).get('datei');
		if (!(f instanceof File) || !f.size) return fail(400, { fehler: t('Wähl eine 3MF-Datei aus.') });
		if (!/\.3mf$/i.test(f.name)) return fail(400, { fehler: t('Nur 3MF-Dateien aus Bambu Studio.') });
		if (f.size > MAX) return fail(400, { fehler: t('Die Datei ist größer als 150 MB.') });
		try {
			const r = projektAblegen({ datei: f.name, pfad: null, quelle: 'upload', buf: new Uint8Array(await f.arrayBuffer()) });
			return { ok: t('{0} ist abgelegt.', f.name), id: r.id };
		} catch (e) {
			if (e instanceof Fehler) return fail(400, { fehler: e.message });
			throw e;
		}
	},
	erlaubnis: async ({ request }) => {
		const f = await request.formData(), ja = f.get('ja') === '1';
		return erlaubnisSetzen(Number(f.get('id')), ja) ? { ok: ja ? t('Erlaubnis eingetragen.') : t('Erlaubnis entfernt.') } : fail(404, { fehler: t('Das Projekt gibt es nicht mehr.') });
	},
	einreihen: async ({ request }) => {
		try { einreihen(Number((await request.formData()).get('id'))); return { ok: t('Eingereiht.') }; } catch (e) { if (e instanceof Fehler) return fail(400, { fehler: e.message }); throw e; }
	},
	loeschen: async ({ request }) => {
		const id = Number((await request.formData()).get('id'));
		return projektLoeschen(id) ? { ok: t('Projekt gelöscht.') } : fail(404, { fehler: t('Das Projekt gibt es nicht mehr.') });
	}
};
