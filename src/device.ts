/**
 * The `kindle/screen` device: a Kindle on the local network that asks for
 * its picture every minute (a pull screen, docs/plugins.md of Kiosko). Kiosko
 * paints the page just after the minute turns, already in the panel's 16
 * grays and upright for it; the plugin keeps it, and tells the Kindle when
 * it asks whether to draw it and how (see screen.ts and docs/protocol.md).
 */
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join as joinPath } from 'node:path';
import { defineDevice, t, type DeviceCapabilities, type DeviceContext, type Localized } from '@kiosko/sdk';
import { L, each } from './i18n.ts';
import { DEFAULT_REFRESH } from './policy.ts';
import { PROFILES, profileById } from './profiles.ts';
import { KindleScreen, intervalOf, leadOf, type ScreenOptions, type ScreenState } from './screen.ts';
import { join, TOKEN } from './server.ts';

export const DEFAULT_PORT = 7433;

const MODEL_LABELS = Object.fromEntries([
  ['auto', L('Find out from the Kindle', 'Lo dice el Kindle', 'Vom Kindle erkennen', '由 Kindle 自动识别', '由 Kindle 自動識別')],
  ...PROFILES.map((p) => [p.id, `${p.name}${p.width ? ` · ${p.width}×${p.height}` : ''}`]),
]) as Record<string, Localized>;

