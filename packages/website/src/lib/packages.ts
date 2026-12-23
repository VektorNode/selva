// The @selvajs/* workspace packages shown on /packages. STRUCTURE.md is
// authoritative for what each package is; keep these descriptions consistent with it.

// Descriptions are written for someone evaluating Selva, not for someone who
// already works on it: say what the piece does, not which framework it uses.

export interface PackageInfo {
	/** Package name shown on the card. */
	name: string;
	/** One-line role. */
	tagline: string;
	/** A sentence or two of what it's for and when you'd reach for it. */
	description: string;
	/** Grouping for the packages page layout. */
	category: 'App & UI' | 'Core libraries' | 'Providers' | 'Tooling';
	/** Short badge, e.g. what the piece is. */
	badge?: string;
	/** Shown in the landing-page teaser. Keep this to a handful. */
	featured?: boolean;
	/** Workspace folder, relative to the repo root. Its README is the package's reference doc. */
	dir: string;
	/** Published to npm. Workspace-internal packages have no npm page to link to. */
	published?: boolean;
	/** Site path to a generated Typedoc reference, e.g. '/docs/api/compute'. Only set where one is built. */
	apiDocsPath?: string;
}

const REPO = 'https://github.com/VektorNode/selva/blob/main';

/** Link to a package's README — the authoritative reference for its API. */
export function readmeUrl(pkg: PackageInfo): string {
	return `${REPO}/${pkg.dir}/README.md`;
}

/** Link to a package's npm page, or null when it isn't published. */
export function npmUrl(pkg: PackageInfo): string | null {
	return pkg.published ? `https://www.npmjs.com/package/${pkg.name}` : null;
}

/** Link to a package's generated API reference, or null when it doesn't have one. */
export function apiDocsUrl(pkg: PackageInfo): string | null {
	return pkg.apiDocsPath ?? null;
}

