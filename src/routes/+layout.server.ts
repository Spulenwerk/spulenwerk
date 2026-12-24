import { faellig } from '#lib/server/verlauf.ts';
import { OHNE } from '#lib/server/anmeldung.ts';
import { bereit } from '#lib/server/frage.ts';
import { region } from '#lib/sprache.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({ region: { ...region }, innen: !!locals.innen, ohne: OHNE, faellig: locals.innen ? faellig() : 0, fragen: bereit() });
