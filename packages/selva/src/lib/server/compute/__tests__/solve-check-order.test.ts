/**
 * The order a solve is checked in. Each step decides what a refusal reveals or costs: access comes
 * before anything that says what a definition holds, and a share link pays only for a solve whose
 * values were accepted.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const solve = vi.hoisted(() => vi.fn());
const resolveServer = vi.hoisted(() => vi.fn());
const fetchSchema = vi.hoisted(() => vi.fn());

vi.mock('#lib/server/compute/engine.server.js', async (importOriginal) => ({
	...(await importOriginal<object>()),
	engine: {
		solve,
		definitionRef: (key: string) => ({
			key,
			load: async () => new Uint8Array(),
			outcome: { loaded: false, fromCache: false }
		}),
		largestReportedRequestBytes: () => null,
		toWebResponse: () => new Response('{}')
	}
}));
vi.mock('#lib/server/compute/serverResolver.server.js', () => ({
	serverResolver: { resolve: resolveServer, forget: () => {} }
}));
vi.mock('@selvajs/server/definitions', async (importOriginal) => ({
	...(await importOriginal<object>()),
	fetchSchemaFromCompute: fetchSchema
}));

import { ComputeServerUnconfiguredError } from '@selvajs/server/compute';
import { SYSTEM_CONTEXT } from '@selvajs/platform';
import type { UISchema } from '@selvajs/schemas';
import {
	actAs,
	anon,
	call,
	freshProviders,
	seedAcme,
	seedDefinition,
	seedShareLink,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { resetComputeRateLimit } from '#lib/server/computeRateLimit.server.js';
import { POST } from '../../../../routes/api/v1/compute/+server.js';
import { POST as solveByGuid } from '../../../../routes/api/v1/definitions/[guid]/solve/+server.js';

const schema = (source?: { kind: 'server' }) =>
	({
		name: 'Wall',
		modelUnits: 'Meters',
		inputs: [{ id: 'width', nickname: 'Width', paramType: 'Number', default: 10 }],
		outputs: [],
		layout: {
			type: 'flat',
			groups: [
				{
					items: [
						{
							type: 'input',
							widgetType: 'number',
							paramId: 'width',
							config: {},
							...(source && { source })
						}
					]
				}
			]
		}
	}) as unknown as UISchema;

let tp: TestProviders;

beforeEach(async () => {
	resetComputeRateLimit();
	solve.mockReset().mockResolvedValue({ kind: 'too_large' });
	resolveServer.mockReset().mockResolvedValue({ id: 's', serverUrl: 'http://compute.test' });
	fetchSchema.mockReset();
	tp = await freshProviders({ flags: { ENABLE_SHARING: true } });
});

afterEach(async () => {
	vi.restoreAllMocks();
	resetComputeRateLimit();
	await tp.cleanup();
});

async function setup(stored?: UISchema) {
	const cast = await seedAcme(tp);
	const def = await seedDefinition(tp, {
		projectId: cast.alicesPrivate.id,
		ownerId: cast.alice.id
	});
	const { definitions } = tp.config.data;
	if (stored) await definitions.setVersionSchema(SYSTEM_CONTEXT, def.version.id, stored);
	return { ...cast, guid: def.record.guid, versionId: def.version.id };
}

/** A version uploaded before schemas were stored with it. */
function withoutStoredSchema() {
	const { definitions } = tp.config.data;
	const getVersion = definitions.getVersion.bind(definitions);
	vi.spyOn(definitions, 'getVersion').mockImplementation(async (ctx, id) => {
		const version = await getVersion(ctx, id);
		return version && { ...version, schema: undefined };
	});
	return vi.spyOn(definitions, 'setVersionSchema');
}

describe('solve check order', () => {
	it('refuses access before a missing version or compute server can show', async () => {
		const { bob, guid } = await setup();
		resolveServer.mockRejectedValue(new ComputeServerUnconfiguredError());
		const locals = await actAs(tp, bob.id);
		const values = {};
		const versionId = '00000000-0000-4000-8000-000000000000';

		const byUrl = await call(POST, {
			locals,
			body: { values, versionId, definitionUrl: `local:${guid}` }
		});
		expect(byUrl.status).toBe(403);

		const byGuid = await call(solveByGuid, { locals, params: { guid }, body: { values } });
		expect(byGuid.status).toBe(404);
		expect(byGuid.json).toMatchObject({ message: `Definition '${guid}' not found` });
	});

	it('refuses values before charging the share link, and charges it before the server lookup', async () => {
		const { alice, guid, versionId } = await setup(schema({ kind: 'server' }));
		const { link, rawToken } = await seedShareLink(tp, {
			definitionId: guid,
			createdBy: alice.id,
			maxSolves: 5
		});
		const visit = () =>
			call(POST, {
				locals: anon(tp),
				url: `http://test.local/api/v1/compute?token=${rawToken}`,
				body: { values: { width: 1 }, definitionUrl: `local:${guid}` }
			});
		const charged = async () =>
			(await tp.config.data.shareLinks.getById(SYSTEM_CONTEXT, link.id))?.solveCount;

		expect((await visit()).status).toBe(400);
		expect(await charged()).toBe(0);

		await tp.config.data.definitions.setVersionSchema(SYSTEM_CONTEXT, versionId, schema());
		resolveServer.mockRejectedValue(new ComputeServerUnconfiguredError());
		expect((await visit()).status).toBe(503);
		expect(await charged()).toBe(1);
	});

	it('reads and stores the schema of a version that has none, then solves with it', async () => {
		const { alice, guid, versionId } = await setup();
		const store = withoutStoredSchema();
		fetchSchema.mockResolvedValue(schema());

		await call(POST, {
			locals: await actAs(tp, alice.id),
			body: { values: {}, definitionUrl: `local:${guid}` }
		});

		expect(solve.mock.calls[0][0]).toMatchObject({
			inputs: [{ id: 'width', default: 10 }],
			modelUnits: 'Meters'
		});
		expect(store).toHaveBeenCalledWith(expect.anything(), versionId, schema());
	});

	it('answers 503 without solving when that schema cannot be read', async () => {
		const { alice, guid } = await setup();
		withoutStoredSchema();
		fetchSchema.mockRejectedValue(new Error('down'));

		const res = await call(POST, {
			locals: await actAs(tp, alice.id),
			body: { values: {}, definitionUrl: `local:${guid}` }
		});

		expect(res.status).toBe(503);
		expect(solve).not.toHaveBeenCalled();
	});
});
