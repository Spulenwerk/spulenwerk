import { figuren } from '#lib/server/figuren.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ figuren: figuren() });
