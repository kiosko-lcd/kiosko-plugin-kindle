/**
 * The small HTTP server the Kindles ask (docs/protocol.md). One per address
 * and port, shared by every Kindle screen that names them: each screen has a
 * token of its own, which is the first part of its paths, so one port serves
 * them all. It serves nothing else: no files, no editor, no API.
 *
 *   GET /v1/<token>/next             what to do now (text, `key=value` lines)
 *   GET /v1/<token>/frame/<etag>.png that picture (kept while it is recent)
 *   GET /v1/<token>/frame.png        the latest picture
 *
 * Plain HTTP, since a Kindle 4 can't do modern TLS: it is meant for the
 * local network, and the token keeps other machines on it out.
 *
 * Limits: so many connections at once, short timeouts, no request bodies,
 * short URLs, GET and HEAD only, so many requests a minute per address, and
 * an address that keeps sending wrong tokens waits for the minute to end.
 */
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

/** Requests an address may make in a minute (a Kindle makes two or three). */
export const REQUESTS_PER_MINUTE = 60;
/** Wrong tokens an address may send in a minute before it must wait. */
export const FAILURES_PER_MINUTE = 10;
export const MAX_CONNECTIONS = 32;
export const MAX_URL = 512;

/** What a token looks like: what `newToken` makes, or one the user types (16–64 letters, digits, `-`, `_`). */
export const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

export interface Reply {
  status: number;
  headers?: Record<string, string | number>;
  body?: Buffer | string;
}

/** A screen's side: answers its own paths (`rest` is what follows the token). */
export interface Route {
  handle(rest: string, query: URLSearchParams, req: { ip: string; ifNoneMatch: string | undefined; head: boolean }): Promise<Reply> | Reply;
}

export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

interface Window {
  since: number;
  n: number;
}

/** Counts per address in fixed one-minute windows. */
export class Limiter {
  private readonly windows = new Map<string, Window>();
  private readonly max: number;
  private readonly now: () => number;
  constructor(max: number, now: () => number = Date.now) {
    this.max = max;
    this.now = now;
  }
  /** Seconds to wait if over the limit, else 0. */
  over(ip: string): number {
    const w = this.windows.get(ip);
    const now = this.now();
    if (!w || now - w.since >= 60_000) return 0;
    return w.n >= this.max ? Math.max(1, Math.ceil((w.since + 60_000 - now) / 1000)) : 0;
  }
  add(ip: string): void {
    const now = this.now();
    const w = this.windows.get(ip);
    if (!w || now - w.since >= 60_000) this.windows.set(ip, { since: now, n: 1 });
    else w.n++;
    if (this.windows.size > 1000) for (const [k, v] of this.windows) if (now - v.since >= 60_000) this.windows.delete(k);
  }
}

/** The routing part of the server, without sockets (tested on its own). */
export class Router {
  readonly routes = new Map<string, Route>();
  readonly requests: Limiter;
  readonly failures: Limiter;
  constructor(now: () => number = Date.now) {
    this.requests = new Limiter(REQUESTS_PER_MINUTE, now);
    this.failures = new Limiter(FAILURES_PER_MINUTE, now);
  }

  add(token: string, route: Route): void {
    const h = hashToken(token);
    if (this.routes.has(h)) throw new Error('another Kindle screen already uses this token');
    this.routes.set(h, route);
  }

  remove(token: string, route: Route): void {
    const h = hashToken(token);
    if (this.routes.get(h) === route) this.routes.delete(h);
  }

