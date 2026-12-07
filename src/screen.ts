/**
 * One Kindle screen: what it answers when its Kindle asks (docs/protocol.md).
 * Kept apart from the SDK's device context (`Hooks`), so the tests drive it
 * with a fake clock and fake frames.
 */
import { createHash } from 'node:crypto';
import type { DeviceFrame, DevicePresence } from '@kiosko/sdk';
import { diff, type Rect } from './diff.ts';
import { decide, nextAsk, whole, type Refresh, type RefreshOptions } from './policy.ts';
import { encodePngAsync, type PngKind } from './png.ts';
import { chooseProfile, detect, type KindleProfile } from './profiles.ts';
import type { Reply, Route } from './server.ts';

export interface ScreenOptions extends RefreshOptions {
  model: string;
  depth: 'auto' | '4' | '8';
  intervalMs: number;
  askOffsetMs: number;
}

/** The least time between two requests the plugin asks for. */
export const MIN_INTERVAL_MS = 30_000;
/** Kiosko paints this long after the minute turns, before the Kindle asks (`askOffsetMs` − lead). */
export const PAINT_AFTER_TICK_MS = 1_000;

export const leadOf = (askOffsetMs: number): number => Math.max(1_000, askOffsetMs - PAINT_AFTER_TICK_MS);
export const intervalOf = (o: Pick<ScreenOptions, 'intervalMs'>): number => Math.max(MIN_INTERVAL_MS, Math.min(3_600_000, o.intervalMs || 60_000));

/** What the Kindle told about itself. */
export interface ClientInfo {
  code: string | null;
  fb: { width: number; height: number } | null;
  battery: number | null;
  charging: boolean | null;
  client: string | null;
}

/** What the screen keeps about its Kindle (and writes for the `kindle/kindles` source). */
export interface ScreenState {
  screenId: string;
  screenName: string;
  profile: string | null;
  profileName: string | null;
  detectedBy: 'code' | 'size' | 'option' | 'none';
  battery: number | null;
  charging: boolean | null;
  client: string | null;
  lastAskAt: number;
  lastFullAt: number;
  lastRefresh: Refresh | null;
  intervalMs: number;
  nextAskAt: number | null;
  present: boolean;
}

export interface Hooks {
  now(): number;
  latest(): DeviceFrame | null;
  paintNow(timeoutMs?: number): Promise<DeviceFrame | null>;
  wakeAt(at: number | null): void;
  setPresence(state: DevicePresence, why?: string): void;
  /** After every request (and when presence changes): the state to show and keep. */
  changed(state: ScreenState): void;
}

interface Entry {
  etag: string;
  seq: number;
  kind: PngKind;
  width: number;
  height: number;
  stride: number;
  bpp: 1 | 4;
  pixels: Buffer;
  png: Promise<Buffer> | null;
}

/** Pictures kept by their etag, so a Kindle's `have` can be compared with the new one. */
const KEEP = 3;

const ETAG = /^[0-9a-f]{16}[48c]$/;

export function parseClient(q: URLSearchParams): ClientInfo {
  const code = q.get('model') ?? q.get('serial');
  const fb = /^(\d{2,5})x(\d{2,5})$/.exec(q.get('fb') ?? '');
  const b = q.get('battery');
  const battery = b !== null && /^\d{1,3}$/.test(b) && Number(b) <= 100 ? Number(b) : null;
  const c = q.get('charging');
  const client = q.get('client');
  return {
    code: code && /^[0-9A-Za-z]{2,24}$/.test(code) ? code.toUpperCase() : null,
    fb: fb ? { width: Number(fb[1]), height: Number(fb[2]) } : null,
    battery,
    charging: c === '1' || c === 'true' || c === 'yes' ? true : c === '0' || c === 'false' || c === 'no' ? false : null,
    client: client && /^[0-9A-Za-z._+-]{1,32}$/.test(client) ? client : null,
  };
}

export class KindleScreen implements Route {
  readonly state: ScreenState;
  private readonly entries: Entry[] = [];
  /** The wake the Kindle was told: Kiosko paints `leadMs` before it. */
  private expected: number | null = null;
  private detected: { profile: KindleProfile | null; by: 'code' | 'size' | 'none' } = { profile: null, by: 'none' };

