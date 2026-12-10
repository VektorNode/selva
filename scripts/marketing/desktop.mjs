#!/usr/bin/env node

/**
 * Videos of an example as a Selva app: exported from the builder, then opened in SelvaApp.exe,
 * where Rhino runs hidden and the window holds only the form and the viewer.
 *
 *   node scripts/marketing/desktop.mjs --name kitchen-run [--only export|app] [--icon <png>]
 *        [--url '<UI Bridge URL>'] [--exe <SelvaApp.exe>]
 *
 * The export take drives the example open in Rhino, from its UI Bridge, like plugin.mjs. The app
 * take opens the file it wrote and starts a Rhino of its own. Windows only. Writes to
 * marketing/desktop/<name>/: export.mp4, app.mp4 (the wait for Rhino cut out), app-raw.mp4.
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { sessionUrlOr } from '../plugin/dev-session.mjs';
import {
	VIDEO,
	chromium,
	click,
	drawCursor,
	flag,
	launch,
	openPage,
	outPath,
	pause,
	record,
	root
} from './lib.mjs';
import { storyboards } from './storyboards.mjs';
import { act, openBuilder, settle } from './tour.mjs';

const name = flag('name');
const board = storyboards[name];
if (!board?.app || !board.preview) {
	const ready = Object.keys(storyboards).filter((key) => storyboards[key].app);
	console.error(
		`Usage: node scripts/marketing/desktop.mjs --name <${ready.join('|')}>\n` +
			'Other examples need an `app` name and a `preview` storyboard in storyboards.mjs.'
	);
	process.exit(2);
}
const only = flag('only');
const icon = flag('icon');
const exe =
	flag('exe') ??
	['Release', 'Debug']
		.map((config) => path.join(root, `Plugin/Selva.App/bin/${config}/net48/SelvaApp.exe`))
		.find((file) => fs.existsSync(file));
const out = (file) => `desktop/${name}/${file}`;
const appFile = outPath(out(`${board.app}.slvx`));

const DEBUG_PORT = 9333;
// The progress page kept at the start of app.mp4, before the cut to the open session.
const LAUNCH_SECONDS = 4;
const FADE_SECONDS = 0.5;

// ============================================================================
// Export from the builder
// ============================================================================

async function exportTake() {
	const session = new URL(sessionUrlOr(flag('url')));
	const at = (pathname) => Object.assign(new URL(session), { pathname }).toString();
	const browser = await launch();
	try {
		// Off camera: the app opens in the state the document is exported in.
		if (board.reset?.length) {
			const page = await openPage(browser, { viewport: VIDEO, scale: 1 });
			await page.goto(at('/preview'), { waitUntil: 'domcontentloaded' });
			await page.getByText('Loading preview...').waitFor({ state: 'hidden' });
			await page.getByTestId('viewer-canvas').waitFor();
			await settle(page, 1500);
			for (const step of board.reset) await act(page, step);
			await page.context().close();
		}

		const page = await openPage(browser, { viewport: VIDEO, scale: 1, cursor: true });
		await openBuilder(page, at('/builder'));
		await record(page, out('export'), async () => {
			await pause(page, 900);
			await click(page, page.getByRole('button', { name: 'Export as app' }));
			const dialog = page.getByRole('dialog');
			await dialog.getByLabel('App name').waitFor();
			await pause(page, 500, 700);

			await click(page, dialog.getByLabel('App name'));
			await page.keyboard.press('Control+a');
			await pause(page, 150, 250);
			await page.keyboard.type(board.app, { delay: 80 });
			await pause(page, 400, 600);

			if (icon) {
				const chooser = page.waitForEvent('filechooser');
				await click(page, dialog.getByRole('button', { name: /Choose image/ }));
				await (await chooser).setFiles(icon);
				await pause(page, 900, 1100);
			}

			const download = page.waitForEvent('download', { timeout: 180_000 });
			await click(page, dialog.getByRole('button', { name: 'Export', exact: true }));
			await (await download).saveAs(appFile);
			await pause(page, 800);
		});
		console.info(path.relative(root, appFile));
	} finally {
		await browser.close();
	}
}

// ============================================================================
// The app
// ============================================================================

function placeWindow(pid) {
	const placed = spawnSync(
		'pwsh',
		[
			'-NoProfile',
			'-File',
			path.join(import.meta.dirname, 'place-window.ps1'),
			'-ProcessId',
			String(pid),
			'-Width',
			String(VIDEO.width),
			'-Height',
			String(VIDEO.height)
		],
		{ encoding: 'utf8' }
	);
	if (placed.status !== 0) throw new Error(`Placing the app window failed:\n${placed.stderr}`);
	return JSON.parse(placed.stdout.trim().split('\n').at(-1));
}

/**
 * Records a rectangle of the screen. gdigrab rather than ddagrab: ddagrab counts monitors in
 * DXGI's order, which need not put the primary first, where gdigrab takes the window's own
 * desktop coordinates.
 */
