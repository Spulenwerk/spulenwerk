/** Liest aus dem G-Code von Bambu Studio Schichten, Pausen, Dauer und Filamente. Stückweise, denn er kann über 100 MB groß sein. */
import type { Filament } from './bambu.ts';

export type Platte = { schichten: number; pausen: number[]; min: number | null; fil: Filament[] };
const ZEILE = /^(?:M73 L(\d+)|; (PAUSE_PRINTING)|; (total layer number|total filament weight \[g\]|filament|filament_colour|filament_type|model printing time)\s*[:=]\s*(.*?))\r?$/gm;
const sekunden = (t: string) => [...t.matchAll(/(\d+)\s*([dhms])/g)].reduce((n, [, z, e]) => n + Number(z) * { d: 86400, h: 3600, m: 60, s: 1 }[e as 'd']!, 0);

export class GcodeLeser {
	private rest = ''; private schicht = 0; private pausen = new Set<number>(); private kopf: Record<string, string> = {};
	stueck(teil: Uint8Array) {
		const t = this.rest + Buffer.from(teil.buffer, teil.byteOffset, teil.length).toString('latin1'), ende = t.lastIndexOf('\n') + 1;
		this.rest = t.slice(ende);
		this.zeilen(t.slice(0, ende));
	}
	private zeilen(t: string) {
		for (const m of t.matchAll(ZEILE)) {
			if (m[1]) this.schicht = Number(m[1]);
			else if (m[2]) { if (this.schicht) this.pausen.add(this.schicht); }
			else this.kopf[m[3]] ??= m[4];
		}
	}
	fertig(): Platte {
		this.zeilen(this.rest); this.rest = '';
		const k = this.kopf, liste = (n: string, z: string) => (k[n] ?? '').split(z).map((x) => x.trim()).filter(Boolean);
		// „filament: 1,3“ nennt die benutzten Filamente, die Gewichte stehen in derselben Reihenfolge; Farbe und Sorte zählen über alle.
		const g = liste('total filament weight [g]', ','), typ = liste('filament_type', ';'), farbe = liste('filament_colour', ';');
		const fil = liste('filament', ',').map((n, i) => ({ index: Number(n) - 1, typ: typ[Number(n) - 1] ?? '', farbe: (farbe[Number(n) - 1] ?? '').slice(0, 7).toUpperCase(), g: Number(g[i]) }));
		const s = sekunden((k['model printing time'] ?? '').split('total estimated time:').pop()!);
		return { schichten: Number(k['total layer number']) || this.schicht, pausen: [...this.pausen].sort((a, b) => a - b), min: s ? Math.round(s / 60) : null, fil: fil.filter((f) => f.index >= 0 && f.g > 0) };
	}
}
