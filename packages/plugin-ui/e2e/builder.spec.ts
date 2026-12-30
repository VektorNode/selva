import { test, expect } from '@playwright/test';
import { getLayoutItems, type UISchema } from '@selvajs/schemas';

import { STUB_PORT, STUB_SECRET } from './ws-stub';

// Smoke: /builder loads a schema from the WebSocket stub and renders the editor. Proves the
// route boots, GrasshopperSource connects to the stub, requestInitialData round-trips, and the
// builder paints — without a live Grasshopper.

const SESSION = 'e2e-session';

test.describe('/builder', () => {
	test('connects to the stub and renders the schema editor', async ({ page }) => {
		await page.goto(`/builder?session=${SESSION}&wsPort=${STUB_PORT}#s=${STUB_SECRET}`);

		// Title chrome from AppShell.
		await expect(page.getByRole('button', { name: 'Schema Builder' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Interactive Preview' })).toBeVisible();

		// The loading state must clear once initialData arrives from the stub.
		await expect(page.getByText('Loading schema...')).toBeHidden({ timeout: 15_000 });

		// The editor painted: the save action and the stub schema's tab ("Main") are present.
		await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
		await expect(page.getByText('Main').first()).toBeVisible({ timeout: 10_000 });
	});

	test('drops the secret from the address bar and still reconnects after a reload', async ({
		page
	}) => {
		await page.goto(`/builder?session=${SESSION}&wsPort=${STUB_PORT}#s=${STUB_SECRET}`);
		await expect(page.getByText('Main').first()).toBeVisible({ timeout: 15_000 });
		await expect(page).not.toHaveURL(/#s=/);

		await page.reload();
		await expect(page.getByText('Main').first()).toBeVisible({ timeout: 15_000 });
	});

	test('saves the schema through the stub', async ({ page }) => {
		const saved: UISchema[] = [];
		page.on('websocket', (ws) =>
			ws.on('framesent', (frame) => {
				if (typeof frame.payload !== 'string') return;
				const message = JSON.parse(frame.payload) as { type?: string; schema?: UISchema };
				if (message.type === 'saveSchema' && message.schema) saved.push(message.schema);
			})
		);
		await page.goto(`/builder?session=${SESSION}&wsPort=${STUB_PORT}#s=${STUB_SECRET}`);
		await expect(page.getByText('Loading schema...')).toBeHidden({ timeout: 15_000 });

		await page.getByRole('button', { name: 'Save', exact: true }).click();

		// The stub acks with schemaSaved -> success toast.
		await expect(page.getByText(/saved successfully/i)).toBeVisible({ timeout: 10_000 });
		// What reached Grasshopper is the schema the builder holds, params and layout included.
		expect(saved).toHaveLength(1);
		expect(saved[0].inputs.map((input) => input.id)).toEqual(['in-count', 'in-timber']);
		expect(saved[0].outputs.map((output) => output.id)).toEqual(['out-area']);
		expect(getLayoutItems(saved[0]).map((item) => item.id)).toEqual(['item-1', 'item-2']);
	});

	test('saves the units picked under Solve in, and drops them on the default', async ({ page }) => {
		const saved: UISchema[] = [];
		page.on('websocket', (ws) =>
			ws.on('framesent', (frame) => {
				if (typeof frame.payload !== 'string') return;
				const message = JSON.parse(frame.payload) as { type?: string; schema?: UISchema };
				if (message.type === 'saveSchema' && message.schema) saved.push(message.schema);
			})
		);
		await page.goto(`/builder?session=${SESSION}&wsPort=${STUB_PORT}#s=${STUB_SECRET}`);
		await expect(page.getByText('Loading schema...')).toBeHidden({ timeout: 15_000 });
		await page.getByRole('tab', { name: 'App', exact: true }).click();

		const units = page.locator('#model-units');
		const documentNote = page.getByText('The open Rhino document is in metres');
		await expect(units).toHaveText('Millimetres (default)');
		await expect(documentNote).toBeVisible();

		await units.click();
		await page.getByRole('option', { name: 'Metres', exact: true }).click();
		await expect(documentNote).toBeHidden();
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await expect.poll(() => saved.length).toBe(1);
		expect(saved[0].modelUnits).toBe('Meters');

		await units.click();
		await page.getByRole('option', { name: 'Millimetres (default)' }).click();
		await expect(documentNote).toBeVisible();
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await expect.poll(() => saved.length).toBe(2);
		expect(saved[1]).not.toHaveProperty('modelUnits');
	});

	test('refuses to connect without the secret from Grasshopper', async ({ page }) => {
		await page.goto(`/builder?session=${SESSION}&wsPort=${STUB_PORT}`);
		await expect(page.getByText(/Open this page from Grasshopper/)).toBeVisible({
			timeout: 15_000
		});
	});

	test('reports a link the plugin refused', async ({ page }) => {
		await page.goto(`/builder?session=${SESSION}&wsPort=${STUB_PORT}#s=stale`);
		await expect(page.getByText(/Grasshopper refused this link/)).toBeVisible({ timeout: 15_000 });
	});

	test('search reaches a placed parameter and a setting in a closed panel', async ({ page }) => {
		await page.goto(`/builder?session=${SESSION}&wsPort=${STUB_PORT}#s=${STUB_SECRET}`);
		await expect(page.getByRole('button', { name: 'Search the builder' })).toBeEnabled({
			timeout: 15_000
		});

		const box = page.getByRole('combobox', { name: 'Search the builder' });
		await page.keyboard.press('Control+k');
		await box.fill('count');
		await page.keyboard.press('Enter');
		await expect(box).toBeHidden();
		await expect(
			page.locator('[data-builder-item-id="item-1"]').getByRole('button', {
				name: 'Collapse details'
			})
		).toBeVisible();

		await page.keyboard.press('Control+k');
		await box.fill('background');
		await page.keyboard.press('Enter');
		await expect(page.locator('#viewer-background')).toBeFocused();
	});

	test('gives a value-list option an icon from the bundled set', async ({ page }) => {
		await page.goto(`/builder?session=${SESSION}&wsPort=${STUB_PORT}#s=${STUB_SECRET}`);
		await expect(page.getByText('Loading schema...')).toBeHidden({ timeout: 15_000 });

		const card = page.locator('[data-builder-item-id="item-2"]');
		await card.getByRole('button', { name: 'Expand details' }).click();
		await expect(card.getByRole('button', { name: 'Buttons' })).toHaveClass(/bg-primary/);

		await card.getByRole('button', { name: 'Picture for Larch' }).click();
		await page.getByRole('textbox', { name: 'Search icons' }).fill('trees');
		await page.getByRole('button', { name: 'trees', exact: true }).click();

		await expect(
			card.getByRole('button', { name: 'Picture for Larch' }).locator('svg path')
		).toHaveAttribute('d', /.+/);
		await expect(card.getByRole('button', { name: 'Remove the picture from Larch' })).toBeVisible();
	});
});
