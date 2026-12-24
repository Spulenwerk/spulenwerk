import { error, fail, redirect } from '@sveltejs/kit';
import { annahmen, bewegen, bewegungLoeschen, druckLoesen, druckZuordnen, figur, figurAendern, figurLoeschen, freieDrucke, leseFigur, stueck } from '#lib/server/figuren.ts';
import { mitBild } from '#lib/server/verlauf.ts';
import { Fehler, zahl } from '#lib/server/eingabe.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import { t } from '#lib/sprache.ts';

export const load: PageServerLoad = ({ params }) => {
	const f = figur(Number(params.id));
	if (!f) error(404, t('Dieses Produkt gibt es nicht.'));
	const b = mitBild();
	return { figur: f, frei: freieDrucke(), annahmen: annahmen(), bild: f.drucke.find((d) => b.has(d.id))?.id ?? null };
};

const mit = (tu: (id: number, f: FormData) => { ok: string }) => async ({ params, request }: RequestEvent) => {
	const id = Number(params.id);
	if (!figur(id)) error(404, t('Dieses Produkt gibt es nicht.'));
	try { return tu(id, await request.formData()); } catch (e) {
		if (e instanceof Fehler) return fail(400, { fehler: e.message });
		throw e;
	}
};
const muss = (b: boolean, text: string) => { if (!b) throw new Fehler(text); };

export const actions: Actions = {
	aendern: mit((id, f) => { figurAendern(id, leseFigur(f)); return { ok: t('Gespeichert.') }; }),
	zuordnen: mit((id, f) => {
		const n = stueck(f, 'stueck'), gut = stueck(f, 'gut', 0);
		muss(gut <= n, t('Es können nicht mehr Stücke gelungen sein, als auf der Platte waren.'));
		muss(druckZuordnen(id, Number(f.get('druck')), n, gut), t('Wähle einen Druck aus.'));
		return { ok: t('Druck zugeordnet.') };
	}),
	loesen: mit((id, f) => { muss(druckLoesen(id, Number(f.get('druck'))), t('Das geht nicht: Davon sind schon Stücke verkauft.')); return { ok: t('Druck entfernt.') }; }),
	verkauft: mit((id, f) => {
		const n = stueck(f, 'stueck'), preis = zahl(f, 'preis');
		muss(preis !== null, t('Für wie viel hast du es verkauft?'));
		muss(bewegen(id, 'verkauft', n, Math.round(preis! * 100)), t('So viele sind nicht auf Lager.'));
		return { ok: t('Verkauf eingetragen.') };
	}),
	lager: mit((id, f) => {
		const art = f.get('art') === 'abgang' ? 'abgang' : 'zugang';
		muss(bewegen(id, art, stueck(f, 'stueck')), t('So viele sind nicht auf Lager.'));
		return { ok: t('Bestand geändert.') };
	}),
	zurueck: mit((id, f) => { muss(bewegungLoeschen(id, Number(f.get('bewegung'))), t('Das geht nicht: Der Bestand würde unter null fallen.')); return { ok: t('Eintrag gelöscht.') }; }),
	loeschen: ({ params }) => { figurLoeschen(Number(params.id)); redirect(303, '/produkte'); }
};
