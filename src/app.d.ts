declare global {
	namespace App {
		interface Locals { innen?: boolean }
	}
	/** Aus package.json, beim Bauen eingesetzt. */
	const __VERSION__: string;
	const __QUELLCODE__: string;
}
export {};