  private readonly o: ScreenOptions;
  private readonly hooks: Hooks;

  constructor(o: ScreenOptions, hooks: Hooks, screen: { id: string; name: string }, kept?: Partial<ScreenState> | null) {
    this.o = o;
    this.hooks = hooks;
    const p = chooseProfile(o.model, null);
    this.state = {
      screenId: screen.id,
      screenName: screen.name,
      profile: p?.id ?? null,
      profileName: p?.name ?? null,
      detectedBy: p ? 'option' : 'none',
      battery: kept?.battery ?? null,
      charging: kept?.charging ?? null,
      client: kept?.client ?? null,
      lastAskAt: kept?.lastAskAt ?? 0,
      lastFullAt: kept?.lastFullAt ?? 0,
      lastRefresh: null,
      intervalMs: intervalOf(o),
      nextAskAt: null,
      present: false,
    };
    if (kept?.profile && o.model === 'auto') {
      const k = chooseProfile(kept.profile, null);
      if (k) this.detected = { profile: k, by: kept.detectedBy === 'size' ? 'size' : 'code' };
      this.applyProfile();
    }
  }

  get profile(): KindleProfile | null {
    return chooseProfile(this.o.model, this.detected.profile);
  }

  private applyProfile(): void {
    const p = this.profile;
    this.state.profile = p?.id ?? null;
    this.state.profileName = p?.name ?? null;
    this.state.detectedBy = !p ? 'none' : this.o.model !== 'auto' ? 'option' : this.detected.by === 'none' ? 'none' : this.detected.by;
  }

  /** The PNG it is sent as: 8-bit gray (what `eips -g` takes everywhere), 4 bits if asked, RGB for a colour panel. */
  kindOf(frame: DeviceFrame): PngKind {
    if (frame.format === 'rgba') return 'rgb8';
    return this.o.depth === '4' ? 'gray4' : 'gray8';
  }

  private entryOf(frame: DeviceFrame): Entry {
    const kind = this.kindOf(frame);
    const found = this.entries.find((e) => e.seq === frame.seq && e.kind === kind);
    if (found) return found;
    const bpp: 1 | 4 = frame.format === 'rgba' ? 4 : 1;
    const stride = frame.stride || frame.width * bpp;
    const h = createHash('sha1').update(`${frame.width}x${frame.height}:`).update(frame.data).digest('hex').slice(0, 16);
    const etag = h + (kind === 'gray4' ? '4' : kind === 'gray8' ? '8' : 'c');
    const same = this.entries.find((e) => e.etag === etag);
    if (same) {
      same.seq = frame.seq;
      return same;
    }
    const e: Entry = { etag, seq: frame.seq, kind, width: frame.width, height: frame.height, stride, bpp, pixels: frame.data, png: null };
    this.entries.unshift(e);
    this.entries.length = Math.min(this.entries.length, KEEP);
    return e;
  }

  private pngOf(e: Entry): Promise<Buffer> {
    e.png ??= encodePngAsync(e.pixels, e.width, e.height, e.stride, e.kind);
    return e.png;
  }

  /** Whether the latest frame is the one painted for this request (see `next`). */
  private fresh(now: number): boolean {
    if (this.expected === null || !this.hooks.latest()) return false;
    const lead = leadOf(this.o.askOffsetMs);
    return now >= this.expected - lead + 500 && now - this.expected < this.state.intervalMs / 2;
  }

  async handle(rest: string, q: URLSearchParams, req: { ifNoneMatch: string | undefined; head: boolean }): Promise<Reply> {
    if (rest === 'next') return this.next(q);
    if (rest === 'frame.png') {
      const f = this.hooks.latest();
      return f ? this.picture(this.entryOf(f), req.ifNoneMatch) : { status: 404, headers: { 'content-type': 'text/plain' }, body: 'error=no-picture-yet\n' };
    }
    const m = /^frame\/([0-9a-f]{16}[48c])\.png$/.exec(rest);
    if (m) {
      const e = this.entries.find((x) => x.etag === m[1]);
      return e ? this.picture(e, req.ifNoneMatch) : { status: 404, headers: { 'content-type': 'text/plain' }, body: 'error=gone\n' };
    }
    return { status: 404, headers: { 'content-type': 'text/plain' }, body: 'error=not-found\n' };
  }