function startCapture(frame, file) {
	const ffmpeg = spawn(
		'ffmpeg',
		[
			'-y',
			'-loglevel',
			'error',
			'-f',
			'gdigrab',
			'-framerate',
			'30',
			'-draw_mouse',
			'0',
			'-offset_x',
			String(frame.x),
			'-offset_y',
			String(frame.y),
			'-video_size',
			`${frame.width & ~1}x${frame.height & ~1}`,
			'-i',
			'desktop',
			'-vf',
			'format=yuv420p',
			'-c:v',
			'libx264',
			'-preset',
			'veryfast',
			'-crf',
			'12',
			file
		],
		{ stdio: ['pipe', 'inherit', 'inherit'] }
	);
	const done = new Promise((resolve) => ffmpeg.on('exit', resolve));
	return {
		async stop() {
			ffmpeg.stdin.write('q');
			if ((await done) !== 0) throw new Error('ffmpeg failed to record the app window');
		}
	};
}

async function connect() {
	const deadline = Date.now() + 60_000;
	for (;;) {
		try {
			return await chromium.connectOverCDP(`http://127.0.0.1:${DEBUG_PORT}`);
		} catch (error) {
			if (Date.now() > deadline) throw error;
			await new Promise((resolve) => setTimeout(resolve, 500));
		}
	}
}

function closeApp(app) {
	if (app.exitCode !== null) return Promise.resolve();
	// Without /f, taskkill asks the window to close: the app then quits its hidden Rhino.
	spawnSync('taskkill', ['/pid', String(app.pid)]);
	return new Promise((resolve) => {
		const force = setTimeout(() => {
			spawnSync('taskkill', ['/f', '/pid', String(app.pid)]);
			resolve();
		}, 60_000);
		app.on('exit', () => {
			clearTimeout(force);
			resolve();
		});
	});
}

/** Keeps the window coming up and its first progress, then fades to the open session. */
function cutWait(raw, ready, file) {
	const from = ready - 1.5;
	if (from < LAUNCH_SECONDS + 2) {
		fs.copyFileSync(raw, file);
		return;
	}
	const graph =
		`[0:v]fps=30,split[a][b];` +
		`[a]trim=0:${LAUNCH_SECONDS},setpts=PTS-STARTPTS[head];` +
		`[b]trim=start=${from.toFixed(2)},setpts=PTS-STARTPTS[tail];` +
		`[head][tail]xfade=transition=fade:duration=${FADE_SECONDS}:offset=${LAUNCH_SECONDS - FADE_SECONDS},format=yuv420p[v]`;
	const encode = spawnSync(
		'ffmpeg',
		[
			'-y',
			'-loglevel',
			'error',
			'-i',
			raw,
			'-filter_complex',
			graph,
			'-map',
			'[v]',
			'-c:v',
			'libx264',
			'-crf',
			'16',
			'-preset',
			'slow',
			'-movflags',
			'+faststart',
			file
		],
		{ stdio: 'inherit' }
	);
	if (encode.status !== 0) throw new Error('ffmpeg failed to cut the app video');
}

async function appTake() {
	if (process.platform !== 'win32')
		throw new Error('The app take records SelvaApp.exe: Windows only.');
	if (!exe) throw new Error('No SelvaApp.exe: `dotnet build Plugin/Selva.App`, or pass --exe.');
	if (!fs.existsSync(appFile)) throw new Error(`No ${appFile}: run the export take first.`);
	// A running app owns the WebView's data folder, and with it the debugging port.
	if (
		spawnSync('tasklist', ['/fi', 'imagename eq SelvaApp.exe', '/nh'], {
			encoding: 'utf8'
		}).stdout.includes('SelvaApp.exe')
	) {
		throw new Error('Close every Selva app window first.');
	}

	const raw = outPath(out('app-raw.mp4'));
	const app = spawn(exe, [appFile], {
		stdio: 'ignore',
		env: {
			...process.env,
			WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${DEBUG_PORT}`
		}
	});
	let capture;
	let browser;
	let ready;
	try {
		const frame = placeWindow(app.pid);
		capture = startCapture(frame, raw);
		const started = Date.now();

		browser = await connect();
		const context = browser.contexts()[0];
		const page = context.pages()[0] ?? (await context.waitForEvent('page'));
		page.setDefaultTimeout(60_000);
		// Headless or not, a page driven over CDP gets no OS pointer into the recording.
		await context.addInitScript(drawCursor);

		// The app's own progress page comes first; the session replaces it once Rhino has opened.
		await page.waitForURL(/^https?:/, { timeout: 240_000 });
		await page.getByTestId('viewer-canvas').waitFor({ timeout: 120_000 });
		await settle(page, 2500);
		ready = (Date.now() - started) / 1000;

		for (const step of board.preview) await act(page, step);
		await pause(page, 1500);
	} finally {
		await capture?.stop();
		await browser?.close();
		await closeApp(app);
	}

	const file = outPath(out('app.mp4'));
	cutWait(raw, ready, file);
	console.info(path.relative(root, raw));
	console.info(path.relative(root, file));
}

// ============================================================================
// Go
// ============================================================================

if (only !== 'app') await exportTake();
if (only !== 'export') await appTake();
