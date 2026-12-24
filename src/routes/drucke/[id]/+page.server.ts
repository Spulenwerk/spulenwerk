import { error } from '@sveltejs/kit';
import { alleSpulen } from '#lib/server/db.ts';
import { druckNr } from '#lib/server/werkstatt.ts';
import { kosten, messwerte, mitBild } from '#lib/server/verlauf.ts';
import { groesse } from '#lib/server/dateien.ts';
import type { PageServerLoad } from './$types';
import { t } from '#lib/sprache.ts';

export const load: PageServerLoad = ({ params }) => {
	const d = druckNr(Number(params.id));
	if (!d) error(404, t('Diesen Druck gibt es nicht.'));
	const s = (iso: string) => Math.floor(Date.parse(iso) / 1000);
	return { druck: d, bild: mitBild().has(d.id), datei: groesse(d.datei), kosten: kosten(d), spulen: alleSpulen(), werte: messwerte(s(d.started_at) - 60, d.ended_at ? s(d.ended_at) + 300 : Math.floor(Date.now() / 1000)) };
};
