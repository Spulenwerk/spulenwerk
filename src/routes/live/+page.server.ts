import { live } from '#lib/server/live.ts';
import { kameraDa } from '#lib/server/kamera.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ ...live(), kamera: kameraDa(), jetzt: Date.now() });
