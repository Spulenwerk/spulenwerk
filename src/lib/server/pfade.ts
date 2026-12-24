/** Wo was liegt. APP: Programmordner mit Katalog und Zertifikaten, DATEN: alles, was der Nutzer behalten will. */
import fs from 'node:fs';
import path from 'node:path';

export const APP = process.env.SPULENWERK_APP ?? process.cwd();
export const DATEN = process.env.SPULENWERK_DATEN ?? path.resolve('data');
export const DB = process.env.SPULENWERK_DB ?? path.join(DATEN, 'spulenwerk.sqlite');
if (DB !== ':memory:') fs.mkdirSync(path.dirname(DB), { recursive: true, mode: 0o700 });
