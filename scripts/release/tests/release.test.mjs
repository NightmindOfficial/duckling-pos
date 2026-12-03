import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { compare, notes, version } from '../common.mjs';
import { policy } from '../metadata.mjs';
import { digest } from '../package.mjs';
import { publishDraft, publishImages, main } from '../publish.mjs';
import { GitHub } from '../github.mjs';

test('semantic versions order numeric prereleases correctly and reject ambiguous versions', () => {
  const ordered = [
    '1.0.0-alpha',
    '1.0.0-alpha.2',
    '1.0.0-alpha.10',
    '1.0.0-beta',
    '1.0.0-rc.9',
    '1.0.0-rc.10',
    '1.0.0',
    '1.1.0',
    '2.0.0',
  ];
  for (let i = 1; i < ordered.length; i++) assert.equal(compare(ordered[i - 1], ordered[i]), -1);
  assert.equal(compare('1.0.0', '1.0.0'), 0);
  for (const invalid of ['01.0.0', '1.0', 'v1.0.0', '1.0.0-rc.01', '1.0.0\nBAD=true'])
    assert.throws(() => version(invalid));
});
test('shipped changes require a bump, while docs and test changes can follow a release', () => {
  for (const file of [
    'apps/server/src/app.ts',
    'apps/operations/lib/main.dart',
    'compose.yaml',
    'deploy/update.sh',
    'package-lock.json',
  ])
    assert.throws(() => policy('1.0.0', '1.0.0', [file]));
  assert.doesNotThrow(() =>
    policy('1.0.0', '1.0.0', [
      'README.md',
      'tests/e2e/flows.spec.ts',
      'scripts/release/metadata.mjs',
    ]),
  );
  assert.doesNotThrow(() => policy('1.0.1', '1.0.0', ['apps/web/src/shop.tsx']));
  assert.throws(() => policy('1.0.0', '1.1.0', []));
});
test('release notes must be complete and unambiguous', () => {
  assert.equal(
    notes('## [1.0.0]\n\n- A useful fix.\n\n## [0.9.0]\n\n- Older.', '1.0.0'),
    '- A useful fix.',
  );
  for (const text of [
    '## [1.0.0]\n\n',
    '## [1.0.0]\n\n- TODO\n',
    '## [1.0.0]\n- One\n## [1.0.0]\n- Two',
  ])
    assert.throws(() => notes(text, '1.0.0'));
});
const commit = 'a'.repeat(40),
  manifest = { version: '1.0.0-rc.6', commit, repository: 'example/duckling-pos' };
