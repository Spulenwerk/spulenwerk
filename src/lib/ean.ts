/** Strichcode auf reine Ziffern ohne führende Nullen bringen; null, wenn die Prüfziffer nicht stimmt. */
export function ean(roh: string): string | null {
	const z = roh.replace(/[\s-]/g, '');
	if (!/^(\d{8}|\d{12,14})$/.test(z)) return null;
	const s = [...z].reverse().reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0);
	return s % 10 ? null : z.replace(/^0+/, '') || null;
}
