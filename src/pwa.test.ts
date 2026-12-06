import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

describe('PWA assets are safe under a GitHub Pages subpath', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest')) as {
    start_url: string;
    scope?: string;
    icons: Array<{ src: string }>;
  };

  it('uses a relative start_url and scope', () => {
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
  });

  it('references icons without a leading slash', () => {
    for (const icon of manifest.icons) {
      expect(icon.src.startsWith('/')).toBe(false);
    }
  });

  it('derives the service worker app shell from its registration scope', () => {
    const sw = read('public/sw.js');
    expect(sw).not.toContain("'/index.html'");
    expect(sw).toContain('self.registration.scope');
  });

  it('registers the service worker relative to the Vite base and uses %BASE_URL% in index.html', () => {
    expect(read('src/main.tsx')).toContain('import.meta.env.BASE_URL');
    const html = read('index.html');
    expect(html).toContain('%BASE_URL%manifest.webmanifest');
    expect(html).toContain('%BASE_URL%icons/chronos-mark.svg');
  });

  it('precaches app shell URLs under the registration scope (subpath)', async () => {
    const scope = 'https://example.github.io/chronos/';
    const listeners: Record<string, (e: unknown) => void> = {};
    let cached: string[] = [];
    const self = {
      registration: { scope },
      location: { origin: 'https://example.github.io' },
      addEventListener: (type: string, fn: (e: unknown) => void) => {
        listeners[type] = fn;
      },
      skipWaiting: () => undefined,
    };
    const caches = {
      open: async () => ({
        addAll: async (urls: string[]) => {
          cached = urls;
        },
      }),
    };
    vm.runInNewContext(read('public/sw.js'), { self, caches, URL, Promise });
    let pending: Promise<unknown> = Promise.resolve();
    listeners.install({ waitUntil: (p: Promise<unknown>) => (pending = p) });
    await pending;
    expect(cached).toEqual([
      scope,
      `${scope}index.html`,
      `${scope}manifest.webmanifest`,
      `${scope}icons/chronos-mark.svg`,
    ]);
  });

  it('only deletes its own outdated caches on activate, never other apps on the same origin', async () => {
    const listeners: Record<string, (e: unknown) => void> = {};
    const deleted: string[] = [];
    const self = {
      registration: { scope: 'https://example.github.io/chronos/' },
      location: { origin: 'https://example.github.io' },
      addEventListener: (type: string, fn: (e: unknown) => void) => {
        listeners[type] = fn;
      },
      clients: { claim: () => undefined },
    };
    const caches = {
      keys: async () => ['chronos-genesis-v0.1.0', 'other-app-v1', 'chronos-genesis-v0.2.0'],
      delete: async (key: string) => {
        deleted.push(key);
        return true;
      },
    };
    vm.runInNewContext(read('public/sw.js'), { self, caches, URL, Promise });
    let pending: Promise<unknown> = Promise.resolve();
    listeners.activate({ waitUntil: (p: Promise<unknown>) => (pending = p) });
    await pending;
    expect(deleted).toEqual(['chronos-genesis-v0.1.0']);
  });

  it('serves navigations network-first so a new deploy is not hidden behind a stale index.html', async () => {
    const listeners: Record<string, (e: unknown) => void> = {};
    const self = {
      registration: { scope: 'https://example.github.io/chronos/' },
      location: { origin: 'https://example.github.io' },
      addEventListener: (type: string, fn: (e: unknown) => void) => {
        listeners[type] = fn;
      },
    };
    const stale = { status: 200, type: 'basic', clone: () => stale, tag: 'stale' };
    const fresh = { status: 200, type: 'basic', clone: () => fresh, tag: 'fresh' };
    let online = true;
    const caches = {
      match: async () => stale,
      open: async () => ({ put: async () => undefined }),
    };
    const fetchFn = async () => {
      if (!online) throw new Error('offline');
      return fresh;
    };
    vm.runInNewContext(read('public/sw.js'), { self, caches, URL, Promise, fetch: fetchFn });
    const request = {
      method: 'GET',
      mode: 'navigate',
      url: 'https://example.github.io/chronos/',
    };
    const respond = async () => {
      let out: Promise<unknown> = Promise.resolve();
      listeners.fetch({ request, respondWith: (p: Promise<unknown>) => (out = p) });
      return out;
    };
    expect(await respond()).toBe(fresh);
    online = false;
    expect(await respond()).toBe(stale);
  });
});