export const deviceOptions = t.object({
  token: t.string({
    secret: true,
    label: L('Access token', 'Token de acceso', 'Zugangstoken', '访问令牌', '存取權杖'),
    help: L(
      'Goes in the address the Kindle asks (http://…/v1/<token>/next): 16 to 64 letters, digits, - or _. Empty: the screen’s status suggests one to paste here. Change it to shut out a Kindle that had the old one.',
      'Va en la dirección que pide el Kindle (http://…/v1/<token>/next): de 16 a 64 letras, cifras, - o _. Vacío: el estado de la pantalla te sugiere uno para pegarlo aquí. Cámbialo para dejar fuera a un Kindle que tuviera el viejo.',
      'Steht in der Adresse, die der Kindle abfragt (http://…/v1/<token>/next): 16 bis 64 Buchstaben, Ziffern, - oder _. Leer: Der Status des Bildschirms schlägt einen zum Einfügen vor. Ändere ihn, um einen Kindle mit dem alten auszusperren.',
      '写在 Kindle 请求的地址里（http://…/v1/<令牌>/next）：16 到 64 个字母、数字、- 或 _。留空：屏幕状态会建议一个，复制到这里即可。更换它即可把持有旧令牌的 Kindle 拒之门外。',
      '寫在 Kindle 請求的網址裡（http://…/v1/<權杖>/next）：16 到 64 個字母、數字、- 或 _。留空：螢幕狀態會建議一個，複製到這裡即可。更換它即可把持有舊權杖的 Kindle 擋在門外。',
    ),
  }),
  model: t.enum(['auto', ...PROFILES.map((p) => p.id)] as const, {
    default: 'auto',
    label: L('Model', 'Modelo', 'Modell', '型号', '型號'),
    help: L(
      'Found out from the serial number the Kindle sends. Choose one to force it; a Colorsoft gets colour only when chosen here. Only the Kindle 4 NT is being tried on a real device; the others follow KOReader, FBInk and MobileRead.',
      'Se sabe por el número de serie que manda el Kindle. Elige uno para forzarlo; un Colorsoft solo recibe color si lo eliges aquí. Solo el Kindle 4 NT se está probando con uno de verdad; los demás siguen a KOReader, FBInk y MobileRead.',
      'Wird an der Seriennummer erkannt, die der Kindle schickt. Wähle eines, um es festzulegen; ein Colorsoft bekommt nur Farbe, wenn er hier gewählt ist. Nur der Kindle 4 NT wird an einem echten Gerät getestet; die anderen folgen KOReader, FBInk und MobileRead.',
      '根据 Kindle 发送的序列号识别。可选择一个强制使用；Colorsoft 只有在这里选中时才会收到彩色画面。目前只有 Kindle 4 NT 在真机上测试；其余型号依据 KOReader、FBInk 和 MobileRead 的资料。',
      '根據 Kindle 傳送的序號識別。可選擇一個強制使用；Colorsoft 只有在這裡選取時才會收到彩色畫面。目前只有 Kindle 4 NT 在實機上測試；其餘型號依據 KOReader、FBInk 和 MobileRead 的資料。',
    ),
    labels: MODEL_LABELS,
  }),
  intervalMs: t.duration({
    default: 60_000,
    min: 30_000,
    max: 3_600_000,
    label: L('Asks every', 'Pide cada', 'Fragt alle', '请求间隔', '請求間隔'),
    help: L('At the start of each minute (or each interval), by Kiosko’s clock: the Kindle is told how long to sleep. At least 30 s.', 'Al empezar cada minuto (o cada intervalo), por el reloj de Kiosko: al Kindle se le dice cuánto dormir. Como poco, 30 s.', 'Zu Beginn jeder Minute (oder jedes Intervalls), nach Kioskos Uhr: Dem Kindle wird gesagt, wie lange er schlafen soll. Mindestens 30 s.', '按 Kiosko 的时钟，在每分钟（或每个间隔）开始时请求：会告诉 Kindle 睡多久。至少 30 秒。', '依 Kiosko 的時鐘，在每分鐘（或每個間隔）開始時請求：會告訴 Kindle 睡多久。至少 30 秒。'),
  }),
  fullEveryMs: t.duration({
    default: DEFAULT_REFRESH.fullEveryMs,
    label: L('Full refresh every', 'Refresco completo cada', 'Vollständig auffrischen alle', '完整刷新间隔', '完整刷新間隔'),
    help: L('A full refresh (with a flash) clears the ghosts that quick ones leave. Only with a change: an unchanged screen never flashes. 0: only for new pages.', 'Un refresco completo (con destello) limpia el fantasma que dejan los rápidos. Solo si algo cambia: una pantalla igual nunca destella. 0: solo al cambiar de página.', 'Ein vollständiges Auffrischen (mit Blitz) entfernt die Geisterbilder schneller Auffrischungen. Nur bei einer Änderung: Ein unveränderter Bildschirm blitzt nie. 0: nur bei neuen Seiten.', '完整刷新（会闪一下）可清除快速刷新留下的残影。只在有变化时进行：画面不变就不会闪。0：只在换页时。', '完整刷新（會閃一下）可清除快速刷新留下的殘影。只在有變化時進行：畫面不變就不會閃。0：只在換頁時。'),
  }),
  fullOnTheHour: t.boolean({
    default: DEFAULT_REFRESH.fullOnTheHour,
    label: L('Also on the hour', 'También a la hora en punto', 'Auch zur vollen Stunde', '整点也完整刷新', '整點也完整刷新'),
  }),
  fullAbovePct: t.integer({
    default: DEFAULT_REFRESH.fullAbovePct,
    min: 0,
    max: 100,
    unit: '%',
    label: L('Full refresh when this much changes', 'Refresco completo si cambia más de', 'Vollständig auffrischen ab dieser Änderung', '变化超过此比例时完整刷新', '變化超過此比例時完整刷新'),
    help: L('Of the screen’s pixels: a new page. 0: never for this.', 'De los píxeles de la pantalla: una página nueva. 0: nunca por esto.', 'Der Pixel des Bildschirms: eine neue Seite. 0: nie deswegen.', '占屏幕像素的比例：相当于换了一页。0：不因此刷新。', '佔螢幕像素的比例：相當於換了一頁。0：不因此刷新。'),
  }),
  depth: t.enum(['auto', '8', '4'] as const, {
    default: 'auto',
    advanced: true,
    label: L('Picture depth', 'Profundidad de la imagen', 'Bildtiefe', '图片位深', '圖片位元深度'),
    labels: {
      auto: L('Automatic (8-bit gray; colour on a Colorsoft)', 'Automática (gris de 8 bits; color en un Colorsoft)', 'Automatisch (8-Bit-Grau; Farbe auf einem Colorsoft)', '自动（8 位灰度；Colorsoft 为彩色）', '自動（8 位元灰階；Colorsoft 為彩色）'),
      '8': L('8-bit gray', 'Gris de 8 bits', '8-Bit-Grau', '8 位灰度', '8 位元灰階'),
      '4': L('4-bit gray (smaller; not every eips takes it)', 'Gris de 4 bits (más pequeña; no todo eips la acepta)', '4-Bit-Grau (kleiner; nicht jedes eips nimmt es)', '4 位灰度（更小；并非所有 eips 都支持）', '4 位元灰階（更小；並非所有 eips 都支援）'),
    },
  }),
  host: t.string({
    default: '0.0.0.0',
    advanced: true,
    risk: 'network',
    label: L('Listen on', 'Escuchar en', 'Lauscht auf', '监听地址', '監聽位址'),
    help: L('0.0.0.0: the local network, where the Kindle is. 127.0.0.1: this computer only (tests).', '0.0.0.0: la red local, donde está el Kindle. 127.0.0.1: solo este ordenador (pruebas).', '0.0.0.0: das lokale Netz, wo der Kindle ist. 127.0.0.1: nur dieser Rechner (Tests).', '0.0.0.0：局域网（Kindle 所在）。127.0.0.1：仅本机（测试用）。', '0.0.0.0：區域網路（Kindle 所在）。127.0.0.1：僅本機（測試用）。'),
  }),
  port: t.integer({
    default: DEFAULT_PORT,
    min: 1,
    max: 65535,
    advanced: true,
    label: L('Port', 'Puerto', 'Port', '端口', '連接埠'),
    help: L('Every Kindle screen can share it: each has its own token.', 'Todas las pantallas Kindle pueden compartirlo: cada una tiene su token.', 'Alle Kindle-Bildschirme können ihn teilen: Jeder hat sein eigenes Token.', '所有 Kindle 屏幕可共用：各自有自己的令牌。', '所有 Kindle 螢幕可共用：各自有自己的權杖。'),
  }),
  askOffsetMs: t.duration({
    default: 5_000,
    min: 2_000,
    max: 30_000,
    advanced: true,
    label: L('Asks this long after the minute turns', 'Pide este rato después del cambio de minuto', 'Fragt so lange nach dem Minutenwechsel', '整分后多久请求', '整分後多久請求'),
    help: L('Kiosko paints a second after the minute turns, so the picture is ready when the Kindle asks.', 'Kiosko pinta un segundo después del cambio de minuto, para que la imagen esté lista cuando la pida el Kindle.', 'Kiosko zeichnet eine Sekunde nach dem Minutenwechsel, damit das Bild bereit ist, wenn der Kindle fragt.', 'Kiosko 在整分后一秒绘制，Kindle 请求时画面已就绪。', 'Kiosko 在整分後一秒繪製，Kindle 請求時畫面已就緒。'),
  }),
});

