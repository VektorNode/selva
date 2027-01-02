/**
 * Runs a store's supabase-js calls against PGlite, so a conformance suite needs no live stack.
 * This answers the slice of PostgREST the stores send: reads with filters, order, paging, exact
 * counts and to-one embeds, single-row writes and upserts, and RPCs. Anything else throws, rather
 * than answering wrong.
 */

import type { PGlite } from '@electric-sql/pglite';
import { createClient } from '@supabase/supabase-js';
import type { RequestContext } from '@selvajs/platform';
import type { ClientBundle, SchemaClient, SelvaSchemaClient } from '../client.js';
import { asRole, type Claims } from './pglite-harness.js';

const IDENT = /^[a-z_][a-z0-9_]*$/;
/** The requested table's alias in every statement, so its columns can't clash with an embed's. */
const ROOT = 't';

/** `table.embedded`: the columns that join them. PostgREST reads these from the catalog. */
const EMBED_JOINS: Record<string, { from: string; to: string }> = {
	'definitions.projects': { from: 'project_id', to: 'id' },
	'org_members.orgs': { from: 'org_id', to: 'id' },
	'share_links.definitions': { from: 'definition_guid', to: 'guid' }
};

function ident(name: string): string {
	if (!IDENT.test(name)) throw new Error(`pglite-postgrest: unsupported identifier '${name}'`);
	return name;
}

/** `col` on the requested table, or `embed.col`. */
function column(name: string): string {
	const parts = name.split('.').map(ident);
	return parts.length === 1 ? `${ROOT}.${parts[0]}` : parts.join('.');
}

interface Query {
	params: unknown[];
	where: string;
	columns: string;
	joins: string;
	order: string;
	page: string;
}

/** One `op.operand` filter as SQL. `bind` adds a parameter and returns its placeholder. */
function condition(col: string, filter: string, bind: (value: unknown) => string): string {
	const dot = filter.indexOf('.');
	const op = filter.slice(0, dot);
	const operand = filter.slice(dot + 1);
	if (op === 'not') return `not (${condition(col, operand, bind)})`;
	if (op === 'eq') return `${col}::text = ${bind(operand)}`;
	if (op === 'neq') return `${col}::text <> ${bind(operand)}`;
	// Only timestamps are compared by range.
	if (op === 'gt') return `${col} > ${bind(operand)}::text::timestamptz`;
	if (op === 'is' && operand === 'null') return `${col} is null`;
	if (op === 'in') {
		const list = operand
			.replace(/^\(|\)$/g, '')
			.split(',')
			.map((v) => v.replace(/^"|"$/g, ''));
		return `${col}::text = any(${bind(list)})`;
	}
	throw new Error(`pglite-postgrest: unsupported filter ${col}=${filter}`);
}

/** `(a.is.null,b.gt.x)`: conditions without nesting. */
function anyOf(value: string, bind: (value: unknown) => string): string {
	const terms = value
		.replace(/^\(|\)$/g, '')
		.split(',')
		.map((term) => {
			const dot = term.indexOf('.');
			return condition(column(term.slice(0, dot)), term.slice(dot + 1), bind);
		});
	return `(${terms.join(' or ')})`;
}

function parseSelect(table: string, select: string): Pick<Query, 'columns' | 'joins'> {
	if (select === '*') return { columns: `${ROOT}.*`, joins: '' };
	const joins: string[] = [];
	// Splits on the commas outside an embed's parentheses.
	const columns = select.split(/,(?![^(]*\))/).map((item) => {
		const embed = /^(?:(\w+):)?(\w+)!inner\(([^)]*)\)$/.exec(item);
		if (!embed) return column(item);
		const target = ident(embed[2]);
		const alias = ident(embed[1] ?? target);
		const join = EMBED_JOINS[`${table}.${target}`];
		if (!join) throw new Error(`pglite-postgrest: no join from '${table}' to '${target}'`);
		joins.push(` join selva.${target} as ${alias} on ${alias}.${join.to} = ${ROOT}.${join.from}`);
		const fields = embed[3].split(',').map((f) => `'${ident(f)}', ${alias}.${f}`);
		return `json_build_object(${fields.join(', ')}) as ${alias}`;
	});
	return { columns: columns.join(', '), joins: joins.join('') };
}

