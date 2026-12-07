/**
 * `kindle/status`: the Kindles one a line, with their battery (drawn, and in
 * figures), whether they charge and when they last asked. Small enough for
 * the foot of a Kindle's own page: it shows itself.
 */
import { defineWidget, drawEmpty, matchFilter, t, type Theme } from '@kiosko/sdk';
import { L } from './i18n.ts';
import { demoKindles, SOURCE, type KindleRow, type Kindles } from './source.ts';

const rowsOf = (sources: Record<string, unknown>, filter: string[]): KindleRow[] =>
  ((sources[SOURCE] as Kindles | undefined)?.kindles ?? []).filter((k) => matchFilter([k.screenName, k.screenId], filter));

type G = Parameters<NonNullable<Parameters<typeof defineWidget>[0]['render']>>[0];

/** A battery outline, its level filled, and a bolt when it charges. Only lines and fills of the theme's ink. */
function battery(g: G, x: number, y: number, h: number, level: number | null, charging: boolean, theme: Theme, tone: string | null): number {
  const w = h * 1.9, lw = Math.max(1, Math.round(h / 9));
  g.save();
  g.strokeStyle = tone ?? theme.colors.ink;
  g.fillStyle = tone ?? theme.colors.ink;
  g.lineWidth = lw;
  g.strokeRect(x + lw / 2, y + lw / 2, w - lw - h * 0.15, h - lw);
  g.fillRect(x + w - h * 0.15, y + h * 0.3, h * 0.15, h * 0.4);
  if (level !== null) {
    const inner = w - lw * 4 - h * 0.15;
    g.fillRect(x + lw * 2, y + lw * 2, Math.max(0, (inner * level) / 100), h - lw * 4);
  }
  if (charging) {
    // A bolt in the paper's colour over the fill, outlined so it reads over the empty part too.
    const cx = x + (w - h * 0.15) / 2, s = h * 0.42;
    g.beginPath();
    g.moveTo(cx + s * 0.15, y + h / 2 - s);
    g.lineTo(cx - s * 0.45, y + h / 2 + s * 0.1);
    g.lineTo(cx - s * 0.02, y + h / 2 + s * 0.1);
    g.lineTo(cx - s * 0.15, y + h / 2 + s);
    g.lineTo(cx + s * 0.45, y + h / 2 - s * 0.1);
    g.lineTo(cx + s * 0.02, y + h / 2 - s * 0.1);
    g.closePath();
    g.fillStyle = theme.colors.bg;
    g.fill();
    g.lineWidth = Math.max(1, lw * 0.6);
    g.stroke();
  }
  g.restore();
  return w;
}

