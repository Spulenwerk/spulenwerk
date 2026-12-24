import { fail } from '@sveltejs/kit';
import { anlegen, eigeneMarken, lagerorte, loeschen, spule } from '#lib/server/db.ts';
import { anker, cent, farben, Fehler, gramm, pflicht, text } from '#lib/server/eingabe.ts';
import { marken } from '#lib/server/katalog.ts';
import { lerne } from '#lib/server/barcode.ts';
import { ausSlot } from '#lib/server/vorschlag.ts';
import { zuordnen } from '#lib/server/werkstatt.ts';
import type { Actions, PageServerLoad } from './$types';
import { t } from '#lib/sprache.ts';

export const load: PageServerLoad = ({ url }) => ({
	ausSlot: ausSlot(url.searchParams.get('slot') ?? ''),
	marken,
	schnell: [...new Set([...eigeneMarken(), 'Bambu Lab', 'eSUN'])].slice(0, 6),
	lagerorte: lagerorte()
});

export const actions: Actions = {
	anlegen: async ({ request }) => {
		const f = await request.formData();
		try {
			const net = gramm(f, 'net_g');
			if (!net) throw new Fehler(t('Wie viel Gramm hat die volle Spule?'));
			const tare = gramm(f, 'tare_g');
			const start = anker(f, net, tare);
			const anzahl = start.kind === 'voll' ? Math.min(20, Math.max(1, gramm(f, 'anzahl') ?? 1)) : 1;
			const angaben = {
					catalog_id: text(f, 'catalog_id') || null,
					brand: pflicht(f, 'brand', t('Die Marke')),
					material: pflicht(f, 'material', t('Das Material')),
					line: pflicht(f, 'line', t('Die Sorte')),
					hexes: farben(f),
					color: pflicht(f, 'color', t('Der Farbname')),
					net_g: net,
					tare_g: tare,
					location: text(f, 'location'),
					price_cents: cent(f)
			};
			const codes = anlegen(angaben, start, anzahl);
			lerne(text(f, 'barcode', 20), angaben);
			const slot = text(f, 'slot', 12);
			if (slot && codes.length === 1) zuordnen(slot, spule(codes[0])!.id);
			return { neu: codes.map((c) => spule(c)!) };
		} catch (e) {
			if (e instanceof Fehler) return fail(400, { fehler: e.message });
			throw e;
		}
	},
	loeschen: async ({ request }) => {
		const code = text(await request.formData(), 'code');
		return loeschen(code) ? { geloescht: code } : fail(404, { fehler: t('Diese Spule gibt es nicht mehr.') });
	}
};
