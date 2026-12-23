import { composeManifest, defineSetting } from '@selvajs/platform/config';

/** Read only when `SELVA_AUTH_PROVIDER=entra`, so the IDs and the secret are required here. */
export const ENTRA_SETTINGS = composeManifest([
	defineSetting({
		key: 'ENTRA_TENANT_ID',
		label: 'Entra tenant',
		type: 'string',
		required: true,
		onInvalid: 'fail',
		class: 'bootstrap',
		summary: true,
		description: 'Directory (tenant) ID of the Microsoft Entra tenant people sign in to.',
		impact:
			'Another tenant’s ID signs in other people: Selva refuses to start while entra-links.json names a different one.'
	}),
	defineSetting({
		key: 'ENTRA_CLIENT_ID',
		label: 'Entra application',
		type: 'string',
		required: true,
		onInvalid: 'fail',
		class: 'bootstrap',
		description: 'Application (client) ID of the app registration Selva signs in with.'
	}),
	defineSetting({
		key: 'ENTRA_CLIENT_SECRET',
		label: 'Entra client secret',
		type: 'string',
		required: true,
		onInvalid: 'fail',
		class: 'secret',
		sensitive: true,
		description: 'Client secret of that app registration, for the code exchange.'
	}),
	defineSetting({
		key: 'ENTRA_ORIGINS',
		label: 'Entra sign-in addresses',
		type: 'list',
		default: [],
		onInvalid: 'fail',
		class: 'bootstrap',
		description:
			'Every address people sign in on, comma-separated, each with its /auth/oauth/callback registered. Empty: ORIGIN.',
		impact:
			'With more than one, leave ORIGIN unset and set PROTOCOL_HEADER and HOST_HEADER. An address missing here can’t sign in.'
	}),
	defineSetting({
		key: 'ENTRA_API_IDENTIFIER',
		label: 'Entra API identifier',
		type: 'string',
		default: '',
		onInvalid: 'fail',
		class: 'bootstrap',
		description:
			'Resource prefix of the Selva.Mcp and Selva.Grasshopper scopes. Empty: ENTRA_CLIENT_ID. Set it to the Application ID URI only if the tenant refuses the client id form.',
		impact: 'A wrong value makes every MCP and Grasshopper sign-in fail at Microsoft.'
	}),
	defineSetting({
		key: 'ENTRA_PASSWORD_LOGIN',
		label: 'Password sign-in',
		type: 'bool',
		default: false,
		onInvalid: 'fail',
		class: 'bootstrap',
		summary: true,
		description:
			'Lets accounts with a password and no Entra link sign in at /login: the way back in when Microsoft sign-in is broken.',
		impact:
			'While on, the password admin skips Entra’s MFA and Conditional Access. Turn it off once Microsoft sign-in works.'
	}),
	defineSetting({
		key: 'ENTRA_DEV_AUTHORITY',
		label: 'Development authority',
		type: 'string',
		default: '',
		onInvalid: 'fail',
		class: 'bootstrap',
		description:
			'Development only: the origin of a fake Entra tenant on this machine (`pnpm sandbox entra`). Empty: Microsoft.',
		impact:
			'Set, Selva trusts that server to say who signs in. Only localhost, 127.0.0.1, [::1] and host.docker.internal are accepted.'
	})
]);
