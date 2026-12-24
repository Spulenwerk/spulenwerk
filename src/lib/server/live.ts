/** Alles für die Live-Seite. */
import { alleSpulen } from './db.ts';
import { druckerStand, pause } from './drucker.ts';
import { laufenderDruck, slots } from './werkstatt.ts';
import { naechster } from './slices.ts';
import { schlange } from './schlange.ts';

export const live = () => ({ stand: druckerStand(), druck: laufenderDruck(), pause: pause(), slots: slots(), spulen: alleSpulen().filter((s) => !s.archived_at), naechster: naechster(), schlange: schlange().slice(0, 3) });
