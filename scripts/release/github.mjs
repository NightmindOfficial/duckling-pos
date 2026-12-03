import { repository } from './common.mjs';
export class GitHub {
  constructor(repo, token) {
    this.repo = repository(repo);
    if (!token) throw new Error('GITHUB_TOKEN is required for publication.');
    this.token = token;
  }
  async request(method, endpoint, data, binary) {
    const url = new URL(
      endpoint.startsWith('https://')
        ? endpoint
        : `https://api.github.com/repos/${this.repo}${endpoint}`,
    );
    if (
      !['api.github.com', 'uploads.github.com'].includes(url.hostname) ||
      url.protocol !== 'https:'
    )
      throw new Error('Untrusted GitHub endpoint.');
    const response = await fetch(url, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(180000),
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': binary ? 'application/octet-stream' : 'application/json',
      },
      body: binary ?? (data === undefined ? undefined : JSON.stringify(data)),
    });
    if (method === 'GET' && response.status === 404) return null;
    if (!response.ok) throw new Error(`GitHub ${method} failed (HTTP ${response.status}).`);
    return response.status === 204 ? null : response.json();
  }
  async tagCommit(tag) {
    const ref = await this.request('GET', `/git/ref/tags/${encodeURIComponent(tag)}`);
    if (!ref) return null;
    let object = ref.object;
    for (let i = 0; i < 10; i++) {
      if (object.type === 'commit') return object.sha;
      if (object.type !== 'tag') break;
      object = (await this.request('GET', `/git/tags/${object.sha}`)).object;
    }
    throw new Error('Tag does not resolve to a commit.');
  }
  async current(commit) {
    return (await this.request('GET', '/git/ref/heads/release')).object.sha === commit;
  }
  async release(tag) {
    const published = await this.request('GET', `/releases/tags/${encodeURIComponent(tag)}`);
    if (published) return published;
    for (let page = 1; page <= 100; page++) {
      const releases = await this.request('GET', `/releases?per_page=100&page=${page}`);
      const matching = releases.filter((release) => release.tag_name === tag);
      if (matching.length > 1)
        throw new Error('Duplicate release drafts require manual inspection.');
      if (matching.length) return matching[0];
      if (releases.length < 100) return null;
    }
    throw new Error('Release lookup exceeded its limit.');
  }
}
