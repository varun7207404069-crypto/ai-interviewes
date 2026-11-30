// Runs the fast smoke suites in order and exits non-zero if any failed.
// The full page sweep is separate (`npm run test:smoke:pages`) because it takes several minutes.
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const suites = ['api.mjs', 'writes.mjs', 'security.mjs', 'admission.mjs', 'e2e.mjs'];
const failed = [];
for (const suite of suites) {
  const { status } = spawnSync(process.execPath, [path.join(import.meta.dirname, suite)], { stdio: 'inherit' });
  if (status !== 0) failed.push(suite);
}
console.log(failed.length ? `\nFAILED suites: ${failed.join(', ')}` : '\nAll smoke suites passed');
process.exit(failed.length ? 1 : 0);