async function draftFixture(t, mode = '') {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'duckling-release-test-'));
  t.after(async () => {
    if (
      path.dirname(dir) !== os.tmpdir() ||
      !path.basename(dir).startsWith('duckling-release-test-')
    )
      throw new Error('Unexpected test path.');
    await rm(dir, { recursive: true, force: true });
  });
  await writeFile(path.join(dir, 'RELEASE-NOTES.md'), '# Example\n\n- Fix.\n');
  const changes = [],
    uploaded = [];
  let currentCalls = 0;
  const api = {
    release: async () =>
      mode === 'published'
        ? { draft: false }
        : mode === 'foreign'
          ? { draft: true, target_commitish: 'b'.repeat(40) }
          : null,
    tagCommit: async () => (mode === 'published' ? commit : null),
    current: async () => mode !== 'superseded' || ++currentCalls < 2,
    request: async (method, endpoint, data, binary) => {
      if (method === 'GET') return uploaded;
      changes.push([method, endpoint, data]);
      if (method === 'POST' && endpoint === '/releases')
        return { id: 7, upload_url: 'https://uploads.github.com/example{?name}' };
      if (binary)
        uploaded.push({
          name: new URL(endpoint).searchParams.get('name'),
          state: 'uploaded',
          size: binary.length,
          digest: `sha256:${mode === 'corrupt' ? '0'.repeat(64) : digest(binary)}`,
        });
    },
  };
  return { dir, api, changes, verified: { manifest, names: ['RELEASE-NOTES.md'] } };
}
test('publication uploads and verifies a draft before exposing the release', async (t) => {
  const f = await draftFixture(t);
  assert.equal(await publishDraft(f.api, f.dir, f.verified), true);
  assert.equal(f.changes[0][2].draft, true);
  assert.deepEqual(f.changes.at(-1), [
    'PATCH',
    '/releases/7',
    {
      draft: false,
      body: await readFile(path.join(f.dir, 'RELEASE-NOTES.md'), 'utf8'),
      make_latest: 'false',
    },
  ]);
});
test('published releases remain immutable, including a repeated release job', async (t) => {
  const f = await draftFixture(t, 'published');
  assert.equal(await publishDraft(f.api, f.dir, f.verified), true);
  assert.deepEqual(f.changes, []);
});
test('foreign drafts, corrupted uploads and an advancing release branch never publish', async (t) => {
  for (const mode of ['foreign', 'corrupt', 'superseded']) {
    const f = await draftFixture(t, mode);
    await assert.rejects(publishDraft(f.api, f.dir, f.verified));
    assert.equal(
      f.changes.some(([method]) => method === 'PATCH'),
      false,
    );
  }
});
function imageFixture({
  different = false,
  existing = false,
  wrongLabel = false,
  nativeArchitecture = 'amd64',
} = {}) {
  const calls = [];
  const command = (...args) => {
    calls.push(args);
    if (args[0] === 'image') {
      const target = args.at(-1),
        platformIndex = args.indexOf('--platform'),
        requested = platformIndex >= 0 ? args[platformIndex + 1].split('/')[1] : undefined,
        source = target.startsWith('duckling-ci:') || target.startsWith('index-'),
        // Modern Docker retains both pulled variants and otherwise prefers the native platform.
        cpu = target.startsWith('duckling-ci:')
          ? target.split(':')[1]
          : target.startsWith('index-')
            ? target.slice('index-'.length)
            : (requested ?? nativeArchitecture);
      return JSON.stringify([
        {
          Id: `${source && platformIndex < 0 ? 'index' : different && !source ? 'other' : 'tested'}-${cpu}`,
          Os: 'linux',
          Architecture: cpu,
          Config: {
            Labels: {
              'org.opencontainers.image.version': manifest.version,
              'org.opencontainers.image.revision': wrongLabel ? 'wrong' : commit,
              'org.opencontainers.image.source': 'https://github.com/example/duckling-pos',
            },
          },
        },
      ]);
    }
    return '';
  };
  return {
    calls,
    command,
    lookup: async () =>
      existing
        ? {
            manifests: ['amd64', 'arm64'].map((architecture) => ({
              platform: { os: 'linux', architecture },
            })),
          }
        : null,
  };
}
test('an identical tested version is reused and conflicting image content is never overwritten', async () => {
  const api = { current: async () => true };
  for (const nativeArchitecture of ['amd64', 'arm64']) {
    const same = imageFixture({ existing: true, nativeArchitecture });
    await publishImages(api, manifest, same);
    assert.equal(
      same.calls.some(([command]) => ['tag', 'push', 'buildx'].includes(command)),
      false,
    );
  }
  const conflicting = imageFixture({ existing: true, different: true });
  await assert.rejects(publishImages(api, manifest, conflicting), /Never overwrite/);
  assert.equal(
    conflicting.calls.some(([command]) => ['tag', 'push', 'buildx'].includes(command)),
    false,
  );
});
test('only matching tested images publish and an obsolete run cannot push', async () => {
  await assert.rejects(
    publishImages({ current: async () => true }, manifest, imageFixture({ wrongLabel: true })),
    /tested release/,
  );
  const stale = imageFixture();
  await assert.rejects(
    publishImages({ current: async () => false }, manifest, stale),
    /release branch advanced/,
  );
  assert.equal(
    stale.calls.some(([command]) => ['tag', 'push', 'buildx'].includes(command)),
    false,
  );
  const fresh = imageFixture();
  await publishImages({ current: async () => true }, manifest, fresh);
  assert.equal(fresh.calls.filter(([command]) => command === 'push').length, 2);
  assert.equal(fresh.calls.at(-1)[0], 'buildx');
});
test('freshness checks read the release branch head', async () => {
  const api = new GitHub('example/duckling-pos', 'local-test-token');
  api.request = async (method, endpoint) => {
    assert.equal(method, 'GET');
    assert.equal(endpoint, '/git/ref/heads/release');
    return { object: { sha: commit } };
  };
  assert.equal(await api.current(commit), true);
  assert.equal(await api.current('b'.repeat(40)), false);
});

test('publication allows only release pushes/manual runs and rejects main, development and PR runs', async () => {
  const keys = ['GITHUB_REF', 'GITHUB_EVENT_NAME', 'GITHUB_SHA'];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    process.env.GITHUB_SHA = 'invalid-local-test-commit';
    process.env.GITHUB_EVENT_NAME = 'push';
    for (const ref of [
      'refs/heads/main',
      'refs/heads/dev',
      'refs/heads/development',
      'refs/pull/42/merge',
    ]) {
      process.env.GITHUB_REF = ref;
      await assert.rejects(main(), /restricted to a release-branch/);
    }
    process.env.GITHUB_REF = 'refs/heads/release';
    for (const event of ['pull_request', 'pull_request_target']) {
      process.env.GITHUB_EVENT_NAME = event;
      await assert.rejects(main(), /restricted to a release-branch/);
    }
    for (const event of ['push', 'workflow_dispatch']) {
      process.env.GITHUB_EVENT_NAME = event;
      // Reaching commit validation proves the branch/event gate passed without publishing.
      await assert.rejects(main(), /Invalid release commit/);
    }
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
