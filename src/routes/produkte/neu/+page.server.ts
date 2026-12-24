import { fail, redirect } from '@sveltejs/kit';
import { figurAnlegen, leseFigur } from '#lib/server/figuren.ts';
import { Fehler } from '#lib/server/eingabe.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ request }) => {
		let id: number;
		try { id = figurAnlegen(leseFigur(await request.formData())); } catch (e) {
			if (e instanceof Fehler) return fail(400, { fehler: e.message });
			throw e;
		}
		redirect(303, `/produkte/${id}`);
	}
};
