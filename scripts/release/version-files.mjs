const workspaces = ['', 'apps/server', 'apps/web', 'packages/contracts'];

export function versionedContent(file, original, previous, next) {
  if (file.endsWith('package.json') || file === 'package-lock.json') {
    const data = JSON.parse(original);
    data.version = next;
    const updateReference = (entry) => {
      if (entry?.dependencies?.['@duckling/contracts'] === previous)
        entry.dependencies['@duckling/contracts'] = next;
    };
    updateReference(data);
    if (file === 'package-lock.json') {
      for (const workspace of workspaces) {
        const entry = data.packages[workspace];
        if (entry) {
          entry.version = next;
          updateReference(entry);
        }
      }
    }
    return JSON.stringify(data, null, 2) + '\n';
  }
  if (file.endsWith('pubspec.yaml'))
    return original.replace(
      /^version: .+\+(\d+)$/m,
      (_, build) => `version: ${next}+${Number(build) + 1}`,
    );
  const escaped = previous.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const content =
    file === 'README.md'
      ? original.replaceAll(
          `badge/version-${previous.replaceAll('-', '--')}-`,
          `badge/version-${next.replaceAll('-', '--')}-`,
        )
      : original;
  return content.replace(new RegExp(`(?<![\\d.])${escaped}(?![\\d.])`, 'g'), next);
}
