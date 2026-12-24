import { error } from '@sveltejs/kit';
import { standbild } from '#lib/server/kamera.ts';
import { t } from '#lib/sprache.ts';

export async function GET() {
	const b = await standbild();
	if (!b) error(503, t('Kein Kamerabild.'));
	return new Response(new Uint8Array(b), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store' } });
}
