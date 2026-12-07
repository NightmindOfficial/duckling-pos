import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { compare, notes, productVersion, version } from '../common.mjs';
import { metadata, policy } from '../metadata.mjs';
import { digest } from '../package.mjs';
import { publishDraft, publishImages, main } from '../publish.mjs';
import { GitHub } from '../github.mjs';
import { versionedContent } from '../version-files.mjs';

test('version bumps preserve third-party versions, tarball URLs, integrity hashes and SDK constraints', () => {
  const dependency = {
    version: '1.0.0',
    resolved: 'https://registry.npmjs.org/example/-/example-1.0.0.tgz',
    integrity: 'unchanged-1.0.0',
  };
  const input = {
    version: '1.0.0',
    packages: {
      '': { version: '1.0.0', devDependencies: { example: '^1.0.0' } },
      'apps/server': {
        version: '1.0.0',
        dependencies: { '@duckling/contracts': '1.0.0', '@fastify/static': '^11.0.0' },
      },
      'node_modules/example': dependency,
    },
  };
  const lock = JSON.parse(
    versionedContent('package-lock.json', JSON.stringify(input), '1.0.0', '1.1.0-rc.1'),
  );
  assert.equal(lock.version, '1.1.0-rc.1');
  assert.equal(lock.packages['apps/server'].dependencies['@duckling/contracts'], '1.1.0-rc.1');
  assert.equal(lock.packages['apps/server'].dependencies['@fastify/static'], '^11.0.0');
  assert.deepEqual(lock.packages['node_modules/example'], dependency);
  assert.deepEqual(lock.packages[''].devDependencies, input.packages[''].devDependencies);
  const manifest = JSON.parse(
    versionedContent(
      'apps/server/package.json',
      JSON.stringify({ version: '1.0.0', dependencies: { example: '^1.0.0' } }),
      '1.0.0',
      '1.1.0-rc.1',
    ),
  );
  assert.equal(manifest.dependencies.example, '^1.0.0');
  assert.equal(
    versionedContent(
      'apps/operations/pubspec.yaml',
      'version: 1.0.0+22\nenvironment:\n  sdk: ^1.0.0\n',
      '1.0.0',
      '1.1.0-rc.1',
    ),
    'version: 1.1.0-rc.1+23\nenvironment:\n  sdk: ^1.0.0\n',
  );
  assert.equal(
    versionedContent('README.md', 'badge/version-1.0.0-green 11.0.0', '1.0.0', '1.1.0-rc.1'),
    'badge/version-1.1.0--rc.1-green 11.0.0',
  );
});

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
test('integration updates and initial corrections are allowed; published release versions stay protected', async () => {
  const current = await productVersion(),
    base = 'a'.repeat(40);
  const fixture =
    (changed, previous = current, tagged = true, ancestor = true) =>
    (...args) => {
      switch (args[0]) {
        case 'ls-tree':
          return 'package.json';
        case 'show':
          return JSON.stringify({ version: previous });
        case 'tag':
          return tagged && (ancestor || !args.includes('--merged')) ? `v${current}` : '';
        case 'rev-list':
          return base;
        case 'rev-parse':
          return 'b'.repeat(40);
        case 'diff':
          return changed.join('\n');
        default:
          throw new Error(`Unexpected git command: ${args.join(' ')}`);
      }
    };
  const command = fixture(['package-lock.json', 'apps/operations/pubspec.lock', 'Dockerfile']);
  for (const target of ['dev', 'development']) {
    const result = await metadata({ target, base, command });
    assert.equal(result.version, current);
    assert.equal(result.release, false);
    const pending = await metadata({
      target,
      base,
      command: fixture(['Dockerfile'], current, false),
    });
    assert.equal(pending.release, false);
    // A release merge tag need not be an ancestor of the integration branch.
    const unmergedTag = await metadata({
      target,
      base,
      command: fixture(['Dockerfile'], current, true, false),
    });
    assert.equal(unmergedTag.release, false);
    const newer = `${version(current).numbers[0] + 1}.0.0`;
    await assert.rejects(
      metadata({ target, base, command: fixture(['package-lock.json'], newer) }),
      /cannot go backwards/,
    );
  }
  for (const target of ['release', '']) {
    // Both the PR-base and published-tag guards must remain strict.
    for (const comparedBase of [base, ''])
      await assert.rejects(
        metadata({ target, base: comparedBase, command }),
        /increase the version/,
      );
  }
  const docs = await metadata({ target: 'release', base, command: fixture(['README.md']) });
  assert.equal(docs.release, false);
  const firstRelease = await metadata({
    target: 'release',
    base: '',
    command: fixture([], current, false),
  });
  assert.equal(firstRelease.release, true);
  const correctedFirstRelease = await metadata({
    target: 'release',
    base,
    command: fixture(['package-lock.json', 'Dockerfile'], current, false),
  });
  assert.equal(correctedFirstRelease.release, true);
  await assert.rejects(
    metadata({
      target: 'release',
      base,
      command: fixture(['Dockerfile'], `${version(current).numbers[0] + 1}.0.0`, false),
    }),
    /cannot go backwards/,
  );
  await assert.rejects(
    metadata({ target: 'release', base: '', command: fixture([], current, true, false) }),
    /another history/,
  );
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
  store = 'containerd',
  platformError,
  wrongArchitecture = false,
  existingArchitectures = [],
} = {}) {
  const calls = [];
  const pulled = new Map();
  const command = (...args) => {
    calls.push(args);
    if (args[0] === 'pull') pulled.set(args.at(-1), args[2].split('/')[1]);
    if (args[0] === 'image') {
      const target = args.at(-1),
        platformIndex = args.indexOf('--platform'),
        requested = platformIndex >= 0 ? args[platformIndex + 1].split('/')[1] : undefined,
        source = /^(duckling-ci:|index-|tested-)/.test(target),
        // Modern Docker retains both pulled variants and otherwise prefers the native platform.
        cpu = target.startsWith('duckling-ci:')
          ? target.split(':')[1]
          : source
            ? target.split('-').at(-1)
            : (requested ?? (store === 'classic' ? pulled.get(target) : nativeArchitecture));
      if (platformIndex >= 0 && platformError)
        throw Object.assign(new Error(platformError), { stderr: platformError });
      return JSON.stringify([
        {
          Id: `${source && store === 'containerd' && platformIndex < 0 ? 'index' : different && !source ? 'other' : 'tested'}-${cpu}`,
          Os: 'linux',
          Architecture: wrongArchitecture ? '386' : cpu,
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
    lookup: async (_api, ref) =>
      existing || existingArchitectures.some((architecture) => ref.endsWith(`-${architecture}`))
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
test('Docker 28 CLI/API fallback publishes and reuses classic-store images without overwriting conflicts', async () => {
  const api = { current: async () => true };
  for (const platformError of [
    'unknown flag: --platform',
    '--platform requires API version 1.49, but the Docker daemon API version is 1.48',
  ]) {
    const options = { store: 'classic', platformError };
    const fresh = imageFixture(options);
    await publishImages(api, manifest, fresh);
    assert.deepEqual(
      fresh.calls.filter(([command]) => command === 'tag').map(([, image]) => image),
      ['tested-amd64', 'tested-arm64'],
    );
    for (const nativeArchitecture of ['amd64', 'arm64']) {
      const same = imageFixture({ ...options, existing: true, nativeArchitecture });
      await publishImages(api, manifest, same);
      assert.equal(
        same.calls.some(([command]) => ['tag', 'push', 'buildx'].includes(command)),
        false,
      );
    }
    const conflicting = imageFixture({ ...options, existing: true, different: true });
    await assert.rejects(publishImages(api, manifest, conflicting), /Never overwrite/);
    assert.equal(
      conflicting.calls.some(([command]) => ['tag', 'push', 'buildx'].includes(command)),
      false,
    );
    const partial = imageFixture({ ...options, existingArchitectures: ['amd64'] });
    await publishImages(api, manifest, partial);
    assert.deepEqual(
      partial.calls.filter(([command]) => command === 'tag').map(([, image]) => image),
      ['tested-arm64'],
    );
    const partialConflict = imageFixture({
      ...options,
      existingArchitectures: ['amd64'],
      different: true,
    });
    await assert.rejects(
      publishImages(api, manifest, partialConflict),
      /already has different content/,
    );
    assert.equal(
      partialConflict.calls.some(([command]) => ['tag', 'push', 'buildx'].includes(command)),
      false,
    );
    for (const mismatch of [{ wrongLabel: true }, { wrongArchitecture: true }]) {
      const invalid = imageFixture({ ...options, ...mismatch });
      await assert.rejects(publishImages(api, manifest, invalid), /tested release|platform/);
      assert.equal(
        invalid.calls.some(([command]) => ['tag', 'push', 'buildx'].includes(command)),
        false,
      );
    }
  }
});
test('platform inspection errors other than unsupported CLI/API options stop publication', async () => {
  const broken = imageFixture({ platformError: 'Cannot connect to the Docker daemon' });
  await assert.rejects(
    publishImages({ current: async () => true }, manifest, broken),
    /Cannot connect/,
  );
  assert.equal(
    broken.calls.some(([command]) => ['tag', 'push', 'buildx'].includes(command)),
    false,
  );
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
