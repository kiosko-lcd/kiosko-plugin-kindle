/**
 * `kindle/kindles`: the Kindle screens and what their Kindles last said
 * (battery, charging, client, when they asked), read from what each screen
 * keeps in the plugin's cache. With its optional alert: a Kindle's battery
 * running low while it isn't charging (a charger that came loose).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineSource, t } from '@kiosko/sdk';
import { L, each } from './i18n.ts';
import type { ScreenState } from './screen.ts';

export interface KindleRow {
  screenId: string;
  screenName: string;
  model: string | null;
  battery: number | null;
  charging: boolean | null;
  client: string | null;
  lastAskAt: number;
  present: boolean;
}

export interface Kindles {
  kindles: KindleRow[];
}

export const SOURCE = 'kindle/kindles';

/** The screens' state files in `cacheDir/kindles`. */
export function readKindles(cacheDir: string): Kindles {
  const dir = join(cacheDir, 'kindles');
  let files: string[] = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  } catch {
    return { kindles: [] };
  }
  const kindles: KindleRow[] = [];
  for (const f of files.sort()) {
    try {
      const s = JSON.parse(readFileSync(join(dir, f), 'utf8')) as ScreenState;
      if (typeof s.screenId !== 'string') continue;
      kindles.push({ screenId: s.screenId, screenName: String(s.screenName ?? s.screenId), model: s.profileName ?? null, battery: typeof s.battery === 'number' ? s.battery : null, charging: typeof s.charging === 'boolean' ? s.charging : null, client: s.client ?? null, lastAskAt: Number(s.lastAskAt) || 0, present: !!s.present });
    } catch {
      /* half written: next time */
    }
  }
  return { kindles };
}

export const demoKindles = (now: number): Kindles => ({
  kindles: [
    { screenId: 'kindle-hall', screenName: 'Hall', model: 'Kindle 4 NT (2011)', battery: 100, charging: true, client: '0.1.0', lastAskAt: now - 25_000, present: true },
    { screenId: 'kindle-desk', screenName: 'Desk', model: 'Kindle Paperwhite 3', battery: 14, charging: false, client: '0.1.0', lastAskAt: now - 40_000, present: true },
  ],
});

export const kindlesSource = defineSource({
  id: 'kindles',
  name: L('Kindle screens', 'Pantallas Kindle', 'Kindle-Bildschirme', 'Kindle 屏幕', 'Kindle 螢幕'),
  description: L(
    'The Kindle screens and what their Kindles last said: battery, charging, client and when they asked.',
    'Las pantallas Kindle y lo último que dijeron sus Kindle: batería, si cargan, cliente y cuándo pidieron.',
    'Die Kindle-Bildschirme und was ihre Kindles zuletzt meldeten: Akku, Laden, Client und wann sie fragten.',
    'Kindle 屏幕以及它们最近报告的信息：电量、是否充电、客户端和请求时间。',
    'Kindle 螢幕以及它們最近回報的資訊：電量、是否充電、用戶端和請求時間。',
  ),
  options: t.object({
    batteryAlert: t.integer({
      default: 0,
      min: 0,
      max: 100,
      unit: '%',
      label: L('Urgent alert when the battery is under', 'Aviso urgente si la batería baja de', 'Dringender Hinweis, wenn der Akku unter', '电量低于此值时紧急提醒', '電量低於此值時緊急提醒'),
      help: L('Only while it isn’t charging; a critical alert, which quiet hours let through. 0: none.', 'Solo si no está cargando; un aviso crítico, que pasa también en horas de silencio. 0: ninguno.', 'Nur wenn er nicht lädt; ein kritischer Hinweis, der auch in Ruhezeiten kommt. 0: keiner.', '仅在未充电时；紧急提醒在免打扰时段也会显示。0：不提醒。', '僅在未充電時；緊急提醒在勿擾時段也會顯示。0：不提醒。'),
    }),
    batteryWarn: t.integer({
      default: 20,
      min: 0,
      max: 100,
      unit: '%',
      label: L('Alert when the battery is under', 'Aviso si la batería baja de', 'Hinweis, wenn der Akku unter', '电量低于此值时提醒', '電量低於此值時提醒'),
      help: L('Only while it isn’t charging: a Kindle that should be plugged in. 0: no alert.', 'Solo si no está cargando: un Kindle que debería estar enchufado. 0: sin aviso.', 'Nur wenn er nicht lädt: ein Kindle, der eingesteckt sein sollte. 0: kein Hinweis.', '仅在未充电时：本应插着电的 Kindle。0：不提醒。', '僅在未充電時：本應插著電的 Kindle。0：不提醒。'),
    }),
  }),
  intervalMs: 60_000,
  minIntervalMs: 15_000,
  timeoutMs: 5_000,
  background: true,
  async read(ctx) {
    return readKindles(ctx.cacheDir);
  },
  alerts: ({ data, options }) => {
    const o = options as { batteryWarn?: number; batteryAlert?: number };
    const under = (k: KindleRow, limit: number | undefined) => !!limit && k.present && k.battery !== null && k.battery < limit && k.charging === false;
    return ((data as Kindles | undefined)?.kindles ?? [])
      .filter((k) => under(k, o.batteryWarn ?? 20) || under(k, o.batteryAlert))
      .map((k) => ({
        id: `battery-${k.screenId}`,
        level: under(k, o.batteryAlert) ? ('critical' as const) : ('warn' as const),
        icon: 'triangle-alert',
        title: each((lang) => ({ en: `Kindle “${k.screenName}”: battery ${k.battery} %`, es: `Kindle «${k.screenName}»: batería al ${k.battery} %`, de: `Kindle „${k.screenName}“: Akku ${k.battery} %`, 'zh-Hans': `Kindle“${k.screenName}”：电量 ${k.battery}%`, 'zh-Hant': `Kindle「${k.screenName}」：電量 ${k.battery}%` })[lang]!),
        text: L('It isn’t charging: check its charger.', 'No está cargando: revisa el cargador.', 'Er lädt nicht: prüfe das Ladegerät.', '未在充电：请检查充电器。', '未在充電：請檢查充電器。'),
      }));
  },
  demo: ({ now }) => demoKindles(now),
});