export type DeviceOptions = ScreenOptions & { token: string; host: string; port: number };

/** What the screen can show, from its options: 16 grays (colour on a Colorsoft chosen by hand), asked for, painted a second after the minute turns. */
export function capabilitiesFor(o: Pick<DeviceOptions, 'model' | 'askOffsetMs'>): DeviceCapabilities {
  const color = !!profileById(o.model)?.color;
  return {
    formats: color ? ['rgba'] : ['gray8'],
    color: color ? { kind: 'rgb' } : { kind: 'gray', levels: 16 },
    dither: 'ordered',
    mode: 'pull',
    presence: true,
    leadMs: leadOf(o.askOffsetMs || 5_000),
  };
}

/** A token to suggest: 128 random bits, URL-safe. */
export const newToken = (): string => randomBytes(16).toString('base64url');

/** The address a Kindle on the network reaches this computer at (the first IPv4 that isn't loopback). */
export function lanAddress(host: string): string {
  if (host !== '0.0.0.0' && host !== '::' && host !== '') return host.includes(':') ? `[${host}]` : host;
  for (const list of Object.values(networkInterfaces())) for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  return '127.0.0.1';
}

const safeId = (id: string): string => id.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'screen';

/** Where a screen's state is kept for the `kindle/kindles` source (in the cache: RAM on Linux). */
export const stateFile = (cacheDir: string, screenId: string): string => joinPath(cacheDir, 'kindles', `${safeId(screenId)}.json`);

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

