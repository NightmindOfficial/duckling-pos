import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export function version(value) {
  const match =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(
      value,
    );
  if (!match || match.slice(1, 4).some((n) => !Number.isSafeInteger(Number(n))))
    throw new Error(`Invalid release version: ${value}`);
  const prerelease = match[4]?.split('.') ?? [];
  if (prerelease.some((n) => /^\d+$/.test(n) && n.length > 1 && n[0] === '0'))
    throw new Error('Numeric prerelease identifiers cannot have leading zeroes.');
  return { value, numbers: match.slice(1, 4).map(Number), prerelease };
}
export function compare(left, right) {
  const a = version(left),
    b = version(right);
  for (let i = 0; i < 3; i++)
    if (a.numbers[i] !== b.numbers[i]) return Math.sign(a.numbers[i] - b.numbers[i]);
  if (!a.prerelease.length || !b.prerelease.length)
    return Math.sign(b.prerelease.length - a.prerelease.length);
  for (let i = 0; i < Math.max(a.prerelease.length, b.prerelease.length); i++) {
    const x = a.prerelease[i],
      y = b.prerelease[i];
    if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? -1 : 1;
    if (x === y) continue;
    const xn = /^\d+$/.test(x),
      yn = /^\d+$/.test(y);
    if (xn && yn) return BigInt(x) < BigInt(y) ? -1 : 1;
    if (xn !== yn) return xn ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return 0;
}
export const git = (...args) =>
  execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
export const read = (name) => readFile(new URL(`../../${name}`, import.meta.url), 'utf8');
export const productVersion = async () =>
  version(JSON.parse(await read('package.json')).version).value;
export function repository(value) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value ?? ''))
    throw new Error('Provide OWNER/REPOSITORY with --repository or GITHUB_REPOSITORY.');
  return value;
}
export const imageName = (repo) => `ghcr.io/${repository(repo).toLowerCase()}`;
export function notes(changelog, releaseVersion) {
  const sections = [...changelog.matchAll(/^## \[([^\]]+)\].*$/gm)];
  const matches = sections.filter((m) => m[1] === releaseVersion);
  if (matches.length !== 1) throw new Error('Version needs exactly one changelog section.');
  const section = matches[0],
    next = sections.find((m) => m.index > section.index);
  const text = changelog.slice(section.index + section[0].length, next?.index).trim();
  if (!text || !/^[-*] \S/m.test(text) || /\bTODO\b/.test(text))
    throw new Error('Write release notes before publishing.');
  return text;
}
export function ships(path) {
  if (
    /(^|\/)(test|tests|fixtures|screenshots)\//.test(path) ||
    /\.test\.[cm]?[jt]sx?$/.test(path) ||
    /\.md$/.test(path)
  )
    return false;
  return /^(apps\/|packages\/|assets\/branding\/|scripts\/branding\/|scripts\/branding\.mjs$|deploy\/|Dockerfile$|compose[^/]*\.yaml$|package(-lock)?\.json$|scripts\/source\.mjs$|scripts\/release\/common\.mjs$|LICENSE$|NOTICE$)/.test(
    path,
  );
}
