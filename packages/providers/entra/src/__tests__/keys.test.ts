import { describe, expect, it } from 'vitest';
import { SignJWT, exportJWK, generateKeyPair, type JWK } from 'jose';
import { EntraKeys } from '../keys.js';

async function keyPair(kid: string) {
	const { publicKey, privateKey } = await generateKeyPair('RS256');
	const jwk: JWK = { ...(await exportJWK(publicKey)), kid, alg: 'RS256' };
	const sign = () =>
		new SignJWT({ sub: 'x' })
			.setProtectedHeader({ alg: 'RS256', kid })
			.setIssuedAt()
			.setExpirationTime('5m')
			.sign(privateKey);
	return { jwk, sign };
}

function keysEndpoint(served: () => JWK[]) {
	const calls = { count: 0 };
	const fetchImpl = (async () => {
		calls.count++;
		return new Response(JSON.stringify({ keys: served() }), { status: 200 });
	}) as typeof fetch;
	return { calls, fetchImpl };
}

describe('EntraKeys', () => {
	it('reads the keys once for 50 tokens with unknown kids, serial and parallel', async () => {
		const known = await keyPair('known');
		const stranger = await keyPair('made-up');
		const { calls, fetchImpl } = keysEndpoint(() => [known.jwk]);
		const keys = new EntraKeys('tenant', fetchImpl);

		await keys.verify(await known.sign(), {});
		expect(calls.count).toBe(1);

		const token = await stranger.sign();
		for (let i = 0; i < 30; i++) await expect(keys.verify(token, {})).rejects.toThrow();
		await Promise.all(
			Array.from({ length: 20 }, () => expect(keys.verify(token, {})).rejects.toThrow())
		);
		expect(calls.count).toBe(1);
	});

	it('finds a rolled key after the cooldown', async () => {
		const old = await keyPair('old');
		const rolled = await keyPair('rolled');
		let served = [old.jwk];
		const { calls, fetchImpl } = keysEndpoint(() => served);
		let now = 1_000_000;
		const keys = new EntraKeys('tenant', fetchImpl, () => now);

		await keys.verify(await old.sign(), {});
		served = [old.jwk, rolled.jwk];
		await expect(keys.verify(await rolled.sign(), {})).rejects.toThrow();
		expect(calls.count).toBe(1);

		now += 31_000;
		await expect(keys.verify(await rolled.sign(), {})).resolves.toBeDefined();
		expect(calls.count).toBe(2);
	});

	it('keeps the old keys when a forced read fails', async () => {
		const known = await keyPair('known');
		const stranger = await keyPair('made-up');
		let fail = false;
		let count = 0;
		const fetchImpl = (async () => {
			count++;
			return fail
				? new Response('down', { status: 503 })
				: new Response(JSON.stringify({ keys: [known.jwk] }), { status: 200 });
		}) as typeof fetch;
		let now = 1_000_000;
		const keys = new EntraKeys('tenant', fetchImpl, () => now);

		await keys.verify(await known.sign(), {});
		fail = true;
		now += 31_000;
		await expect(keys.verify(await stranger.sign(), {})).rejects.toThrow(/no applicable key/i);
		await expect(keys.verify(await stranger.sign(), {})).rejects.toThrow(/no applicable key/i);
		expect(count).toBe(2);
		await expect(keys.verify(await known.sign(), {})).resolves.toBeDefined();
	});
});
