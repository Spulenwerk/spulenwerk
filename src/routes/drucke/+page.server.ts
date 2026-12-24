import { drucke } from '#lib/server/werkstatt.ts';
import { kosten, mitBild } from '#lib/server/verlauf.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const b = mitBild();
	return { drucke: drucke(200).map((d) => ({ ...d, bild: b.has(d.id), kosten: kosten(d) })) };
};
