// The page steps a video takes on a Selva form: shared by plugin.mjs, in a browser beside the
// panel, and desktop.mjs, inside the Selva app window.

import { click, dragTo, glide, glideTo, pause } from './lib.mjs';

export async function openBuilder(page, url) {
	await page.goto(url, { waitUntil: 'domcontentloaded' });
	await page.getByText('Loading schema...').waitFor({ state: 'hidden' });
	await page.getByRole('button', { name: 'Save', exact: true }).waitFor();
	await page.waitForTimeout(1500);
}

export async function settle(page, rest = 1200) {
	// A fast solve may never leave "Up to date"; give a slow one time to start first.
	await page.waitForTimeout(400);
	await page
		.getByTestId('solve-status')
		.filter({ hasText: /Up to date/ })
		.waitFor({ timeout: 180_000 });
	await page.waitForTimeout(rest);
}

export const canvasBox = (page) => page.getByTestId('viewer-canvas').boundingBox();

/** The viewer's toolbar stays tucked under its bottom edge until the pointer comes near. */
export async function revealToolbar(page) {
	const box = await canvasBox(page);
	await glide(page, box.x + box.width * 0.52, box.y + box.height - 24);
	await page.waitForTimeout(500);
}

export async function restPointer(page) {
	const box = await canvasBox(page);
	await glide(page, box.x + box.width * 0.55, box.y + box.height * 0.4);
	await page.waitForTimeout(900);
}

export async function setLook(page, look) {
	await revealToolbar(page);
	await click(page, page.getByRole('button', { name: 'Display' }));
	await click(page, page.getByRole('menuitemradio', { name: look, exact: true }));
	await page.keyboard.press('Escape');
	await restPointer(page);
}

/** Night is a switch on top of the day look, not one of the looks. */
export async function toggleNight(page) {
	await page.getByTestId('viewer-canvas').focus();
	await page.keyboard.press('n');
	await page.waitForTimeout(1800);
}

export async function orbit(page, dx, dy = 0) {
	const box = await canvasBox(page);
	const x = box.x + box.width * 0.5;
	const y = box.y + box.height * 0.55;
	await glide(page, x - dx / 2, y - dy / 2);
	await dragTo(page, x + dx / 2, y + dy / 2, { duration: 2000, arc: 1.4 });
}

export async function dragSlider(page, thumb) {
	const box = await thumb.boundingBox();
	const row = await thumb.locator('xpath=ancestor::*[@role="group"][1]').boundingBox();
	if (!box || !row) return;
	// Toward the roomier side of the track, so the drag never pins at an end.
	const dx = box.x < row.x + row.width * 0.6 ? 96 : -96;
	await glideTo(page, thumb);
	await dragTo(page, box.x + box.width / 2 + dx, box.y + box.height / 2 + 2, { duration: 950 });
}

export const formTabs = (page) => page.getByRole('tablist').first().getByRole('tab');

export const visible = (locator) => locator.filter({ visible: true }).first();

/** One storyboard step; see storyboards.mjs for the vocabulary. */
export async function act(page, step) {
	const [verb, a, b, c] = step;
	switch (verb) {
		case 'wait':
			return pause(page, a);
		case 'tab':
			await click(page, formTabs(page).filter({ hasText: a }).first());
			return pause(page, 600, 900);
		case 'pick':
			await click(page, visible(page.getByRole('radio', { name: a, exact: true })));
			return settle(page);
		case 'switch': {
			const toggle = visible(page.getByRole('switch', { name: a }))
				.or(visible(page.getByRole('checkbox', { name: a })))
				.first();
			if (typeof b === 'boolean' && (await toggle.getAttribute('aria-checked')) === String(b))
				return;
			await click(page, toggle);
			return settle(page);
		}
		case 'slide': {
			const row = visible(page.getByRole('group').filter({ hasText: a }));
			const thumb = row.getByRole('slider').first();
			const track = await thumb.locator('xpath=..').boundingBox();
			const box = await thumb.boundingBox();
			await glideTo(page, thumb);
			await dragTo(page, track.x + track.width * b, box.y + box.height / 2 + 2, {
				duration: c ?? 1000
			});
			return settle(page);
		}
		case 'choose': {
			const row = visible(page.getByRole('group').filter({ hasText: a }));
			// The row's first button may be its help mark; the dropdown is the last.
			await click(page, row.getByRole('button').or(row.getByRole('combobox')).last());
			await pause(page, 350, 500);
			const options = page.getByRole('option');
			await click(
				page,
				typeof b === 'number' ? options.nth(b) : options.filter({ hasText: b }).first()
			);
			return settle(page);
		}
		case 'dropdown': {
			const panel = visible(page.getByRole('tabpanel'));
			await click(page, panel.locator('[role="combobox"], button[aria-haspopup]').nth(a));
			await pause(page, 350, 500);
			const options = page.getByRole('option');
			await click(
				page,
				typeof b === 'number' ? options.nth(b) : options.filter({ hasText: b }).first()
			);
			return settle(page);
		}
		case 'orbit':
			await orbit(page, a, b ?? 0);
			return pause(page, 300, 600);
		case 'night':
			return toggleNight(page);
		case 'look':
			return setLook(page, a);
		case 'scroll': {
			const panel = await visible(page.getByRole('tabpanel')).boundingBox();
			await glide(page, panel.x + panel.width * 0.5, panel.y + panel.height * 0.5);
			for (let i = 0; i < 6; i++) {
				await page.mouse.wheel(0, a / 6);
				await page.waitForTimeout(45);
			}
			return pause(page, 500, 800);
		}
		default:
			throw new Error(`Unknown storyboard step "${verb}"`);
	}
}
