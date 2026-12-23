import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { DataTree } from '@selvajs/compute/grasshopper';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { SolveInput } from '../../shared/solve-input.js';
import { SolveEngine } from '../solve-engine.js';

/**
 * Rhino.Compute as far as inputs go: the document stays open between requests, and a request sets
 * only the inputs it names. Each answer echoes what every input holds.
 */
function warmCompute(): Server {
	const held = new Map<string, DataTree['InnerTree']>();
	return createServer((req, res) => {
		let body = '';
		req.on('data', (chunk) => (body += chunk));
		req.on('end', () => {
			res.setHeader('Content-Type', 'application/json');
			if (req.method !== 'POST') return res.end('{}');
			for (const tree of JSON.parse(body).values as DataTree[]) {
				held.set(tree.ParamName, tree.InnerTree);
			}
			const values = [...held].map(([ParamName, InnerTree]) => ({ ParamName, InnerTree }));
			res.end(JSON.stringify({ pointer: 'md5_1', values }));
		});
	});
}

const inputs = [
	{ id: 'g', nickname: 'Outline', paramType: 'geometry' },
	{ id: 't', nickname: 'Label', paramType: 'text' },
	{ id: 'w', nickname: 'Width', paramType: 'number', default: 10 }
] as SolveInput[];

describe('two solves of one open document', () => {
	let compute: Server;
	let engine: SolveEngine;
	let serverUrl: string;

	beforeAll(async () => {
		compute = warmCompute();
		await new Promise<void>((resolve) => compute.listen(0, '127.0.0.1', resolve));
		serverUrl = `http://127.0.0.1:${(compute.address() as AddressInfo).port}`;
		engine = new SolveEngine({
			limits: {
				computeResponseMaxBytes: 1e6,
				computeServerCachesolve: false,
				computeMaxQueueDepth: 0,
				computeQueueWaitMs: 0,
				computeDefinitionCacheBytes: 1e6,
				computeSolveCacheBytes: 1e6
			}
		});
	});

	afterAll(() => {
		engine.evictServer('compute');
		compute.closeAllConnections();
		return new Promise((resolve) => compute.close(resolve));
	});

	/** What each input held during the solve. */
	async function solve(values: Record<string, unknown>) {
		const outcome = await engine.solve({
			server: { id: 'compute', serverUrl },
			definitionSource: new Uint8Array([1]),
			definitionKey: 'definition',
			inputs,
			values,
			signal: new AbortController().signal
		});
		if (outcome.kind !== 'ok') throw new Error(`solve ended as ${outcome.kind}`);
		const answer = JSON.parse(String(outcome.envelope.body)) as { values: DataTree[] };
		return Object.fromEntries(
			answer.values.map((tree) => [
				tree.ParamName,
				Object.values(tree.InnerTree)
					.flat()
					.map((item) => item.data)
			])
		);
	}

	it('never carries a value into a solve that leaves the input empty', async () => {
		expect(await solve({ g: 'outline of A', t: 'label of A', w: 25 })).toEqual({
			Outline: ['outline of A'],
			Label: ['label of A'],
			Width: [25]
		});
		expect(await solve({ t: 'label of B' })).toEqual({
			Outline: [],
			Label: ['label of B'],
			Width: [10]
		});
	});
});
