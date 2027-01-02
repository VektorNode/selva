import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../api-client.js';

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

afterEach(() => fetchMock.mockReset());

const answer = (status: number, body: string | null) =>
	fetchMock.mockResolvedValueOnce(new Response(body, { status }));

const sent = () => fetchMock.mock.calls[0][1]!;

describe('what it sends', () => {
	it('sends an object as JSON', async () => {
		answer(200, '{}');
		await apiRequest('/api/v1/projects', { method: 'POST', body: { name: 'Shelves' } });
		expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/projects');
		expect(sent()).toEqual({
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: '{"name":"Shelves"}'
		});
	});

	it('sends a null body as JSON null', async () => {
		answer(200, 'null');
		await apiRequest('/x', { method: 'PUT', body: null });
		expect(sent().body).toBe('null');
	});

	it('leaves the content type of a form to the browser', async () => {
		answer(200, '{}');
		const form = new FormData();
		await apiRequest('/x', { method: 'POST', body: form });
		expect(sent()).toEqual({ method: 'POST', body: form });
	});

	it('sends a GET without a body by default', async () => {
		answer(200, '{}');
		await apiRequest('/x');
		expect(sent()).toEqual({ method: 'GET' });
	});
});

describe('a success', () => {
	it('answers the parsed body', async () => {
		answer(201, '{"id":"p1"}');
		expect(await apiRequest<{ id: string }>('/x')).toEqual({
			ok: true,
			status: 201,
			body: { id: 'p1' }
		});
	});

	it('answers no body for a 204', async () => {
		answer(204, null);
		expect(await apiRequest('/x')).toEqual({ ok: true, status: 204, body: undefined });
	});

	it('is a failure when the body is not JSON, such as a proxy’s login page', async () => {
		answer(200, '<html>');
		expect(await apiRequest('/x', { fallback: 'Failed to save' })).toMatchObject({
			ok: false,
			status: 200,
			message: 'Failed to save'
		});
	});
});

describe('a failure', () => {
	it('shows the server’s message, and keeps its code and details', async () => {
		answer(
			403,
			'{"message":"Connect first","code":"DIRECTORY_CONSENT_REQUIRED","details":{"startUrl":"/go"}}'
		);
		expect(await apiRequest('/x', { fallback: 'The request failed' })).toEqual({
			ok: false,
			status: 403,
			message: 'Connect first',
			code: 'DIRECTORY_CONSENT_REQUIRED',
			details: { startUrl: '/go' }
		});
	});

	it('reads `error` when there is no message', async () => {
		answer(400, '{"error":"Not allowed"}');
		expect(await apiRequest('/x')).toMatchObject({ message: 'Not allowed' });
	});

	it.each([
		['an empty body', null],
		['HTML from a proxy', '<html>502</html>'],
		['JSON null', 'null'],
		['an empty message', '{"message":""}'],
		['an `error` that is not text', '{"error":{"message":"nested"}}']
	])('falls back on %s', async (_, body) => {
		answer(502, body);
		expect(await apiRequest('/x', { fallback: 'Failed to save' })).toMatchObject({
			ok: false,
			status: 502,
			message: 'Failed to save'
		});
	});

	it('names the status when the caller gives no fallback', async () => {
		answer(502, null);
		expect(await apiRequest('/x')).toMatchObject({ message: 'The server answered 502' });
	});

	it('passes the status to a fallback function', async () => {
		answer(413, null);
		const fallback = (status: number | null) => `Upload failed (${status})`;
		expect(await apiRequest('/x', { fallback })).toMatchObject({ message: 'Upload failed (413)' });
	});

	it('answers instead of throwing when the network is down', async () => {
		fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
		expect(await apiRequest('/x')).toEqual({
			ok: false,
			status: null,
			message: 'Could not reach the server.'
		});
		expect(await apiRequest('/x', { fallback: 'Failed to save' })).toMatchObject({
			message: 'Failed to save'
		});
	});
});