function parseQuery(table: string, url: URL): Query {
	const params: unknown[] = [];
	const bind = (value: unknown) => `$${params.push(value)}`;
	const where: string[] = [];
	const page: string[] = [];
	let selected = parseSelect(table, '*');
	let order = '';
	for (const [key, value] of url.searchParams) {
		if (key === 'select') {
			selected = parseSelect(table, value);
		} else if (key === 'order') {
			const terms = value.split(',').map((term) => {
				const [col, dir] = term.split('.');
				return `${column(col)} ${dir === 'desc' ? 'desc' : 'asc'}`;
			});
			order = ` order by ${terms.join(', ')}`;
		} else if (key === 'limit' || key === 'offset') {
			page.push(` ${key} ${Number(value)}`);
		} else if (key === 'or') {
			where.push(anyOf(value, bind));
		} else if (key !== 'on_conflict') {
			where.push(condition(column(key), value, bind));
		}
	}
	return {
		...selected,
		params,
		where: where.length ? ` where ${where.join(' and ')}` : '',
		order,
		page: page.join('')
	};
}

interface Write {
	body: unknown;
	returning: string;
	/** The conflict target of an upsert; a plain insert has none. */
	onConflict: string | null;
}

function buildSql(method: string, table: string, q: Query, write: Write): string {
	const target = `selva.${table} as ${ROOT}`;
	if (method === 'GET') {
		return `select ${q.columns} from ${target}${q.joins}${q.where}${q.order}${q.page}`;
	}
	if (method === 'DELETE') return `delete from ${target}${q.where}${write.returning}`;
	if (method !== 'POST' && method !== 'PATCH') {
		throw new Error(`pglite-postgrest: unsupported method ${method}`);
	}
	if (Array.isArray(write.body)) throw new Error('pglite-postgrest: unsupported bulk write');
	const row = write.body as Record<string, unknown>;
	const keys = Object.keys(row).map(ident);
	const slots = keys.map((k) => `$${q.params.push(row[k])}`);
	if (method === 'PATCH') {
		const set = keys.map((k, i) => `${k} = ${slots[i]}`).join(', ');
		return `update ${target} set ${set}${q.where}${write.returning}`;
	}
	const conflictKeys = write.onConflict?.split(',').map(ident);
	const merged = keys.filter((k) => !conflictKeys?.includes(k));
	const upsert = conflictKeys
		? ` on conflict (${conflictKeys.join(', ')}) do update set ${merged.map((k) => `${k} = excluded.${k}`).join(', ')}`
		: '';
	return `insert into ${target} (${keys.join(', ')}) values (${slots.join(', ')})${upsert}${write.returning}`;
}

/** A function returning rows answers with an array; any other answers with its bare value. */
async function callRpc(
	db: PGlite,
	name: string,
	args: Record<string, unknown>,
	role: string,
	claims: Claims
): Promise<unknown> {
	const { rows: found } = await db.query<{ returns_rows: boolean }>(
		`select proretset as returns_rows from pg_proc
		 where proname = $1 and pronamespace = 'selva'::regnamespace`,
		[name]
	);
	if (found.length !== 1) throw new Error(`pglite-postgrest: no single function '${name}'`);
	const keys = Object.keys(args).map(ident);
	const slots = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
	const sql = `select * from selva.${name}(${slots})`;
	const values = keys.map((k) => args[k]);
	const rows = await asRole<Record<string, unknown>>(db, role, sql, values, claims);
	return found[0].returns_rows ? rows : (rows[0]?.[name] ?? null);
}

