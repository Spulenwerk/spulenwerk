import { db } from '#lib/server/db.ts';
/** Für Docker, den Windows-Starter und Überwachung. Braucht keine Anmeldung und verrät nichts. */
export const GET = () => { db.prepare('SELECT 1').get(); return new Response('spulenwerk ok'); };
