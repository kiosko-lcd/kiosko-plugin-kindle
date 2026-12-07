/**
 * Kindles as Kiosko screens: a jailbroken Kindle on the local network asks
 * for its picture every minute and draws it in its 16 grays. This is
 * Kiosko's side: the `kindle/screen` device (a pull screen with its own
 * small HTTP server, docs/protocol.md), the profiles of the Kindle models,
 * the `kindle/kindles` source with their battery and the `kindle/status`
 * widget, and two page templates made for their panels.
 */
import { definePlugin } from '@kiosko/sdk';
import { screen } from './device.ts';
import { L, LANGUAGES } from './i18n.ts';
import { kindlesSource } from './source.ts';
import { status } from './status.ts';
import { VERSION } from './version.ts';

export { screen } from './device.ts';
export { kindlesSource, SOURCE } from './source.ts';
export { status } from './status.ts';

const clock: [string, Record<string, unknown>] = ['core/clock', { timeFormat: 'inherit' }];

export default definePlugin({
  id: 'kindle',
  name: L('Kindle screens', 'Pantallas Kindle', 'Kindle-Bildschirme', 'Kindle 屏幕', 'Kindle 螢幕'),
  version: VERSION,
  description: L(
    'An old Kindle as a Kiosko screen: plugged in and jailbroken, it asks for its picture every minute over the local network and draws it in its 16 grays, only what changed, with a full refresh now and then to clear the ghosts. Kindle 2 to Paperwhite 6, Oasis, Scribe and Colorsoft, found out from the serial number. This is Kiosko’s side: the Kindle needs a small client of its own, described in docs/protocol.md.',
    'Un Kindle viejo como pantalla de Kiosko: enchufado y con jailbreak, pide su imagen cada minuto por la red local y la pinta en sus 16 grises, solo lo que cambia, con un refresco completo de vez en cuando para limpiar el fantasma. Del Kindle 2 al Paperwhite 6, Oasis, Scribe y Colorsoft, reconocido por el número de serie. Este es el lado de Kiosko: el Kindle necesita un cliente pequeño propio, descrito en docs/protocol.md.',
    'Ein alter Kindle als Kiosko-Bildschirm: eingesteckt und mit Jailbreak holt er jede Minute sein Bild über das lokale Netz und zeichnet es in seinen 16 Graustufen, nur das Geänderte, ab und zu vollständig aufgefrischt gegen Geisterbilder. Vom Kindle 2 bis zum Paperwhite 6, Oasis, Scribe und Colorsoft, erkannt an der Seriennummer. Das ist Kioskos Seite: Der Kindle braucht einen kleinen eigenen Client, beschrieben in docs/protocol.md.',
    '把旧 Kindle 变成 Kiosko 屏幕：插上电并越狱后，它每分钟通过局域网请求一次画面，以 16 级灰度绘制，只更新变化的部分，并不时完整刷新以清除残影。支持 Kindle 2 到 Paperwhite 6、Oasis、Scribe 和 Colorsoft，按序列号自动识别。这是 Kiosko 一侧：Kindle 还需要一个小客户端，见 docs/protocol.md。',
    '把舊 Kindle 變成 Kiosko 螢幕：插上電並越獄後，它每分鐘透過區域網路請求一次畫面，以 16 階灰度繪製，只更新變化的部分，並不時完整刷新以清除殘影。支援 Kindle 2 到 Paperwhite 6、Oasis、Scribe 和 Colorsoft，依序號自動識別。這是 Kiosko 一側：Kindle 還需要一個小用戶端，見 docs/protocol.md。',
  ),
  author: 'Loksly',
  license: 'MIT',
  homepage: 'https://github.com/kiosko-lcd/kiosko-plugin-kindle#readme',
  repository: 'https://github.com/kiosko-lcd/kiosko-plugin-kindle',
  icon: 'book-open',
  sdk: '^0.2.0',
  platforms: ['linux', 'darwin', 'win32'],
  languages: LANGUAGES,
  // Screens from plugins, pull screens and the ink theme came with Kiosko 0.2.17.
  requires: ['devices'],
  optional: ['core/clock', 'weather/forecast', 'calendar/next', 'calendar/agenda', 'flights/closest'],
  // It brings one kind of screen, which listens on the local network for the Kindles.
  permissions: { screens: ['screen'], network: ['lan'] },
  resources: {
    memoryMb: 15,
    cpu: 'low',
    note: L(
      'A Kindle screen keeps its last three pictures (a Paperwhite’s are about 1.5 MB each, raw) and encodes one PNG a minute.',
      'Una pantalla Kindle guarda sus tres últimas imágenes (las de un Paperwhite, unos 1,5 MB cada una sin comprimir) y codifica un PNG por minuto.',
      'Ein Kindle-Bildschirm behält seine letzten drei Bilder (die eines Paperwhite etwa 1,5 MB roh) und kodiert ein PNG pro Minute.',
      '每个 Kindle 屏幕保留最近三张画面（Paperwhite 的每张未压缩约 1.5 MB），每分钟编码一张 PNG。',
      '每個 Kindle 螢幕保留最近三張畫面（Paperwhite 的每張未壓縮約 1.5 MB），每分鐘編碼一張 PNG。',
    ),
  },
  devices: [screen],
  sources: [kindlesSource],
  widgets: [status],
  templates: [
    {
      id: 'kindle-6',
      name: L('Kindle 6″ (600×800)', 'Kindle 6″ (600×800)', 'Kindle 6″ (600×800)', 'Kindle 6 英寸（600×800）', 'Kindle 6 吋（600×800）'),
      icon: 'book-open',
      tall: [
        { x: 0, y: 0, w: 1, h: 0.24, widgets: [clock], chrome: 'bare' },
        { x: 0, y: 0.24, w: 1, h: 0.3, widgets: ['weather/forecast'] },
        { x: 0, y: 0.54, w: 1, h: 0.18, widgets: ['calendar/next'] },
        { x: 0, y: 0.72, w: 1, h: 0.2, widgets: ['flights/closest'] },
        { x: 0, y: 0.92, w: 1, h: 0.08, widgets: [['status', { showName: false }]], chrome: 'bare' },
      ],
      wide: [
        { x: 0, y: 0, w: 0.5, h: 0.52, widgets: [clock], chrome: 'bare' },
        { x: 0, y: 0.52, w: 0.5, h: 0.48, widgets: ['calendar/next'] },
        { x: 0.5, y: 0, w: 0.5, h: 0.6, widgets: ['weather/forecast'] },
        { x: 0.5, y: 0.6, w: 0.5, h: 0.4, widgets: ['flights/closest'] },
      ],
    },
    {
      id: 'kindle-hd',
      name: L('Kindle Paperwhite (1072×1448)', 'Kindle Paperwhite (1072×1448)', 'Kindle Paperwhite (1072×1448)', 'Kindle Paperwhite（1072×1448）', 'Kindle Paperwhite（1072×1448）'),
      icon: 'book-open',
      tall: [
        { x: 0, y: 0, w: 1, h: 0.2, widgets: [clock], chrome: 'bare' },
        { x: 0, y: 0.2, w: 1, h: 0.28, widgets: ['weather/forecast'] },
        { x: 0, y: 0.48, w: 0.5, h: 0.2, widgets: ['calendar/next'] },
        { x: 0.5, y: 0.48, w: 0.5, h: 0.2, widgets: ['flights/closest'] },
        { x: 0, y: 0.68, w: 1, h: 0.26, widgets: ['calendar/agenda'] },
        { x: 0, y: 0.94, w: 1, h: 0.06, widgets: [['status', { showName: false }]], chrome: 'bare' },
      ],
      wide: [
        { x: 0, y: 0, w: 0.45, h: 0.45, widgets: [clock], chrome: 'bare' },
        { x: 0, y: 0.45, w: 0.45, h: 0.55, widgets: ['calendar/agenda'] },
        { x: 0.45, y: 0, w: 0.55, h: 0.55, widgets: ['weather/forecast'] },
        { x: 0.45, y: 0.55, w: 0.55, h: 0.225, widgets: ['calendar/next'] },
        { x: 0.45, y: 0.775, w: 0.55, h: 0.225, widgets: ['flights/closest'] },
      ],
    },
  ],
});
