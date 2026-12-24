/** Standbild der Druckerkamera (RTSPS, Port 322). Nur wo ffmpeg installiert ist; am Drucker muss „LAN-Liveview“ an sein. */
import { execFile } from 'node:child_process';
import { einstellung } from './einstellungen.ts';

const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
let ffmpeg = false;
/** Beim Start einmal nachsehen, sonst fehlt die Kamera beim ersten Seitenaufruf. */
export const ffmpegSuchen = () => new Promise<void>((fertig) => execFile(FFMPEG, ['-version'], { windowsHide: true, timeout: 10_000 }, (e) => { ffmpeg = !e; fertig(); }));
export const ffmpegDa = () => ffmpeg;
export const kameraDa = () => ffmpeg && !!(einstellung('drucker_ip') && einstellung('drucker_code'));

let bild: Buffer | null = null, zeit = 0, laeuft: Promise<Buffer | null> | null = null;
/** Höchstens ein ffmpeg gleichzeitig, Ergebnis (auch Fehlschlag) 5 s lang für alle. */
export function standbild(): Promise<Buffer | null> {
	if (!kameraDa()) return Promise.resolve(null);
	if (laeuft) return laeuft;
	if (Date.now() - zeit < 5000) return Promise.resolve(bild);
	const url = `rtsps://bblp:${encodeURIComponent(einstellung('drucker_code')!)}@${einstellung('drucker_ip')}:322/streaming/live/1`;
	laeuft = new Promise<Buffer | null>((fertig) => {
		execFile(FFMPEG, ['-loglevel', 'error', '-rtsp_transport', 'tcp', '-i', url, '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '5', '-f', 'mjpeg', 'pipe:1'],
			// Fehlertext nie loggen: er enthält die Adresse mit Zugangscode.
			{ encoding: 'buffer', windowsHide: true, timeout: 12_000, killSignal: 'SIGKILL', maxBuffer: 3_000_000 },
			(e, aus) => fertig(!e && aus.length ? aus : null));
	}).then((b) => { bild = b; zeit = Date.now(); laeuft = null; return b; });
	return laeuft;
}
