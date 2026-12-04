import { createHash } from 'node:crypto';
import commonPasswordDigests from './common-password-digests.txt?raw';

const MINIMUM_LENGTH = 15;
const commonPasswords = new Set(commonPasswordDigests.match(/^[a-f0-9]{32}$/gm));

export function passwordPolicyError(password: string): string | undefined {
	if ([...password].length < MINIMUM_LENGTH) {
		return `Password must be at least ${MINIMUM_LENGTH} characters.`;
	}
	const digest = createHash('sha256')
		.update(password.normalize('NFC').toLowerCase())
		.digest('hex')
		.slice(0, 32);
	if (commonPasswords.has(digest)) {
		return 'This password is commonly used or appears in a known breach. Choose a different password.';
	}
}
