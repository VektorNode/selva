// Deploy or inspect Selva's own Rhino.Compute server.
//
//   pnpm run compute:deploy [status|logs|ssh]
//
// Runs `$COMPUTE_DEPLOY_SCRIPT <server> [command]`. The script and the servers live outside this
// repo: set COMPUTE_DEPLOY_SCRIPT to its path and COMPUTE_SERVER to the server's name.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const { COMPUTE_DEPLOY_SCRIPT, COMPUTE_SERVER } = process.env;
if (!COMPUTE_DEPLOY_SCRIPT || !COMPUTE_SERVER) {
	console.error('Set COMPUTE_DEPLOY_SCRIPT (path to the deploy script) and COMPUTE_SERVER (name).');
	process.exit(1);
}

const script = resolve(COMPUTE_DEPLOY_SCRIPT);
if (!existsSync(script)) {
	console.error(`${script} not found: check COMPUTE_DEPLOY_SCRIPT.`);
	process.exit(1);
}

// Through bash: Windows can't execute a .sh directly (Git Bash provides bash there).
const result = spawnSync('bash', [script, COMPUTE_SERVER, ...process.argv.slice(2)], {
	stdio: 'inherit'
});
if (result.error) console.error(`Couldn't run ${script}: ${result.error.message}`);
process.exit(result.status ?? 1);
