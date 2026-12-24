import { error, fail, redirect } from '@sveltejs/kit';
import { aendern, archivieren, buchungen, lagerorte, loeschen, rueckgaengig, setzeRest, spule, verbrauche } from '#lib/server/db.ts';
import { slots, slotVon, zuordnen } from '#lib/server/werkstatt.ts';
import { anker, cent, farben, Fehler, gramm, pflicht, text, zahl } from '#lib/server/eingabe.ts';
import { einstellung } from '#lib/server/einstellungen.ts';
import { n, t } from '#lib/sprache.ts';
import type { Actions, PageServerLoad } from './$types';
import { slotName, type Spule } from '#lib/typen.ts';

function hole(code: string): Spule {
	const s = spule(code);
	if (!s) error(404, t('Diese Spule gibt es nicht. Vielleicht wurde sie gelöscht.'));
	return s;
}
async function versuche<T>(fn: () => T) {
	try {
		return fn();
	} catch (e) {
		if (e instanceof Fehler) return fail(400, { fehler: e.message });
		throw e;
	}
}

export const load: PageServerLoad = ({ params }) => {
	const s = hole(params.code);
	return { adresse: einstellung('adresse') ?? '', spule: s, buchungen: buchungen(s.id), lagerorte: lagerorte(), slots: slots().filter((x) => x.slot !== 'ext').map((x) => x.slot), slot: slotVon(s.id) };
};

export const actions: Actions = {
	rest: async ({ params, request }) => {
		const s = hole(params.code), f = await request.formData();
		return versuche(() => {
			const tare = gramm(f, 'tare_g') ?? s.tare_g;
			const a = anker(f, s.net_g, tare);
			if (tare !== s.tare_g) aendern(s.id, { ...s, tare_g: tare });
			setzeRest(s.id, a.kind, a.g);
			return { ok: t('Rest aktualisiert.') };
		});
	},
	slot: async ({ params, request }) => {
		const s = hole(params.code), ziel = text(await request.formData(), 'slot', 12), jetzt = slotVon(s.id);
		if (!ziel) { if (jetzt) zuordnen(jetzt, null); return { ok: t('Spule ist aus dem Drucker.') }; }
		return zuordnen(ziel, s.id) ? { ok: t('Steckt jetzt in: {0}.', slotName(ziel)) } : fail(400, { fehler: t('Das hat nicht geklappt. Ist die Spule als aufgebraucht markiert?') });
	},
	verbrauch: async ({ params, request }) => {
		const s = hole(params.code), f = await request.formData();
		return versuche(() => {
			const g = zahl(f, 'g');
			if (!g) throw new Fehler(t('Wie viel Gramm wurden verbraucht?'));
			verbrauche(s.id, g, text(f, 'note'));
			return { ok: t('{0} g abgebucht.', n(g)) };
		});
	},
	zurueck: ({ params }) => (rueckgaengig(hole(params.code).id) ? { ok: t('Letzte Buchung zurückgenommen.') } : fail(400, { fehler: t('Der Startwert bleibt stehen.') })),
	aendern: async ({ params, request }) => {
		const s = hole(params.code), f = await request.formData();
		return versuche(() => {
			const net = gramm(f, 'net_g');
			if (!net) throw new Fehler(t('Wie viel Gramm hat die volle Spule?'));
			aendern(s.id, {
				color: pflicht(f, 'color', t('Der Farbname')), hexes: s.hexes.length > 1 ? s.hexes : farben(f), net_g: net, tare_g: gramm(f, 'tare_g'),
				location: text(f, 'location'), price_cents: cent(f), note: text(f, 'note', 500)
			});
			return { ok: t('Gespeichert.') };
		});
	},
	leer: ({ params }) => { archivieren(hole(params.code).id, true); redirect(303, '/'); },
	zurueckholen: ({ params }) => { archivieren(hole(params.code).id, false); return { ok: t('Spule ist wieder an der Farbwand.') }; },
	loeschen: ({ params }) => { loeschen(hole(params.code).code); redirect(303, '/'); }
};
