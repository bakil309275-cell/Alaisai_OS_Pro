import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const [mode, dir] = process.argv.slice(2);
if (!dir || !['prepare', 'verify'].includes(mode)) {
  throw new Error('Usage: node tools/pages-ota.mjs <prepare|verify> <site-dir>');
}

const site = path.resolve(dir);
const base = ['index.html', '404.html', 'privacy.html', 'terms.html', 'delete-account.html', 'manifest.json', 'sw.js', 'favicon.ico', 'robots.txt', 'llms.txt', 'release-manifest.json', 'sitemap.xml', '.nojekyll', 'assets', 'src', 'claude', 'catalog', 'control', 'promo', '.well-known'];
const ota = /^(index\.html|manifest\.json|privacy\.html|terms\.html|assets\/|src\/|catalog\/|addons\/|promo\/|store\/)/;
const bundlePath = /^addons\/[\w.-]{1,90}\.alaisai-addon\.json$/;
const readJSON = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

function fileIn(root, rel) {
  if (rel.includes('\\') || rel.split('/').some((part) => !part || part === '.' || part === '..')) {
    throw new Error('Invalid OTA path: ' + rel);
  }
  const file = path.join(root, rel);
  const actual = fs.realpathSync(file);
  if (!actual.startsWith(root + path.sep) || !fs.lstatSync(file).isFile()) {
    throw new Error('Not a regular OTA file inside the site: ' + rel);
  }
  return file;
}

if (mode === 'prepare') {
  const root = fs.realpathSync('.');
  fs.mkdirSync(site);
  for (const rel of base) fs.cpSync(rel, path.join(site, rel), { recursive: true });
  const { files } = readJSON(path.join(site, 'release-manifest.json'));
  for (const rel of Object.keys(files)) {
    if (!/^(addons|store)\//.test(rel)) continue;
    const from = fileIn(root, rel), to = path.join(site, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }
} else {
  const root = fs.realpathSync(site);
  const { files } = readJSON(path.join(root, 'release-manifest.json'));
  const paths = Object.keys(files).filter((rel) => ota.test(rel));
  for (const rel of paths) fileIn(root, rel);

  function readCatalogFile(rel) {
    const bytes = fs.readFileSync(fileIn(root, rel));
    const blob = execFileSync('/usr/bin/git', ['hash-object', '--stdin', '--no-filters'], { input: bytes, encoding: 'utf8' }).trim();
    if (files[rel] !== blob) throw new Error('OTA manifest does not match ' + rel);
    return bytes;
  }
  const index = JSON.parse(readCatalogFile('catalog/index.json'));
  if (index.format !== 'alaisai-catalog' || index.version !== 1 || !Array.isArray(index.addons)) {
    throw new Error('Invalid catalog index');
  }
  for (const entry of index.addons) {
    if (!bundlePath.test(entry.file)) throw new Error('Invalid catalog bundle path: ' + entry.file);
    const bytes = readCatalogFile('catalog/' + entry.file);
    if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) {
      throw new Error('Catalog SHA-256 mismatch: ' + entry.file);
    }
  }
  console.log(`Pages OTA verified: ${paths.length} files and ${index.addons.length} catalog packages`);
}