function writeJson(file: string, value: unknown): void {
  mkdirSync(joinPath(file, '..'), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 });
  renameSync(tmp, file);
}

const hhmm = (t: number): string => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** The status line of a screen whose Kindle has asked (or not yet). */
export function statusOf(s: ScreenState, url: string): Localized {
  if (!s.lastAskAt) return L(`Waiting for the Kindle at ${url}`, `Esperando al Kindle en ${url}`, `Wartet auf den Kindle unter ${url}`, `等待 Kindle 访问 ${url}`, `等待 Kindle 存取 ${url}`);
  const model = s.profileName ?? L('Kindle (model unknown)', 'Kindle (modelo desconocido)', 'Kindle (Modell unbekannt)', 'Kindle（型号未知）', 'Kindle（型號未知）');
  return each((lang) => {
    const name = typeof model === 'string' ? model : ((model as Record<string, string>)[lang] ?? '');
    const asked = { en: `asked at ${hhmm(s.lastAskAt)}`, es: `pidió a las ${hhmm(s.lastAskAt)}`, de: `fragte um ${hhmm(s.lastAskAt)}`, 'zh-Hans': `${hhmm(s.lastAskAt)} 请求`, 'zh-Hant': `${hhmm(s.lastAskAt)} 請求` }[lang]!;
    const gone = !s.present ? { en: 'not asking any more', es: 'ya no pide', de: 'fragt nicht mehr', 'zh-Hans': '已不再请求', 'zh-Hant': '已不再請求' }[lang]! : null;
    const charging = s.charging ? { en: ' charging', es: ' cargando', de: ' lädt', 'zh-Hans': ' 充电中', 'zh-Hant': ' 充電中' }[lang]! : '';
    const battery = s.battery !== null ? `${{ en: 'battery', es: 'batería', de: 'Akku', 'zh-Hans': '电量', 'zh-Hant': '電量' }[lang]} ${s.battery} %${charging}` : null;
    const client = s.client ? `${{ en: 'client', es: 'cliente', de: 'Client', 'zh-Hans': '客户端', 'zh-Hant': '用戶端' }[lang]} ${s.client}` : null;
    return [name, asked, gone, battery, client, url].filter(Boolean).join(' · ');
  });
}

