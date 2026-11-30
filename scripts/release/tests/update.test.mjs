import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chmod, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { root } from '../common.mjs';
const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : '/bin/sh';
const mock = `#!/bin/sh
printf '%s\\n' "$*" >> "$TRACE"
case "$1" in
  compose)
    case "$*" in
      *' ps --all -q app') printf 'aaaaaaaa\\n';;
      *' config --images app') printf 'ghcr.io/example/duckling-pos:stable\\n';;
      *' up '*) for arg in "$@"; do case "$arg" in *.duckling-image.*.yaml) cat "$arg" >> "$TRACE";; esac; done;;
    esac;;
  inspect)
    case "$3" in
      *State.Running*) printf 'true\\n';;
      *'.Image'*) printf 'sha256:old\\n';;
      *image.source*) printf 'https://github.com/example/duckling-pos\\n';;
      *image.version*) printf '1.0.0\\n';;
    esac;;
  image)
    case "$4" in
      *'.Id'*) printf 'sha256:new\\n';;
      *RepoDigests*) printf 'ghcr.io/example/duckling-pos@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\\n';;
      *image.source*) printf 'https://github.com/example/duckling-pos\\n';;
      *image.version*) printf '1.0.1\\n';;
    esac;;
  run) if [ "$FAIL_BACKUP" = 1 ]; then echo 'Unfinished orders' >&2; exit 5; fi; printf '/data/backups/backup.zip\\n';;
esac
`;
async function fixture(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'duckling-update-test-')),
    bin = path.join(dir, 'bin');
  await mkdir(bin);
  await writeFile(path.join(dir, 'compose.yaml'), 'services: {}\n');
  await writeFile(path.join(bin, 'docker'), mock);
  await writeFile(path.join(bin, 'flock'), '#!/bin/sh\nexit 0\n');
  for (const name of ['docker', 'flock']) await chmod(path.join(bin, name), 0o755);
  const trace = path.join(dir, 'trace.txt');
  t.after(async () => {
    if (
      path.dirname(dir) !== os.tmpdir() ||
      !path.basename(dir).startsWith('duckling-update-test-')
    )
      throw new Error('Unexpected temporary path.');
    await rm(dir, { recursive: true, force: true });
  });
  const run = (...args) =>
    spawnSync(
      bash,
      [
        '-c',
        'PATH="$PWD/bin:$PATH"; TRACE="$PWD/trace.txt"; export PATH TRACE; sh "$UPDATER" demo "$@"',
        'update-test',
        ...args,
      ],
      {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...process.env,
          MOCK_BIN: bin.replaceAll('\\', '/'),
          UPDATER: path.join(root, 'deploy/update.sh').replaceAll('\\', '/'),
          TRACE: trace.replaceAll('\\', '/'),
          MSYS_NO_PATHCONV: '1',
        },
      },
    );
  return { run, trace, dir };
}
test(
  'host updater check-only never stops or replaces the running service',
  { skip: !existsSync(bash) },
  async (t) => {
    const f = await fixture(t),
      result = f.run();
    assert.equal(result.status, 0, result.stderr);
    const log = await readFile(f.trace, 'utf8');
    assert.match(log, /pull ghcr.io/);
    assert.doesNotMatch(log, / stop | up |before-update/);
  },
);
test(
  'host updater backs up with the old image and pins the downloaded digest for replacement',
  { skip: !existsSync(bash) },
  async (t) => {
    const f = await fixture(t),
      result = f.run('--apply');
    assert.equal(result.status, 0, result.stderr);
    const log = await readFile(f.trace, 'utf8');
    assert.match(log, /--volumes-from aaaaaaaa:rw --entrypoint node sha256:old .*before-update/);
    assert.match(log, /image: ghcr.io\/example\/duckling-pos@sha256:/);
    assert.ok(log.indexOf(' stop app') < log.indexOf('before-update'));
    assert.ok(log.indexOf('before-update') < log.indexOf(' up -d'));
  },
);
test(
  'a failed pre-update backup restarts the old container without creating a replacement',
  { skip: !existsSync(bash) },
  async (t) => {
    const f = await fixture(t);
    const previous = process.env.FAIL_BACKUP;
    process.env.FAIL_BACKUP = '1';
    let result;
    try {
      result = f.run('--apply');
    } finally {
      if (previous === undefined) delete process.env.FAIL_BACKUP;
      else process.env.FAIL_BACKUP = previous;
    }
    assert.notEqual(result.status, 0);
    const log = await readFile(f.trace, 'utf8');
    assert.match(log, /start aaaaaaaa/);
    assert.doesNotMatch(log, / up -d/);
  },
);
