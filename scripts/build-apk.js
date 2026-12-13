'use strict';

/**
 * Build the PlayForge Android APK without Gradle.
 *
 * Requires the portable toolchain that ships with this repo:
 *   .tools/jdk                       (JDK 17+)
 *   .tools/android-sdk               (cmdline-tools + platform 34 + build-tools 34)
 *
 * Steps: bundle the web client, generate launcher icons, compile resources with
 * aapt2, compile Java with javac, dex with d8, package, zipalign and sign with
 * apksigner. The result is dist/PlayForge.apk.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const ANDROID_DIR = path.join(ROOT, 'android');
const MAIN_DIR = path.join(ANDROID_DIR, 'app', 'src', 'main');
const BUILD_DIR = path.join(ANDROID_DIR, 'build');
const WEB_DIR = path.join(ROOT, 'web');
const DIST_DIR = path.join(ROOT, 'dist');

const SDK_DIR = process.env.ANDROID_SDK_ROOT || process.env.ANDROID_HOME || path.join(ROOT, '.tools', 'android-sdk');
const JDK_DIR = process.env.JAVA_HOME || path.join(ROOT, '.tools', 'jdk');
const BUILD_TOOLS = process.env.PLAYFORGE_BUILD_TOOLS || path.join(SDK_DIR, 'build-tools', '34.0.0');
const PLATFORM = process.env.PLAYFORGE_PLATFORM || path.join(SDK_DIR, 'platforms', 'android-34');
const ANDROID_JAR = path.join(PLATFORM, 'android.jar');

const TOOLS = {
  java: path.join(JDK_DIR, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'),
  javac: path.join(JDK_DIR, 'bin', process.platform === 'win32' ? 'javac.exe' : 'javac'),
  keytool: path.join(JDK_DIR, 'bin', process.platform === 'win32' ? 'keytool.exe' : 'keytool'),
  aapt2: path.join(BUILD_TOOLS, process.platform === 'win32' ? 'aapt2.exe' : 'aapt2'),
  zipalign: path.join(BUILD_TOOLS, process.platform === 'win32' ? 'zipalign.exe' : 'zipalign'),
  d8: path.join(BUILD_TOOLS, 'lib', 'd8.jar'),
  apksigner: path.join(BUILD_TOOLS, 'lib', 'apksigner.jar')
};

const KEYSTORE = path.join(ANDROID_DIR, 'playforge.keystore');
const KEY_ALIAS = 'playforge';
const KEY_PASS = 'playforge';
const VERSION_NAME = require(path.join(ROOT, 'package.json')).version;
const VERSION_CODE = 1;

function log(message) {
  console.log('[apk] ' + message);
}

function fail(message) {
  console.error('[apk] ' + message);
  process.exit(1);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd || ROOT,
    stdio: options.capture ? 'pipe' : 'inherit',
    encoding: 'utf8',
    env: { ...process.env, JAVA_HOME: JDK_DIR }
  });
  if (result.error) {
    fail('Could not run ' + path.basename(command) + ': ' + result.error.message);
  }
  if (result.status !== 0) {
    if (options.capture) {
      if (result.stdout) console.error(result.stdout);
      if (result.stderr) console.error(result.stderr);
    }
    fail(path.basename(command) + ' exited with code ' + result.status);
  }
  return result;
}

function requireFile(file, hint) {
  if (!fs.existsSync(file)) fail('Missing ' + file + (hint ? '\n        ' + hint : ''));
}

function rmrf(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

function listFiles(dir, filter) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, filter));
    else if (!filter || filter(full)) out.push(full);
  }
  return out;
}

async function generateIcons() {
  const sharp = require('sharp');
  const source = path.join(WEB_DIR, 'assets', 'icons', 'icon-512.png');
  requireFile(source, 'Run "npm run assets" to regenerate the PlayForge icons.');
  const sizes = {
    mdpi: 48,
    hdpi: 72,
    xhdpi: 96,
    xxhdpi: 144,
    xxxhdpi: 192
  };
  for (const [density, size] of Object.entries(sizes)) {
    const dir = path.join(MAIN_DIR, 'res', 'mipmap-' + density);
    fs.mkdirSync(dir, { recursive: true });
    await sharp(source).resize(size, size, { fit: 'cover' }).png({ compressionLevel: 9 }).toFile(path.join(dir, 'ic_launcher.png'));
    await sharp(source).resize(size, size, { fit: 'cover' }).png({ compressionLevel: 9 }).toFile(path.join(dir, 'ic_launcher_round.png'));
  }
  log('launcher icons generated (5 densities)');
}

function ensureKeystore() {
  if (fs.existsSync(KEYSTORE)) return;
  log('creating release keystore (password: ' + KEY_PASS + ')');
  run(TOOLS.keytool, [
    '-genkeypair',
    '-keystore', KEYSTORE,
    '-alias', KEY_ALIAS,
    '-keyalg', 'RSA',
    '-keysize', '2048',
    '-validity', '36500',
    '-storepass', KEY_PASS,
    '-keypass', KEY_PASS,
    '-dname', 'CN=PlayForge, OU=PlayForge, O=PlayForge, L=Internet, ST=Internet, C=US',
    '-noprompt'
  ]);
}

(async () => {
  log('bundling web client');
  requireFile(path.join(WEB_DIR, 'index.html'), 'The web client is missing.');
  rmrf(BUILD_DIR);
  fs.mkdirSync(BUILD_DIR, { recursive: true });

  const assetsDir = path.join(MAIN_DIR, 'assets');
  const wwwDir = path.join(assetsDir, 'www');
  rmrf(wwwDir);
  fs.cpSync(WEB_DIR, wwwDir, {
    recursive: true,
    filter(source) {
      const relative = path.relative(WEB_DIR, source);
      return !relative.startsWith('.') && relative !== 'sw.js';
    }
  });
  log('web client bundled into assets/www');

  await generateIcons();
  ensureKeystore();

  for (const [key, tool] of Object.entries({ java: TOOLS.java, javac: TOOLS.javac, aapt2: TOOLS.aapt2, zipalign: TOOLS.zipalign })) {
    requireFile(tool, 'Check that the Android SDK build-tools and JDK are installed.');
  }
  requireFile(ANDROID_JAR, 'Install "platforms;android-34" with sdkmanager.');
  requireFile(TOOLS.d8, 'Install "build-tools;34.0.0" with sdkmanager.');
  requireFile(TOOLS.apksigner, 'Install "build-tools;34.0.0" with sdkmanager.');

  const compiledRes = path.join(BUILD_DIR, 'compiled-res.zip');
  log('compiling resources');
  run(TOOLS.aapt2, ['compile', '--dir', path.join(MAIN_DIR, 'res'), '-o', compiledRes]);

  const baseApk = path.join(BUILD_DIR, 'base.apk');
  const genDir = path.join(BUILD_DIR, 'gen');
  fs.mkdirSync(genDir, { recursive: true });
  log('linking resources and manifest');
  run(TOOLS.aapt2, [
    'link',
    '-o', baseApk,
    '-I', ANDROID_JAR,
    '--manifest', path.join(MAIN_DIR, 'AndroidManifest.xml'),
    '--java', genDir,
    '-A', assetsDir,
    '--min-sdk-version', '24',
    '--target-sdk-version', '34',
    '--version-code', String(VERSION_CODE),
    '--version-name', VERSION_NAME,
    '--auto-add-overlay',
    compiledRes
  ]);

  log('compiling Java sources');
  const classesDir = path.join(BUILD_DIR, 'classes');
  fs.mkdirSync(classesDir, { recursive: true });
  const javaFiles = listFiles(path.join(MAIN_DIR, 'java'), (file) => file.endsWith('.java'));
  javaFiles.push(path.join(genDir, 'com', 'playforge', 'app', 'R.java'));
  run(TOOLS.javac, [
    '-source', '8',
    '-target', '8',
    '-Xlint:-options',
    '-parameters',
    '-encoding', 'UTF-8',
    '-bootclasspath', ANDROID_JAR,
    '-d', classesDir,
    ...javaFiles
  ]);

  log('dexing classes');
  const dexDir = path.join(BUILD_DIR, 'dex');
  fs.mkdirSync(dexDir, { recursive: true });
  const classFiles = listFiles(classesDir, (file) => file.endsWith('.class'));
  run(TOOLS.java, [
    '-cp', TOOLS.d8,
    'com.android.tools.r8.D8',
    '--lib', ANDROID_JAR,
    '--min-api', '24',
    '--release',
    '--output', dexDir,
    ...classFiles
  ]);

  const classesDex = path.join(dexDir, 'classes.dex');
  requireFile(classesDex, 'd8 did not produce classes.dex.');

  log('packaging classes.dex into the APK');
  const sevenZip = path.join(ROOT, 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe');
  if (fs.existsSync(sevenZip)) {
    run(sevenZip, ['a', '-tzip', '-mx=6', baseApk, 'classes.dex'], { cwd: dexDir });
  } else {
    // Fallback to the JDK jar tool when 7zip-bin is unavailable.
    run(path.join(JDK_DIR, 'bin', process.platform === 'win32' ? 'jar.exe' : 'jar'), ['uf', baseApk, '-C', dexDir, 'classes.dex']);
  }

  log('aligning APK');
  const alignedApk = path.join(BUILD_DIR, 'aligned.apk');
  run(TOOLS.zipalign, ['-f', '-p', '4', baseApk, alignedApk]);

  fs.mkdirSync(DIST_DIR, { recursive: true });
  const finalApk = path.join(DIST_DIR, 'PlayForge.apk');
  fs.rmSync(finalApk, { force: true });
  log('signing APK');
  run(TOOLS.java, [
    '-jar', TOOLS.apksigner,
    'sign',
    '--ks', KEYSTORE,
    '--ks-key-alias', KEY_ALIAS,
    '--ks-pass', 'pass:' + KEY_PASS,
    '--key-pass', 'pass:' + KEY_PASS,
    '--out', finalApk,
    alignedApk
  ]);
  run(TOOLS.java, ['-jar', TOOLS.apksigner, 'verify', '--print-certs', finalApk]);

  const size = fs.statSync(finalApk).size;
  log('built ' + path.relative(ROOT, finalApk) + ' (' + (size / (1024 * 1024)).toFixed(1) + ' MB)');
  log('done. Install with: adb install -r dist/PlayForge.apk');
})().catch((error) => {
  console.error('[apk] build failed:', error);
  process.exit(1);
});