export const packages: PackageInfo[] = [
	// ── App & UI ──────────────────────────────────────────────────────────────
	{
		name: '@selvajs/selva',
		dir: 'packages/selva',
		published: true,
		tagline: 'The web app you deploy',
		description:
			'Loads the form layout saved in the .gh file, draws the controls from it, and solves through Rhino.Compute.',
		category: 'App & UI',
		badge: 'Web app',
		featured: true
	},
	{
		name: '@selvajs/plugin-ui',
		dir: 'packages/plugin-ui',
		tagline: 'Where you design the form',
		description:
			'Opens from the Grasshopper plugin, in a Rhino panel or the browser. Drag parameters into tabs and groups, then try the form against the live definition. The layout is saved in the .gh file.',
		category: 'App & UI',
		badge: 'Part of the plugin',
		featured: true
	},
	{
		name: '@selvajs/ui',
		dir: 'packages/ui',
		published: true,
		tagline: 'Buttons, inputs & theming',
		description:
			'The component library behind both the deployed site and the layout tool: the input controls, the design tokens, and the light/dark theme runtime.',
		category: 'App & UI',
		badge: 'Design system'
	},

	// ── Core libraries ────────────────────────────────────────────────────────
	{
		name: '@selvajs/compute',
		dir: 'packages/compute',
		published: true,
		tagline: 'Type-safe Rhino.Compute client',
		description:
			'Sends inputs to a Rhino.Compute server and unpacks the results, data trees included. Data only; it never draws anything.',
		category: 'Core libraries',
		badge: 'TypeScript',
		featured: true,
		apiDocsPath: '/docs/api/compute'
	},
	{
		name: '@selvajs/visualization',
		dir: 'packages/visualization',
		published: true,
		tagline: 'The 3D viewer',
		description:
			'Renders the geometry Rhino sends back, with camera controls, edges, a grid, and measuring. Built on Three.js and tied to no UI framework, so you can put your own interface around it.',
		category: 'Core libraries',
		badge: 'Three.js',
		featured: true
	},
	{
		name: '@selvajs/solve',
		dir: 'packages/solve',
		published: true,
		tagline: 'Decides when to recalculate',
		description:
			'Owns everything between someone moving a slider and a new result appearing: solve on every change or only on a button press, throttling so a drag does not flood the server, and caching so an input the server has already seen comes back instantly.',
		category: 'Core libraries',
		badge: 'Client & server',
		featured: true
	},
	{
		name: '@selvajs/server',
		dir: 'packages/server',
		published: true,
		tagline: 'Guards incoming requests',
		description:
			'The safety layer in front of a deployment: request size limits, rate limiting to blunt abuse, an SSRF guard so a configured URL cannot be pointed at your internal network, and structured logging. Bound to no particular web framework.',
		category: 'Core libraries',
		badge: 'Node'
	},
	{
		name: '@selvajs/platform',
		dir: 'packages/platform',
		published: true,
		tagline: 'Bring your own backend',
		description:
			'The interfaces Selva is written against for auth, data, storage and permissions, plus the logic every adapter shares. Write an adapter for your own infrastructure and check it with the included conformance tests.',
		category: 'Core libraries',
		badge: 'Interfaces'
	},
	{
		name: '@selvajs/schemas',
		dir: 'packages/schemas',
		published: true,
		tagline: 'Keeps both halves in step',
		description:
			'Defines the schema format both halves read. One source file generates the TypeScript types for the web app and the C# types for the plugin.',
		category: 'Core libraries',
		badge: 'Code generation'
	},
	{
		name: '@selvajs/notifications',
		dir: 'packages/notifications',
		published: true,
		tagline: 'What outbound mail says',
		description:
			'Renders the invite and account emails Selva sends. Templates only; the transport interface lives in @selvajs/platform.',
		category: 'Core libraries',
		badge: 'Templates'
	},

	// ── Providers ─────────────────────────────────────────────────────────────
	{
		name: '@selvajs/local-provider',
		dir: 'packages/providers/local',
		published: true,
		tagline: 'Everything on one machine',
		description:
			'Keeps accounts, data and files on the server’s own disk. No external service; the default for a single server.',
		category: 'Providers',
		badge: 'Default'
	},
	{
		name: '@selvajs/supabase-provider',
		dir: 'packages/providers/supabase',
		published: true,
		tagline: 'Hosted database & logins',
		description:
			'Puts accounts, data and uploaded files in Supabase, with the SQL migrations to set it up. Use it when you run more than one Selva instance.',
		category: 'Providers',
		badge: 'Hosted'
	},
	{
		name: '@selvajs/header-auth-provider',
		dir: 'packages/providers/header-auth',
		tagline: 'Sign-in through your proxy',
		description:
			'Trusts the identity headers a reverse proxy sets after it signs the user in (oauth2-proxy, Authelia, Caddy forward_auth). Sign-in only; pair it with the local provider.',
		category: 'Providers',
		badge: 'Single sign-on'
	},

	// ── Tooling ───────────────────────────────────────────────────────────────
	{
		name: '@selvajs/cli',
		dir: 'packages/cli',
		published: true,
		tagline: 'Sets up and runs your site',
		description:
			'Scaffolds a deployment, prompting for the provider and secrets it needs, and gives you the commands to start it, update it, rotate keys, and diagnose a broken install.',
		category: 'Tooling',
		badge: 'Setup tool',
		featured: true
	},
	{
		name: '@selvajs/config',
		dir: 'packages/config',
		tagline: 'Shared build settings',
		description: 'The build and formatting settings every other package reuses.',
		category: 'Tooling',
		badge: 'Internal'
	}
];

export const packageCategories: PackageInfo['category'][] = [
	'App & UI',
	'Core libraries',
	'Providers',
	'Tooling'
];

export function packagesByCategory(): { title: PackageInfo['category']; items: PackageInfo[] }[] {
	return packageCategories.map((title) => ({
		title,
		items: packages.filter((p) => p.category === title)
	}));
}

export const featuredPackages = packages.filter((p) => p.featured);