  private async picture(e: Entry, ifNoneMatch: string | undefined): Promise<Reply> {
    const etag = `"${e.etag}"`;
    if (ifNoneMatch && ifNoneMatch.split(',').some((t) => t.trim().replace(/^W\//, '') === etag)) return { status: 304, headers: { etag } };
    return { status: 200, headers: { 'content-type': 'image/png', etag }, body: await this.pngOf(e) };
  }

  /** The answer to `GET /v1/<token>/next`: what to draw, and when to ask again. */
  async next(q: URLSearchParams): Promise<Reply> {
    const now = this.hooks.now();
    const info = parseClient(q);
    if (this.o.model === 'auto' && (info.code || info.fb)) {
      const d = detect({ code: info.code, fb: info.fb });
      if (d.profile) this.detected = { profile: d.profile, by: d.by };
    }
    this.applyProfile();
    const s = this.state;
    if (info.battery !== null) s.battery = info.battery;
    if (info.charging !== null) s.charging = info.charging;
    if (info.client) s.client = info.client;
    s.lastAskAt = now;
    if (!s.present) this.hooks.setPresence('present', `asked at ${new Date(now).toISOString()}`);
    s.present = true;

    const frame = this.fresh(now) ? this.hooks.latest() : await this.hooks.paintNow(4_000);
    const at = nextAsk(this.hooks.now(), s.intervalMs, this.o.askOffsetMs);
    this.expected = at;
    this.hooks.wakeAt(at);
    s.nextAskAt = at;
    const sleep = Math.max(1, Math.round((at - this.hooks.now()) / 1000));
    const lines: [string, string | number][] = [['v', 1]];
    if (!frame) {
      s.lastRefresh = 'none';
      this.hooks.changed(s);
      lines.push(['refresh', 'none'], ['reason', 'waiting'], ['sleep', Math.min(sleep, 10)]);
      return this.text(lines);
    }
    const cur = this.entryOf(frame);
    const have = q.get('have');
    const old = have && ETAG.test(have) ? this.entries.find((e) => e.etag === have) : undefined;
    const known = !!old && old.width === cur.width && old.height === cur.height && old.bpp === cur.bpp;
    const same = known && old!.etag === cur.etag;
    const change = known && !same ? diff(old!.pixels, cur.pixels, cur.width, cur.height, cur.stride, cur.bpp) : { rect: null, fraction: 0 };
    const d = decide({ known, same, fraction: change.fraction, now, lastFullAt: s.lastFullAt }, this.o);
    if (d.refresh === 'full') s.lastFullAt = now;
    s.lastRefresh = d.refresh;
    const rect: Rect = d.refresh === 'partial' && change.rect ? change.rect : whole(cur.width, cur.height);
    const png = await this.pngOf(cur);
    lines.push(
      ['refresh', d.refresh],
      ['reason', d.reason],
      ['etag', cur.etag],
      ['image', `frame/${cur.etag}.png`],
      ['bytes', png.length],
      ['format', cur.kind === 'gray4' ? 'png4' : cur.kind === 'gray8' ? 'png8' : 'png24'],
      ['width', cur.width],
      ['height', cur.height],
      ['x', rect.x],
      ['y', rect.y],
      ['w', rect.w],
      ['h', rect.h],
      ['sleep', sleep],
      ['model', s.profile ?? 'unknown'],
    );
    this.hooks.changed(s);
    return this.text(lines);
  }

  private text(lines: [string, string | number][]): Reply {
    return { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: lines.map(([k, v]) => `${k}=${v}`).join('\n') + '\n' };
  }

  /** Called every minute: absent once it has missed three requests (and at least three minutes). */
  tick(): void {
    const s = this.state;
    if (!s.present || !s.lastAskAt) return;
    const quiet = this.hooks.now() - s.lastAskAt;
    if (quiet > Math.max(3 * s.intervalMs, 180_000)) {
      s.present = false;
      this.expected = null;
      this.hooks.wakeAt(null);
      this.hooks.setPresence('absent', `no request for ${Math.round(quiet / 60_000)} min`);
      this.hooks.changed(s);
    }
  }
}
