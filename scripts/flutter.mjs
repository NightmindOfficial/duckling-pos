import { spawn } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { parse } = createRequire(new URL('../apps/server/package.json', import.meta.url))('dotenv');
const local = path.join(root, '.env.local');
const configuration = existsSync(local) ? parse(readFileSync(local)) : {};
const environment = { ...process.env };
for (const key of ['FLUTTER_ROOT', 'ANDROID_HOME', 'ANDROID_SDK_ROOT', 'JAVA_HOME']) {
  if (configuration[key]) environment[key] = configuration[key];
}
// Prefer this SDK's adb/emulator over old Android tools elsewhere on PATH.
const androidSdk = environment.ANDROID_HOME || environment.ANDROID_SDK_ROOT;
if (androidSdk) {
  const pathKey = Object.keys(environment).find((key) => key.toLowerCase() === 'path') || 'PATH';
  environment[pathKey] = [
    path.join(androidSdk, 'platform-tools'),
    path.join(androidSdk, 'emulator'),
    environment[pathKey] || '',
  ].join(path.delimiter);
}
let sdk = environment.FLUTTER_ROOT;
if (!sdk) {
  const command = process.platform === 'win32' ? 'flutter.bat' : 'flutter';
  const executable = (process.env.PATH || '')
    .split(path.delimiter)
    .map((directory) => path.join(directory, command))
    .find((candidate) => existsSync(candidate));
  if (executable) sdk = path.dirname(path.dirname(realpathSync(executable)));
}
if (sdk) sdk = path.resolve(root, sdk);
const dart =
  sdk &&
  path.join(sdk, 'bin/cache/dart-sdk/bin', process.platform === 'win32' ? 'dart.exe' : 'dart');
const snapshot = sdk && path.join(sdk, 'bin/cache/flutter_tools.snapshot');
if (!dart || !snapshot || !existsSync(dart) || !existsSync(snapshot)) {
  console.error(
    'Install and initialize Flutter 3.50.1, then set FLUTTER_ROOT in .env.local to its SDK directory.',
  );
  process.exit(1);
}
// Invoke Dart directly so arguments reach Flutter unchanged, including on Windows.
const child = spawn(dart, [snapshot, ...process.argv.slice(2)], {
  cwd: path.join(root, 'apps/operations'),
  env: { ...environment, FLUTTER_ROOT: sdk },
  stdio: 'inherit',
  windowsHide: true,
});
child.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
