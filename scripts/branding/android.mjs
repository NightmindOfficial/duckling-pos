import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(new URL('../../apps/server/package.json', import.meta.url));
const { DOMParser, XMLSerializer } = require('@xmldom/xmldom');
const sharp = require('sharp');
const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;');

/** Derive native vectors from the original artwork, retaining its clip paths. */
export async function androidBranding({ svg, res, native, background, wordmark }) {
  const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = document.documentElement;
  const [x, y, width, height] = root.getAttribute('viewBox').split(/\s+/).map(Number);
  if (width !== height) throw new Error('Application artwork must be square.');
  const backdrop = Array.from(root.childNodes).find((node) => node.nodeName === 'rect');
  if (backdrop) root.removeChild(backdrop);
  const mark = new XMLSerializer().serializeToString(root);
  await writeFile(path.join(native, 'logo-mark.svg'), mark);
  const clips = new Map(
    Array.from(root.getElementsByTagName('clipPath')).map((node) => [
      node.getAttribute('id'),
      Array.from(node.getElementsByTagName('path'))
        .map((p) => `<clip-path android:pathData="${escape(p.getAttribute('d'))}"/>`)
        .join(''),
    ]),
  );
  function render(node, monochrome) {
    if (node.nodeType !== 1 || ['defs', 'clipPath'].includes(node.nodeName)) return '';
    if (node.nodeName === 'path')
      return `<path android:fillColor="${monochrome ? '#FFFFFFFF' : escape(node.getAttribute('fill') || '#193F28')}" android:pathData="${escape(node.getAttribute('d'))}"/>`;
    if (node.nodeName !== 'g')
      throw new Error(`Unsupported Android artwork element: ${node.nodeName}`);
    let tx = 0,
      ty = 0;
    for (const [, kind, raw] of (node.getAttribute('transform') || '').matchAll(
      /(\w+)\(([^)]+)\)/g,
    )) {
      const values = raw
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      if (kind === 'translate') {
        tx += values[0];
        ty += values[1] || 0;
      } else if (kind === 'rotate' && Math.abs(values[0]) < 0.00001) {
        /* Identity groups in the source artwork. */
      } else if (kind === 'scale' && values.every((v) => v === 1)) {
        /* Identity. */
      } else throw new Error(`Unsupported Android artwork transform: ${kind}(${raw})`);
    }
    const clip = /url\(#([^)]*)\)/.exec(node.getAttribute('clip-path'));
    return `<group android:translateX="${tx}" android:translateY="${ty}">${clip ? clips.get(clip[1]) || '' : ''}${Array.from(
      node.childNodes,
    )
      .map((child) => render(child, monochrome))
      .join('')}</group>`;
  }
  const vector = (monochrome = false, inset = 22, extent = 64) =>
    `<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108"><group android:name="motion"><group android:translateX="${inset}" android:translateY="${inset}"><group android:scaleX="${extent / width}" android:scaleY="${extent / height}"><group android:translateX="${-x}" android:translateY="${-y}">${Array.from(
      root.childNodes,
    )
      .map((child) => render(child, monochrome))
      .join('')}</group></group></group></group></vector>\n`;
  for (const directory of ['drawable', 'values', 'values-v31', 'values-night-v31'])
    await mkdir(path.join(res, directory), { recursive: true });
  await writeFile(path.join(res, 'drawable/ic_launcher_foreground.xml'), vector());
  await writeFile(path.join(res, 'drawable/duckling_monochrome.xml'), vector(true));
  await writeFile(path.join(res, 'drawable/duckling_mark.xml'), vector(false, 0, 108));
  const wordmarkRoot = new DOMParser().parseFromString(wordmark, 'image/svg+xml').documentElement;
  const [, , wordmarkWidth, wordmarkHeight] = wordmarkRoot
    .getAttribute('viewBox')
    .split(/\s+/)
    .map(Number);
  await writeFile(
    path.join(res, 'drawable/duckling_wordmark.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="320dp" android:height="${(320 * wordmarkHeight) / wordmarkWidth}dp" android:viewportWidth="${wordmarkWidth}" android:viewportHeight="${wordmarkHeight}">${Array.from(
      wordmarkRoot.getElementsByTagName('path'),
    )
      .map(
        (node) =>
          `<path android:fillColor="${escape(node.getAttribute('fill'))}" android:pathData="${escape(node.getAttribute('d'))}"/>`,
      )
      .join('')}</vector>\n`,
  );
  await writeFile(
    path.join(res, 'drawable/duckling_launch_placeholder.xml'),
    '<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="1dp" android:height="1dp" android:viewportWidth="1" android:viewportHeight="1"><path android:fillColor="#00000000" android:pathData="M0,0h1v1h-1z"/></vector>\n',
  );
  await unlink(path.join(res, 'drawable/duckling_splash_animated.xml')).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  const hex =
    '#' +
    [background.r, background.g, background.b].map((n) => n.toString(16).padStart(2, '0')).join('');
  await writeFile(
    path.join(res, 'values/colors.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="launcher_background">${hex}</color></resources>\n`,
  );
  const styles = `<?xml version="1.0" encoding="utf-8"?>\n<resources><style name="LaunchTheme" parent="@android:style/Theme.Light.NoTitleBar"><item name="android:windowBackground">@color/launcher_background</item><item name="android:windowSplashScreenBackground">@color/launcher_background</item><item name="android:windowSplashScreenAnimatedIcon">@drawable/duckling_launch_placeholder</item><item name="android:windowSplashScreenIconBackgroundColor">@android:color/transparent</item></style><style name="NormalTheme" parent="@android:style/Theme.Light.NoTitleBar"><item name="android:windowBackground">@color/launcher_background</item></style></resources>\n`;
  for (const directory of ['values-v31', 'values-night-v31'])
    await writeFile(path.join(res, directory, 'styles.xml'), styles);
  for (const directory of ['drawable', 'drawable-v21'])
    await writeFile(
      path.join(res, directory, 'launch_background.xml'),
      '<layer-list xmlns:android="http://schemas.android.com/apk/res/android"><item android:drawable="@color/launcher_background"/></layer-list>\n',
    );
  for (const [density, size] of Object.entries({
    mdpi: 48,
    hdpi: 72,
    xhdpi: 96,
    xxhdpi: 144,
    xxxhdpi: 192,
  })) {
    const input = await sharp(Buffer.from(mark))
      .resize(Math.round(size * 0.88))
      .png()
      .toBuffer();
    await sharp({ create: { width: size, height: size, channels: 4, background } })
      .composite([{ input, gravity: 'center' }])
      .png()
      .toFile(path.join(res, `mipmap-${density}/ic_launcher.png`));
  }
  for (const file of ['duckling_foreground.png', 'duckling_monochrome.png', 'duckling_splash.png'])
    await unlink(path.join(res, 'drawable-xxxhdpi', file)).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
}
