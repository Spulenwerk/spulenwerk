import { invalidateAll } from '$app/navigation';
/** Seite alle paar Sekunden auffrischen, solange sie sichtbar ist und niemand etwas ausfüllt. Für $effect. */
export function frisch(sekunden = 15) {
	const t = setInterval(() => {
		if (!document.hidden && !document.activeElement?.matches('input, select, textarea')) invalidateAll();
	}, sekunden * 1000);
	return () => clearInterval(t);
}
