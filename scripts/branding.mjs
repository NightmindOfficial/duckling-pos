import { androidBranding } from './branding/android.mjs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { format, resolveConfig } from 'prettier';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const sharp = createRequire(new URL('../apps/server/package.json', import.meta.url))('sharp');
const source = path.join(root, 'assets/branding');
const web = path.join(root, 'apps/web/public/branding');
const native = path.join(root, 'apps/operations/assets/branding');
const res = path.join(root, 'apps/operations/android/app/src/main/res');
for (const directory of [web, native]) await mkdir(directory, { recursive: true });
for (const file of ['logo.svg', 'logo-512.png', 'wordmark.svg']) {
  for (const directory of [web, native])
    await copyFile(path.join(source, file), path.join(directory, file));
}
// MP4 derivatives are committed; regeneration needs FFmpeg only when animations change.
const bootPath = path.join(web, 'startup.js');
const template = await readFile(path.join(root, 'scripts/branding/startup.js'), 'utf8');
const poster =
  'data:image/svg+xml;base64,' + (await readFile(path.join(source, 'logo.svg'))).toString('base64');
const wordmark = await readFile(path.join(source, 'wordmark.svg'), 'utf8');
const wordmarkData = 'data:image/svg+xml;base64,' + Buffer.from(wordmark).toString('base64');
await writeFile(
  bootPath,
  await format(
    template.replace('__DUCKLING_POSTER__', poster).replace('__DUCKLING_WORDMARK__', wordmarkData),
    {
      ...(await resolveConfig(bootPath)),
      parser: 'babel',
    },
  ),
);
await copyFile(path.join(source, 'logo.svg'), path.join(root, 'apps/web/public/icon.svg'));
const logo = path.join(source, 'logo-512.png');
const { data } = await sharp(logo).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const background = { r: data[0], g: data[1], b: data[2], alpha: 1 };
const hex =
  '#' +
  [background.r, background.g, background.b].map((n) => n.toString(16).padStart(2, '0')).join('');
await androidBranding({
  svg: await readFile(path.join(source, 'logo.svg'), 'utf8'),
  res,
  native,
  background,
  wordmark,
});
await copyFile(path.join(source, 'fonts/Outfit_LICENSE.txt'), path.join(web, 'Outfit_LICENSE.txt'));
await copyFile(
  path.join(source, 'fonts/Outfit_LICENSE.txt'),
  path.join(root, 'apps/operations/assets/fonts/Outfit_LICENSE.txt'),
);
const icons = path.join(root, 'apps/operations/web/icons');
await mkdir(icons, { recursive: true });
for (const size of [192, 512])
  await sharp(logo)
    .resize(size)
    .png()
    .toFile(path.join(icons, `Icon-${size}.png`));
const maskable = await sharp(logo).resize(416).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background } })
  .composite([{ input: maskable, gravity: 'center' }])
  .png()
  .toFile(path.join(icons, 'Icon-maskable-512.png'));
if (process.argv.includes('--animations')) {
  for (const [name, size, fps] of [
    ['intro', 384, 30],
    ['loading', 256, 24],
  ]) {
    const result = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-v',
        'error',
        '-i',
        path.join(source, `${name}.mp4`),
        '-vf',
        `scale=${size}:${size},fps=${fps}`,
        '-c:v',
        'libx264',
        '-preset',
        'slow',
        '-crf',
        '24',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-an',
        path.join(web, `${name}.mp4`),
      ],
      { stdio: 'inherit', windowsHide: true },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`Could not prepare web ${name}.mp4`);
  }
  for (const [name, size, loop, fps] of [
    ['intro', 720, 1, 30],
    ['loading', 512, 0, 24],
  ]) {
    const result = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-v',
        'error',
        '-i',
        path.join(source, `${name}.mp4`),
        '-vf',
        `scale=${size}:${size},fps=${fps}`,
        '-c:v',
        'libwebp_anim',
        '-quality',
        '85',
        '-loop',
        String(loop),
        '-an',
        path.join(native, `${name}.webp`),
      ],
      { stdio: 'inherit', windowsHide: true },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`Could not convert ${name}.mp4`);
    await mkdir(path.join(res, 'raw'), { recursive: true });
    const clip = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-v',
        'error',
        '-i',
        path.join(source, `${name}.mp4`),
        '-vf',
        `scale=${size}:${size},fps=${fps}`,
        '-c:v',
        'libx264',
        '-preset',
        'slow',
        '-crf',
        '22',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-an',
        path.join(res, `raw/duckling_${name}.mp4`),
      ],
      { stdio: 'inherit', windowsHide: true },
    );
    if (clip.error) throw clip.error;
    if (clip.status !== 0) throw new Error(`Could not prepare native ${name}.mp4`);
  }
}
const intro = await sharp(path.join(native, 'intro.webp'), { animated: true }).metadata();
if (!intro.pages || !intro.delay?.length) throw new Error('Intro animation has no frames.');
await writeFile(
  path.join(root, 'apps/operations/lib/core/branding.g.dart'),
  `// Generated by scripts/branding.mjs from intro.webp.\nconst nativeIntroFrameCount = ${intro.pages};\nconst nativeIntroLastFrameMilliseconds = ${intro.delay.at(-1)};\n`,
);
console.info(`Brand assets and launcher icons updated (${hex}).`);
