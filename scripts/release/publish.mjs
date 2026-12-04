import { execFileSync, spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { imageName, productVersion, root, version } from './common.mjs';
import { digest, verify } from './package.mjs';
import { GitHub } from './github.mjs';

export async function publishDraft(api, directory, verified) {
  const { manifest, names } = verified,
    tag = `v${manifest.version}`;
  const existing = await api.release(tag),
    tagged = await api.tagCommit(tag);
  if (tagged && tagged !== manifest.commit)
    throw new Error('Release tag belongs to another commit.');
  if (existing && !existing.draft) {
    if (tagged !== manifest.commit) throw new Error('Published release does not match its commit.');
    console.info(`${tag} is already published; assets remain unchanged.`);
    return true;
  }
  if (!(await api.current(manifest.commit))) return false;
  if (existing && existing.target_commitish !== manifest.commit)
    throw new Error('Draft belongs to another commit.');
  const body = await readFile(path.join(directory, 'RELEASE-NOTES.md'), 'utf8');
  const release =
    existing ??
    (await api.request('POST', '/releases', {
      tag_name: tag,
      target_commitish: manifest.commit,
      name: `Duckling POS ${manifest.version}`,
      body,
      draft: true,
      prerelease: version(manifest.version).prerelease.length > 0,
    }));
  const endpoint = `/releases/${release.id}`,
    assets = await api.request('GET', `${endpoint}/assets?per_page=100`);
  if (assets.length >= 100 || assets.some((asset) => !names.includes(asset.name)))
    throw new Error('Draft has unexpected assets.');
  for (const asset of assets) await api.request('DELETE', `/releases/assets/${asset.id}`);
  const upload = release.upload_url.split('{')[0];
  for (const name of names)
    await api.request(
      'POST',
      `${upload}?name=${encodeURIComponent(name)}`,
      undefined,
      await readFile(path.join(directory, name)),
    );
  const uploaded = await api.request('GET', `${endpoint}/assets?per_page=100`);
  if (
    JSON.stringify(uploaded.map((asset) => asset.name).sort()) !== JSON.stringify([...names].sort())
  )
    throw new Error('Upload incomplete; release stays a draft.');
  for (const asset of uploaded) {
    const bytes = await readFile(path.join(directory, asset.name));
    if (
      asset.state !== 'uploaded' ||
      asset.size !== bytes.length ||
      (asset.digest && asset.digest !== `sha256:${digest(bytes)}`)
    )
      throw new Error('Upload integrity failed; release stays a draft.');
  }
  if (!(await api.current(manifest.commit)))
    throw new Error('release branch advanced; release stays a draft.');
  await api.request('PATCH', endpoint, {
    draft: false,
    body,
    make_latest: version(manifest.version).prerelease.length ? 'false' : 'true',
  });
  return true;
}
const docker = (...args) =>
  execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
async function remote(api, ref) {
  const result = spawnSync('docker', ['buildx', 'imagetools', 'inspect', '--raw', ref], {
    encoding: 'utf8',
  });
  if (result.status === 0) return JSON.parse(result.stdout);
  const error = result.stderr ?? '';
  if (/manifest unknown|no such manifest/i.test(error) || error.includes(`${ref}: not found`))
    return null;
  if (/denied|unauthorized/i.test(error)) {
    // GHCR may deny a lookup until the first package exists; prove that absence.
    const [owner, name] = api.repo.split('/');
    const account = await api.request('GET', `https://api.github.com/users/${owner}`);
    const kind = account?.type === 'Organization' ? 'orgs' : 'users';
    if (
      (await api.request(
        'GET',
        `https://api.github.com/${kind}/${owner}/packages/container/${encodeURIComponent(name.toLowerCase())}`,
      )) === null
    )
      return null;
  }
  throw new Error('Registry lookup failed; no existing version tag was changed.');
}
function inspectPlatform(ref, architecture, command) {
  let image;
  try {
    image = JSON.parse(command('image', 'inspect', '--platform', `linux/${architecture}`, ref))[0];
  } catch (error) {
    // Docker 28.0's CLI/API cannot select an inspect platform. Its classic store
    // holds the variant just loaded/pulled, which must still match explicitly.
    if (
      !/unknown flag: --platform|--platform.*requires API version 1\.49\b/i.test(
        String(error.stderr ?? error.message),
      )
    )
      throw error;
    image = JSON.parse(command('image', 'inspect', ref))[0];
  }
  if (image?.Os !== 'linux' || image.Architecture !== architecture)
    throw new Error(`Image platform does not match linux/${architecture}.`);
  return image;
}
function testedImage(architecture, manifest, command = docker) {
  const source = JSON.parse(command('image', 'inspect', `duckling-ci:${architecture}`))[0];
  const image = inspectPlatform(source.Id, architecture, command);
  const labels = image.Config.Labels ?? {};
  if (
    image.Os !== 'linux' ||
    image.Architecture !== architecture ||
    labels['org.opencontainers.image.version'] !== manifest.version ||
    labels['org.opencontainers.image.revision'] !== manifest.commit ||
    labels['org.opencontainers.image.source'] !== `https://github.com/${manifest.repository}`
  )
    throw new Error('Image does not match the tested release.');
  // Docker's containerd store returns a platform manifest ID here; tag the verified parent index.
  return { ...image, tagId: source.Id };
}
export async function publishImages(api, manifest, { command = docker, lookup = remote } = {}) {
  const ref = `${imageName(manifest.repository)}:${manifest.version}`;
  const images = new Map(
    ['amd64', 'arm64'].map((arch) => [arch, testedImage(arch, manifest, command)]),
  );
  const existing = await lookup(api, ref);
  if (existing) {
    if (
      JSON.stringify(
        (existing.manifests ?? [])
          .map((m) => `${m.platform?.os}/${m.platform?.architecture}`)
          .sort(),
      ) !== JSON.stringify(['linux/amd64', 'linux/arm64'])
    )
      throw new Error('Version manifest has different platforms.');
    for (const [arch, image] of images) {
      command('pull', '--platform', `linux/${arch}`, ref);
      if (inspectPlatform(ref, arch, command).Id !== image.Id)
        throw new Error('Version already exists with different content. Never overwrite it.');
    }
    return;
  }
  for (const [arch, image] of images) {
    const archRef = `${ref}-${arch}`;
    if (await lookup(api, archRef)) {
      command('pull', '--platform', `linux/${arch}`, archRef);
      if (inspectPlatform(archRef, arch, command).Id !== image.Id)
        throw new Error('Architecture tag already has different content.');
    } else {
      if (!(await api.current(manifest.commit)))
        throw new Error('release branch advanced before image upload.');
      command('tag', image.tagId, archRef);
      command('push', '--platform', `linux/${arch}`, archRef);
    }
  }
  if (!(await api.current(manifest.commit)))
    throw new Error('release branch advanced before manifest publication.');
  command('buildx', 'imagetools', 'create', '--tag', ref, `${ref}-amd64`, `${ref}-arm64`);
}
export async function main() {
  if (
    process.env.GITHUB_REF !== 'refs/heads/release' ||
    !['push', 'workflow_dispatch'].includes(process.env.GITHUB_EVENT_NAME)
  )
    throw new Error('Publication is restricted to a release-branch push or manual run on release.');
  const repo = process.env.GITHUB_REPOSITORY,
    commit = process.env.GITHUB_SHA;
  if (!/^[a-f0-9]{40}$/.test(commit ?? '')) throw new Error('Invalid release commit.');
  const directory = path.resolve(
    process.argv[2] ?? path.join(root, 'dist/releases', await productVersion()),
  );
  const verified = await verify(directory, {
    version: await productVersion(),
    commit,
    repository: repo,
    ci: true,
  });
  const api = new GitHub(repo, process.env.GITHUB_TOKEN);
  if (!(await api.current(commit))) {
    console.info('release branch advanced; skipping obsolete publication.');
    return;
  }
  const tagged = await api.tagCommit(`v${verified.manifest.version}`);
  if (tagged && tagged !== commit) throw new Error('Tag belongs to another commit.');
  await publishImages(api, verified.manifest);
  if (!(await publishDraft(api, directory, verified))) return;
  if (!(await api.current(commit))) {
    console.info('release branch advanced; update channel was not moved.');
    return;
  }
  const release = await api.release(`v${verified.manifest.version}`);
  if (
    !release ||
    release.draft ||
    (await api.tagCommit(`v${verified.manifest.version}`)) !== commit
  )
    throw new Error('Channel promotion requires the published matching release.');
  const image = imageName(repo);
  docker(
    'buildx',
    'imagetools',
    'create',
    '--tag',
    `${image}:${verified.manifest.channel}`,
    `${image}:${verified.manifest.version}`,
  );
  console.info(`Published ${verified.manifest.version}; promoted ${verified.manifest.channel}.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