  async answer(method: string, rawUrl: string, ip: string, headers: Record<string, string | string[] | undefined>): Promise<Reply> {
    const text = (status: number, body: string, extra: Record<string, string | number> = {}): Reply => ({ status, headers: { 'content-type': 'text/plain; charset=utf-8', ...extra }, body: `${body}\n` });
    if (rawUrl.length > MAX_URL) return text(414, 'error=url-too-long');
    if (method !== 'GET' && method !== 'HEAD') return text(405, 'error=method', { allow: 'GET, HEAD' });
    if (Number(headers['content-length'] ?? 0) > 0 || headers['transfer-encoding']) return text(413, 'error=no-body');
    const wait = this.requests.over(ip) || this.failures.over(ip);
    if (wait) return text(429, 'error=too-many-requests', { 'retry-after': wait });
    this.requests.add(ip);
    let url: URL;
    try {
      url = new URL(rawUrl, 'http://kindle.invalid');
    } catch {
      return text(400, 'error=bad-url');
    }
    const m = /^\/v1\/([^/]*)\/(.+)$/.exec(url.pathname);
    if (!m) return text(404, 'error=not-found');
    const token = m[1]!;
    const route = TOKEN.test(token) ? this.routes.get(hashToken(token)) : undefined;
    if (!route) {
      this.failures.add(ip);
      return text(401, 'error=token');
    }
    const inm = headers['if-none-match'];
    return route.handle(m[2]!, url.searchParams, { ip, ifNoneMatch: Array.isArray(inm) ? inm[0] : inm, head: method === 'HEAD' });
  }
}

interface Shared {
  router: Router;
  server: Server;
  ready: Promise<number>;
  users: number;
}

const servers = new Map<string, Shared>();

function send(res: ServerResponse, r: Reply, head: boolean): void {
  const body = r.body === undefined ? undefined : Buffer.isBuffer(r.body) ? r.body : Buffer.from(r.body);
  const headers: Record<string, string | number> = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...r.headers };
  if (body) headers['content-length'] = body.length;
  res.writeHead(r.status, headers);
  res.end(head ? undefined : body);
}

/**
 * Joins (or starts) the server on `host:port` with a screen's token and
 * route. Resolves with the port it listens on and a `leave` that takes the
 * route out, closing the server when it was the last.
 */
export async function join(host: string, port: number, token: string, route: Route, log: (m: string) => void = () => {}): Promise<{ port: number; leave: () => void }> {
  const key = `${host}:${port}`;
  let s = servers.get(key);
  if (!s) {
    const router = new Router();
    const server = createServer((req: IncomingMessage, res: ServerResponse) => {
      const ip = req.socket.remoteAddress ?? '?';
      router
        .answer(req.method ?? 'GET', req.url ?? '/', ip, req.headers)
        .then((r) => send(res, r, req.method === 'HEAD'))
        .catch((err) => {
          log(`request failed: ${err instanceof Error ? err.message : String(err)}`);
          if (!res.headersSent) send(res, { status: 500, headers: { 'content-type': 'text/plain' }, body: 'error=internal\n' }, false);
        });
    });
    server.maxConnections = MAX_CONNECTIONS;
    server.headersTimeout = 10_000;
    server.requestTimeout = 20_000;
    server.keepAliveTimeout = 5_000;
    server.maxHeadersCount = 30;
    const ready = new Promise<number>((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => {
        server.off('error', reject);
        server.on('error', (err) => log(`server: ${err.message}`));
        resolve((server.address() as { port: number }).port);
      });
    });
    s = { router, server, ready, users: 0 };
    servers.set(key, s);
    ready.catch(() => servers.get(key) === s && servers.delete(key));
  }
  const shared = s;
  shared.users++;
  let actual: number;
  try {
    actual = await shared.ready;
    shared.router.add(token, route);
  } catch (err) {
    release(key, shared);
    throw err;
  }
  let left = false;
  return {
    port: actual,
    leave: () => {
      if (left) return;
      left = true;
      shared.router.remove(token, route);
      release(key, shared);
    },
  };
}

function release(key: string, s: Shared): void {
  s.users--;
  if (s.users > 0) return;
  if (servers.get(key) === s) servers.delete(key);
  s.server.close();
  s.server.closeAllConnections?.();
}
