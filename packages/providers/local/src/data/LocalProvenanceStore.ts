import * as path from 'node:path';
import type {
	GrantSource,
	IProvenanceStore,
	ManagedTarget,
	ProvenanceRecord,
	RequestContext
} from '@selvajs/platform';
import { grantSourceId, managedTargetKey } from '@selvajs/platform';
import { CachedJsonFile } from './fsJson.js';

interface ProvenanceFile {
	version: 1;
	records: ProvenanceRecord[];
}

const empty = (): ProvenanceFile => ({ version: 1, records: [] });

const sameKey = (r: ProvenanceRecord, userId: string, target: ManagedTarget) =>
	r.userId === userId && managedTargetKey(r.target) === managedTargetKey(target);

const inOrg = (r: ProvenanceRecord, orgId: string) =>
	(r.target.kind === 'org' || r.target.kind === 'project') && r.target.orgId === orgId;

/** `provenance.json` under `DATA_PATH`. One process, like every local store. */
export class LocalProvenanceStore implements IProvenanceStore {
	private readonly file: CachedJsonFile<ProvenanceFile>;

	static fromEnv(env: Record<string, string | undefined>): LocalProvenanceStore {
		if (!env.DATA_PATH) throw new Error('Missing required env var: DATA_PATH');
		return new LocalProvenanceStore(path.join(env.DATA_PATH, 'provenance.json'));
	}

	constructor(filePath: string) {
		this.file = new CachedJsonFile(filePath, empty);
	}

	async listForUser(_ctx: RequestContext, userId: string): Promise<ProvenanceRecord[]> {
		return this.select((r) => r.userId === userId);
	}

	async get(
		_ctx: RequestContext,
		userId: string,
		target: ManagedTarget
	): Promise<ProvenanceRecord | null> {
		return (await this.select((r) => sameKey(r, userId, target)))[0] ?? null;
	}

	async listForOrg(_ctx: RequestContext, orgId: string): Promise<ProvenanceRecord[]> {
		return this.select((r) => inOrg(r, orgId));
	}

	async listForProject(_ctx: RequestContext, projectId: string): Promise<ProvenanceRecord[]> {
		return this.select((r) => r.target.kind === 'project' && r.target.projectId === projectId);
	}

	async put(_ctx: RequestContext, record: ProvenanceRecord): Promise<void> {
		const file = await this.file.get();
		const copy = structuredClone(record);
		const idx = file.records.findIndex((r) => sameKey(r, record.userId, record.target));
		if (idx === -1) file.records.push(copy);
		else file.records[idx] = copy;
		await this.file.write(file);
	}

	async delete(_ctx: RequestContext, userId: string, target: ManagedTarget): Promise<void> {
		await this.remove((r) => sameKey(r, userId, target));
	}

	async usersWithSource(_ctx: RequestContext, source: GrantSource): Promise<string[]> {
		const id = grantSourceId(source);
		const { records } = await this.file.get();
		const users = records
			.filter((r) => r.sources.some((s) => grantSourceId(s.source) === id))
			.map((r) => r.userId);
		return [...new Set(users)];
	}

	async deleteForProject(_ctx: RequestContext, projectId: string): Promise<void> {
		await this.remove((r) => r.target.kind === 'project' && r.target.projectId === projectId);
	}

	async deleteForOrg(_ctx: RequestContext, orgId: string): Promise<void> {
		await this.remove((r) => inOrg(r, orgId));
	}

	async eraseUser(_ctx: RequestContext, userId: string): Promise<void> {
		await this.remove((r) => r.userId === userId);
	}

	private async select(match: (r: ProvenanceRecord) => boolean): Promise<ProvenanceRecord[]> {
		const { records } = await this.file.get();
		return records.filter(match).map((r) => structuredClone(r));
	}

	private async remove(match: (r: ProvenanceRecord) => boolean): Promise<void> {
		const file = await this.file.get();
		const before = file.records.length;
		file.records = file.records.filter((r) => !match(r));
		if (file.records.length !== before) await this.file.write(file);
	}
}