function errorResponse(err: unknown): Response {
	const e = err as { code?: string; message?: string; detail?: string };
	// The shim's own refusals carry no SQLSTATE, and must not read as a database answer.
	if (!e.code) throw err;
	const status = e.code === '23505' || e.code === '23503' ? 409 : e.code === '42501' ? 403 : 400;
	return Response.json(
		{ code: e.code, message: e.message, details: e.detail ?? null, hint: null },
		{ status }
	);
}

/** A bearer of `service` runs as `service_role`, `anon` as `anon`, any other as the `sub` of an `authenticated` request. */
function postgrestFetch(db: PGlite): typeof fetch {
	return async (input, init) => {
		const url = new URL(input instanceof Request ? input.url : String(input));
		const requested = (init?.method ?? 'GET').toUpperCase();
		const method = requested === 'HEAD' ? 'GET' : requested;
		const headers = new Headers(init?.headers);
		const prefer = headers.get('prefer') ?? '';
		const token = (headers.get('authorization') ?? '').replace(/^Bearer\s*/i, '');
		// supabase-js sends its key as the bearer when no session is set.
		const role =
			token === 'service' ? 'service_role' : token && token !== 'anon' ? 'authenticated' : 'anon';
		const claims: Claims = role === 'authenticated' ? { sub: token } : {};
		const path = url.pathname.replace(/^\/rest\/v1\//, '');
		const body = init?.body ? JSON.parse(String(init.body)) : {};

		if (path.startsWith('rpc/')) {
			try {
				return Response.json(await callRpc(db, ident(path.slice(4)), body, role, claims));
			} catch (err) {
				return errorResponse(err);
			}
		}

		const table = ident(path);
		const q = parseQuery(table, url);
		const wantsRows = method === 'GET' || prefer.includes('return=representation');
		const onConflict = prefer.includes('resolution=merge-duplicates')
			? (url.searchParams.get('on_conflict') ?? (await primaryKey(db, table)))
			: null;
		const filterParams = [...q.params];
		const returning = wantsRows ? ` returning ${q.columns}` : '';
		const sql = buildSql(method, table, q, { body, returning, onConflict });

		try {
			const rows = await asRole(db, role, sql, q.params, claims);
			const answer: ResponseInit = {
				status: method === 'POST' ? 201 : wantsRows ? 200 : 204
			};
			if (method === 'GET' && prefer.includes('count=exact')) {
				const countSql = `select count(*)::int as n from selva.${table} as ${ROOT}${q.joins}${q.where}`;
				const [{ n }] = await asRole<{ n: number }>(db, role, countSql, filterParams, claims);
				answer.headers = { 'content-range': `*/${n}` };
			}
			return wantsRows && requested !== 'HEAD'
				? Response.json(rows, answer)
				: new Response(null, answer);
		} catch (err) {
			return errorResponse(err);
		}
	};
}

async function primaryKey(db: PGlite, table: string): Promise<string> {
	const { rows } = await db.query<{ attname: string }>(
		`select a.attname from pg_index i
		 join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
		 where i.indisprimary and i.indrelid = $1::regclass`,
		[`selva.${table}`]
	);
	return rows.map((r) => r.attname).join(',');
}

/** A `ClientBundle` over PGlite. A session token is the id of the user it signs in as. */
export function pgliteClientBundle(db: PGlite): ClientBundle {
	const fetchImpl = postgrestFetch(db);
	const client = (token?: string) =>
		createClient('http://pglite.test', 'anon', {
			db: { schema: 'selva' },
			auth: { persistSession: false, autoRefreshToken: false },
			global: {
				fetch: fetchImpl,
				headers: token ? { Authorization: `Bearer ${token}` } : {}
			}
		});
	const serviceClient = client('service') as SelvaSchemaClient;
	return {
		serviceClient,
		forRequest(ctx: RequestContext): SchemaClient {
			if (ctx.system) return serviceClient;
			const adapter = ctx.adapterContext as { sessionToken?: string } | undefined;
			return client(adapter?.sessionToken);
		}
	};
}