export const status = defineWidget({
  id: 'status',
  name: L('Kindle status', 'Estado del Kindle', 'Kindle-Status', 'Kindle 状态', 'Kindle 狀態'),
  description: L(
    'Each Kindle screen on a line: its battery, whether it charges and when it last asked for its picture. On a Kindle’s own page it shows its own battery.',
    'Cada pantalla Kindle en una línea: su batería, si carga y cuándo pidió su imagen por última vez. En la página del propio Kindle muestra su batería.',
    'Jeder Kindle-Bildschirm in einer Zeile: sein Akku, ob er lädt und wann er zuletzt sein Bild holte. Auf der eigenen Seite eines Kindles zeigt er dessen Akku.',
    '每个 Kindle 屏幕一行：电量、是否充电以及最近一次请求画面的时间。放在 Kindle 自己的页面上即显示它自己的电量。',
    '每個 Kindle 螢幕一行：電量、是否充電以及最近一次請求畫面的時間。放在 Kindle 自己的頁面上即顯示它自己的電量。',
  ),
  icon: 'battery-medium',
  category: 'system',
  tags: ['kindle', 'e-ink', 'battery', 'batería'],
  size: { min: { w: 160, h: 28 }, preferred: { w: 360, h: 60 } },
  sources: [SOURCE],
  options: t.object({
    screens: t.filter({
      label: L('Screens', 'Pantallas', 'Bildschirme', '屏幕', '螢幕'),
      help: L('Names or ids of the Kindle screens to show. Empty: all.', 'Nombres o ids de las pantallas Kindle que mostrar. Vacío: todas.', 'Namen oder IDs der anzuzeigenden Kindle-Bildschirme. Leer: alle.', '要显示的 Kindle 屏幕名称或 ID。留空：全部。', '要顯示的 Kindle 螢幕名稱或 ID。留空：全部。'),
    }),
    batteryWarn: t.integer({
      default: 30,
      min: 0,
      max: 100,
      unit: '%',
      label: L('Battery in amber under', 'Batería en ámbar por debajo de', 'Akku gelb unter', '电量低于此值显示琥珀色', '電量低於此值顯示琥珀色'),
      help: L('Only while it isn’t charging. 0: never.', 'Solo si no está cargando. 0: nunca.', 'Nur wenn er nicht lädt. 0: nie.', '仅在未充电时。0：从不。', '僅在未充電時。0：從不。'),
    }),
    batteryAlert: t.integer({
      default: 15,
      min: 0,
      max: 100,
      unit: '%',
      label: L('Battery in red under', 'Batería en rojo por debajo de', 'Akku rot unter', '电量低于此值显示红色', '電量低於此值顯示紅色'),
      help: L('Only while it isn’t charging. 0: never.', 'Solo si no está cargando. 0: nunca.', 'Nur wenn er nicht lädt. 0: nie.', '仅在未充电时。0：从不。', '僅在未充電時。0：從不。'),
    }),
    showName: t.boolean({ default: true, label: L('Show the screen’s name', 'Mostrar el nombre de la pantalla', 'Namen des Bildschirms zeigen', '显示屏幕名称', '顯示螢幕名稱') }),
  }),
  redraw: 'minute',
  empty: ({ options, sources }) => !rowsOf(sources, options.screens).length,
  render(g, ctx) {
    const { box, kit, theme, options } = ctx;
    const rows = rowsOf(ctx.sources, options.screens);
    if (!rows.length) return drawEmpty(g, ctx, ctx.t(L('No Kindle has asked yet', 'Ningún Kindle ha pedido aún', 'Noch kein Kindle hat gefragt', '尚无 Kindle 请求', '尚無 Kindle 請求')));
    const rowH = Math.min(box.h / rows.length, Math.max(24, box.h));
    const size = Math.max(10, Math.min(rowH * 0.5, 40, box.w / 6.5));
    rows.forEach((k, i) => {
      const y = box.y + i * rowH;
      const mid = y + rowH / 2;
      const under = (limit: number) => limit > 0 && k.battery !== null && k.battery < limit && k.charging === false;
      const tone = under(options.batteryAlert) ? theme.colors.alert : under(options.batteryWarn) ? theme.colors.warn : null;
      let x = box.x;
      const bh = size * 0.8;
      x += battery(g, x, mid - bh / 2, bh, k.battery, !!k.charging, theme, tone) + size * 0.35;
      const pct = k.battery === null ? '—' : `${k.battery} %`;
      x += kit.drawTracked(g, pct, x, mid + size * 0.36, { size, family: theme.fonts.sansBold, color: tone ?? theme.colors.ink }) + size * 0.5;
      const when = !k.present ? ctx.t(L('not asking', 'no pide', 'fragt nicht', '未请求', '未請求')) : k.lastAskAt ? ctx.fmt.ago(k.lastAskAt) : '';
      const parts = [options.showName ? k.screenName : '', when].filter(Boolean).join(' · ');
      const small = Math.max(11, size * 0.8);
      const text = kit.truncate(g, parts, box.x + box.w - x, { size: small, family: theme.fonts.sans });
      kit.drawTracked(g, text, x, mid + small * 0.36, { size: small, family: theme.fonts.sans, color: k.present ? theme.colors.inkDim : theme.colors.warn });
    });
  },
  demo: ({ now }) => ({ sources: { [SOURCE]: demoKindles(now) } }),
});
