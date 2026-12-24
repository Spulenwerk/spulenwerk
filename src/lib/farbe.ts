export type Lch = { l: number; c: number; h: number };

export function oklch(hex: string): Lch {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const v = parseInt(hex.slice(i, i + 2), 16) / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	const L = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const M = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const S = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	const l = 0.2104542553 * L + 0.793617785 * M - 0.0040720468 * S;
	const a = 1.9779984951 * L - 2.428592205 * M + 0.4505937099 * S;
	const bb = 0.0259040371 * L + 0.7827717662 * M - 0.808675766 * S;
	return { l, c: Math.hypot(a, bb), h: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360 };
}

/** Reihenfolge auf der Farbwand. */
export const FAMILIEN = [
	'Rot', 'Orange', 'Gelb', 'Grün', 'Türkis', 'Blau', 'Lila', 'Pink', 'Braun', 'Weiß', 'Grau', 'Schwarz', 'Mehrfarbig'
] as const;
export type Familie = (typeof FAMILIEN)[number];

export function familie(hexes: string[]): Familie {
	if (hexes.length > 1) return 'Mehrfarbig';
	const { l, c, h } = oklch(hexes[0]);
	if (l < 0.28 && c < 0.06) return 'Schwarz';
	if (c < 0.035) return l > 0.88 ? 'Weiß' : l < 0.3 ? 'Schwarz' : 'Grau';
	if (h >= 30 && h < 100 && l < 0.62 && c < 0.13) return 'Braun';
	if (h < 12 || h >= 335) return l < 0.6 && c > 0.15 && h < 12 ? 'Rot' : 'Pink';
	if (h < 40) return l > 0.75 || (h < 20 && l > 0.64) ? 'Pink' : 'Rot';
	if (h < 80) return 'Orange';
	if (h < 112) return 'Gelb';
	if (h < 163) return 'Grün';
	if (h < 215) return 'Türkis';
	if (h < 277) return 'Blau';
	return h < 320 ? 'Lila' : 'Pink';
}

export function vergleicheFarbe(a: string[], b: string[]): number {
	const f = FAMILIEN.indexOf(familie(a)) - FAMILIEN.indexOf(familie(b));
	if (f) return f;
	return oklch(b[0]).l - oklch(a[0]).l;
}

export function verlauf(hexes: string[]): string {
	if (hexes.length === 1) return hexes[0];
	const n = hexes.length;
	return `conic-gradient(${hexes.map((h, i) => `${h} ${(i / n) * 360}deg ${((i + 1) / n) * 360}deg`).join(',')})`;
}