export const screen = defineDevice({
  id: 'screen',
  name: L('Kindle (asks over the network)', 'Kindle (pide por la red)', 'Kindle (fragt über das Netz)', 'Kindle（通过网络请求）', 'Kindle（透過網路請求）'),
  description: L(
    'A jailbroken Kindle on the local network that asks for its picture every minute and draws it in its 16 grays: only what changed, with a full refresh now and then. The Kindle needs a small client of its own (see the plugin’s docs/protocol.md).',
    'Un Kindle con jailbreak en la red local que pide su imagen cada minuto y la pinta en sus 16 grises: solo lo que cambia, con un refresco completo de vez en cuando. El Kindle necesita un cliente pequeño propio (ver docs/protocol.md del plugin).',
    'Ein Kindle mit Jailbreak im lokalen Netz, der jede Minute sein Bild holt und in seinen 16 Graustufen zeichnet: nur das Geänderte, ab und zu vollständig aufgefrischt. Der Kindle braucht einen kleinen eigenen Client (siehe docs/protocol.md des Plugins).',
    '局域网中已越狱的 Kindle，每分钟请求一次画面并以 16 级灰度绘制：只更新变化的部分，不时完整刷新一次。Kindle 需要一个小客户端（见插件的 docs/protocol.md）。',
    '區域網路中已越獄的 Kindle，每分鐘請求一次畫面並以 16 階灰度繪製：只更新變化的部分，不時完整刷新一次。Kindle 需要一個小用戶端（見外掛的 docs/protocol.md）。',
  ),
  icon: 'book-open',
  options: deviceOptions,
  capabilities: (o) => capabilitiesFor(o),
  async open(ctx: DeviceContext<DeviceOptions>) {
    const o = ctx.options;
    const opts: ScreenOptions = { ...o, intervalMs: intervalOf(o) };
    const token = (o.token ?? '').trim();
    if (!token || !TOKEN.test(token)) {
      // Nothing is served without a token. A suggestion, kept so it doesn't change at every start; it means nothing until pasted.
      const file = joinPath(ctx.dataDir, `suggested-token-${safeId(ctx.screen.id)}`);
      let suggestion = '';
      try {
        suggestion = readFileSync(file, 'utf8').trim();
      } catch {
        /* none yet */
      }
      if (!TOKEN.test(suggestion)) {
        suggestion = newToken();
        try {
          mkdirSync(ctx.dataDir, { recursive: true });
          writeFileSync(file, suggestion, { mode: 0o600 });
        } catch {
          /* shown all the same */
        }
      }
      const bad = !!token;
      ctx.setStatus({
        ok: false,
        message: bad
          ? L(`The access token must be 16 to 64 letters, digits, - or _; for instance ${suggestion}`, `El token de acceso debe tener de 16 a 64 letras, cifras, - o _; por ejemplo ${suggestion}`, `Das Zugangstoken muss 16 bis 64 Buchstaben, Ziffern, - oder _ haben; zum Beispiel ${suggestion}`, `访问令牌须为 16 到 64 个字母、数字、- 或 _，例如 ${suggestion}`, `存取權杖須為 16 到 64 個字母、數字、- 或 _，例如 ${suggestion}`)
          : L(`Needs an access token: paste this one in Connection → Access token: ${suggestion}`, `Necesita un token de acceso: pega este en Conexión → Token de acceso: ${suggestion}`, `Braucht ein Zugangstoken: füge dieses unter Verbindung → Zugangstoken ein: ${suggestion}`, `需要访问令牌：把这个粘贴到“连接 → 访问令牌”：${suggestion}`, `需要存取權杖：把這個貼到「連線 → 存取權杖」：${suggestion}`),
      });
      return {};
    }
    const file = stateFile(ctx.cacheDir, ctx.screen.id);
    const kept = readJson<ScreenState>(file);
    let url = '';
    let lastWrite = 0;
    const show = (s: ScreenState) => {
      const p = profileById(s.profile ?? '');
      ctx.setStatus({ ok: s.present || !s.lastAskAt, message: statusOf(s, url), ...(p?.width ? { detected: { width: p.width, height: p.height, rotate: 0 } } : {}) });
    };
    const kindle = new KindleScreen(
      opts,
      {
        now: () => Date.now(),
        latest: () => ctx.latest(),
        paintNow: (ms) => ctx.paintNow(ms),
        wakeAt: (at) => ctx.wakeAt(at),
        setPresence: (state, why) => ctx.setPresence(state, why),
        changed: (s) => {
          show(s);
          const now = Date.now();
          // At most every 20 s (a Kindle asks once a minute): the cache is RAM on Linux anyway.
          if (now - lastWrite < 20_000 && s.present) return;
          lastWrite = now;
          try {
            writeJson(file, s);
          } catch (err) {
            ctx.log(`cannot keep the state: ${err instanceof Error ? err.message : String(err)}`);
          }
        },
      },
      { id: ctx.screen.id, name: ctx.screen.name },
      kept,
    );
    const joined = await join(o.host || '0.0.0.0', o.port || DEFAULT_PORT, token, kindle, (m) => ctx.log(m));
    url = `http://${lanAddress(o.host || '0.0.0.0')}:${joined.port}/v1/${token.slice(0, 4)}…/next`;
    try {
      writeJson(file, kindle.state);
    } catch {
      /* the source shows less */
    }
    show(kindle.state);
    const timer = setInterval(() => kindle.tick(), 60_000);
    timer.unref?.();
    return {
      close() {
        clearInterval(timer);
        joined.leave();
        kindle.state.present = false;
        try {
          writeJson(file, kindle.state);
        } catch {
          /* gone with it */
        }
      },
    };
  },
});
