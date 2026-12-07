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
for (const file of ['logo.svg', 'logo-512.png']) {
  for (const directory of [web, native])
    await copyFile(path.join(source, file), path.join(directory, file));
}
// MP4 derivatives are committed; regeneration needs FFmpeg only when animations change.
const bootPath = path.join(web, 'startup.js');
const template = await readFile(path.join(root, 'scripts/branding/startup.js'), 'utf8');
const poster =
  'data:image/svg+xml;base64,' + (await readFile(path.join(source, 'logo.svg'))).toString('base64');
await writeFile(
  bootPath,
  await format(template.replace('__DUCKLING_POSTER__', poster), {
    ...(await resolveConfig(bootPath)),
    parser: 'babel',
  }),
);
await copyFile(path.join(source, 'logo.svg'), path.join(root, 'apps/web/public/icon.svg'));
const logo = path.join(source, 'logo-512.png');
const { data } = await sharp(logo).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const background = { r: data[0], g: data[1], b: data[2], alpha: 1 };
const hex =
  '#' +
  [background.r, background.g, background.b].map((n) => n.toString(16).padStart(2, '0')).join('');
for (const [density, size] of Object.entries({
  mdpi: 48,
  hdpi: 72,
  xhdpi: 96,
  xxhdpi: 144,
  xxxhdpi: 192,
})) {
  await sharp(logo)
    .resize(size)
    .png()
    .toFile(path.join(res, `mipmap-${density}/ic_launcher.png`));
}
const drawable = path.join(res, 'drawable-xxxhdpi');
await mkdir(drawable, { recursive: true });
const inset = await sharp(logo).resize(324).png().toBuffer();
const foreground = await sharp({
  create: { width: 432, height: 432, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
})
  .composite([{ input: inset, gravity: 'center' }])
  .png()
  .toBuffer();
await writeFile(path.join(drawable, 'duckling_foreground.png'), foreground);
const pixels = await sharp(foreground).raw().toBuffer();
for (let i = 0; i < pixels.length; i += 4) {
  const difference = Math.max(
    Math.abs(pixels[i] - background.r),
    Math.abs(pixels[i + 1] - background.g),
    Math.abs(pixels[i + 2] - background.b),
  );
  pixels[i + 3] = Math.min(pixels[i + 3], Math.min(255, difference * 8));
  pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
}
await sharp(pixels, { raw: { width: 432, height: 432, channels: 4 } })
  .png()
  .toFile(path.join(drawable, 'duckling_monochrome.png'));
await sharp(logo).resize(384).png().toFile(path.join(drawable, 'duckling_splash.png'));
await writeFile(
  path.join(res, 'values/colors.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="launcher_background">${hex}</color></resources>\n`,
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
  for (const [name, size, loop] of [
    ['intro', 384, 1],
    ['loading', 256, 0],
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
        `scale=${size}:${size}`,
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
  }
}
console.info(`Brand assets and launcher icons updated (${hex}).`);
