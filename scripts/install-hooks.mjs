import {chmodSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Windows checkouts may not preserve the executable bit; install it explicitly
// so the same command also works after a clean Linux/macOS checkout.
chmodSync(new URL('../.githooks/pre-commit', import.meta.url), 0o755);
execFileSync('git', ['config', 'core.hooksPath', '.githooks'], {
  cwd: fileURLToPath(new URL('../', import.meta.url)),
  stdio: 'inherit',
});
