/* Export both language editions with their scripts, fonts, and artwork embedded. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname);
const editions = [
  {source: 'index.html', output: 'last-trade-en.html', language: 'en'},
  {source: 'zh.html', output: 'last-trade-zh.html', language: 'zh-CN'}
];
const mimeTypes = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4',
  '.webm': 'video/webm', '.json': 'application/json'
};
const isEmbedded = value => /^(?:data:|#)/i.test(value);
const decodeAttribute = value => value.replace(/&(?:amp|quot|apos|#39);/g, entity => ({'&amp;': '&', '&quot;': '"', '&apos;': "'", '&#39;': "'"}[entity]));
const escapeAttribute = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

function localFile(url, fromFile) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) throw new Error('Offline asset must be local: ' + url);
  const pathname = decodeURIComponent(url.split(/[?#]/, 1)[0]);
  const resolved = path.resolve(url.startsWith('/') ? root : path.dirname(fromFile), pathname.replace(/^\/+/, ''));
  const relative = path.relative(root, resolved);
  if (relative.startsWith('..' + path.sep) || relative === '..' || path.isAbsolute(relative)) throw new Error('Asset is outside dist: ' + url);
  if (!fs.statSync(resolved).isFile()) throw new Error('Asset is not a file: ' + resolved);
  return resolved;
}

function dataURL(file) {
  const mime = mimeTypes[path.extname(file).toLowerCase()];
  if (!mime) throw new Error('Unsupported offline asset type: ' + file);
  return 'data:' + mime + ';base64,' + fs.readFileSync(file).toString('base64');
}

function embedURL(url, fromFile) {
  const value = decodeAttribute(url.trim());
  if (!value || isEmbedded(value)) return value;
  const fragment = value.includes('#') ? value.slice(value.indexOf('#')) : '';
  return dataURL(localFile(value, fromFile)) + fragment;
}

function inlineCSS(css, fromFile, ancestors = []) {
  // Keep fragment-only URLs used by inline SVG masks and clip paths unchanged.
  return css.replace(/@import\s+(?:url\(\s*(['"]?)([^'"\s)]+)\1\s*\)|(['"])([^'"]+)\3)\s*([^;]*);/gi, (_, quote, url, otherQuote, otherURL, media) => {
    const imported = localFile(url || otherURL, fromFile);
    if (ancestors.includes(imported)) throw new Error('Circular CSS import: ' + imported);
    const content = inlineCSS(fs.readFileSync(imported, 'utf8'), imported, [...ancestors, imported]);
    return media.trim() ? '@media ' + media.trim() + '{\n' + content + '\n}' : content;
  }).replace(/url\(\s*(?:(['"])(.*?)\1|([^\s)]+))\s*\)/gi, (all, quote, quoted, unquoted) => {
    const value = quoted === undefined ? unquoted : quoted;
    return isEmbedded(value.trim()) ? all : 'url("' + embedURL(value, fromFile) + '")';
  });
}

function attributes(tag) {
  const result = Object.create(null);
  for (const match of tag.matchAll(/\b([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) result[match[1].toLowerCase()] = decodeAttribute(match[2] ?? match[3]);
  return result;
}

function assetMap() {
  const assets = Object.create(null);
  function visit(directory) {
    if (!fs.existsSync(directory)) return;
    for (const entry of fs.readdirSync(directory, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile() && mimeTypes[path.extname(file).toLowerCase()]) assets[path.relative(root, file).split(path.sep).join('/')] = dataURL(file);
    }
  }
  visit(path.join(root, 'assets'));
  return assets;
}

function inlineScript(code) {
  // Prevent embedded source strings/comments from ending the surrounding HTML script.
  return '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script>';
}

function buildDocument(edition, assets) {
  const source = path.join(root, edition.source);
  let html = fs.readFileSync(source, 'utf8');
  const scripts = [];
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, tag => {
    const opening = tag.slice(0, tag.indexOf('>') + 1), attrs = attributes(opening);
    if (!attrs.src) return tag;
    if (/\basync\b/i.test(opening) || attrs.type === 'module') throw new Error('Offline export requires classic ordered scripts: ' + attrs.src);
    scripts.push(fs.readFileSync(localFile(attrs.src, source), 'utf8'));
    return '';
  });
  html = html.replace(/<link\b[^>]*>/gi, tag => {
    const attrs = attributes(tag), rel = (attrs.rel || '').toLowerCase().split(/\s+/);
    if (rel.includes('stylesheet')) {
      const file = localFile(attrs.href, source);
      return '<style' + (attrs.media ? ' media="' + escapeAttribute(attrs.media) + '"' : '') + '>' + inlineCSS(fs.readFileSync(file, 'utf8'), file, [file]).replace(/<\/style/gi, '<\\/style') + '</style>';
    }
    if (rel.some(value => ['preload', 'prefetch', 'modulepreload', 'preconnect', 'dns-prefetch'].includes(value))) return '';
    if (rel.includes('alternate') && attrs.hreflang) {
      const other = editions.find(item => item.language === attrs.hreflang);
      if (other) return tag.replace(/\bhref\s*=\s*(['"])[\s\S]*?\1/i, 'href="' + other.output + '"');
    }
    if (rel.includes('icon')) return tag.replace(/\bhref\s*=\s*(['"])(.*?)\1/i, (_, quote, value) => 'href="' + embedURL(value, source) + '"');
    return tag;
  });
  // Static HTML images and SVG image/use resources do not depend on how the artwork is wrapped.
  html = html.replace(/<(?:img|image|use|audio|video|source|input)\b[^>]*>/gi, tag => tag.replace(/\b(src|href|xlink:href|poster)\s*=\s*(['"])(.*?)\2/gi, (_, name, quote, value) => name + '="' + escapeAttribute(embedURL(value, source)) + '"'));
  html = html.replace(/<a\b[^>]*>/gi, tag => tag.replace(/\bhref\s*=\s*(['"])(.*?)\1/i, (all, quote, value) => {
    const match = value.match(/^(?:\.\/)?(index|zh)\.html([?#].*)?$/);
    if (!match) return all;
    const other = editions.find(item => item.source === match[1] + '.html');
    return 'href="' + other.output + (match[2] || '') + '"';
  }));
  html = html.replace(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, (tag, css) => tag.replace(css, () => inlineCSS(css, source)));
  html = html.replace(/\bstyle\s*=\s*(['"])(.*?)\1/gi, (_, quote, css) => 'style="' + escapeAttribute(inlineCSS(decodeAttribute(css), source)) + '"');
  const licenses = ['OFL.txt', 'NOTICE.txt'].map(name => path.join(root, 'fonts', name)).filter(file => fs.existsSync(file)).map(file => fs.readFileSync(file, 'utf8')).join('\n\n');
  if (licenses) html = html.replace('</head>', () => '<!-- Embedded font licenses\n' + licenses.replace(/-->/g, '-- >') + '\n-->\n</head>');
  // Dynamic artwork such as 'assets/user-drawn/' + id + '.png' resolves here before any app code runs.
  const bootstrap = 'window.TradeAssets = Object.freeze(' + JSON.stringify(assets).replace(/</g, '\\u003c') + ');';
  html = html.replace('</body>', () => inlineScript(bootstrap) + '\n' + scripts.map(inlineScript).join('\n') + '\n</body>');
  if (/<(?:script|link)\b[^>]*(?:src|rel=["']stylesheet)[^>]*>/i.test(html)) throw new Error('An external script or stylesheet remains in ' + edition.output);
  return html;
}

function exportOffline(outputDirectory = path.join(__dirname, 'exports')) {
  const destination = path.resolve(outputDirectory), assets = assetMap();
  // Build both successfully before writing either edition.
  const documents = editions.map(edition => ({...edition, html: buildDocument(edition, assets)}));
  fs.mkdirSync(destination, {recursive: true});
  return documents.map(({output, html, language}) => {
    const file = path.join(destination, output);
    fs.writeFileSync(file, html);
    return {file, language, bytes: Buffer.byteLength(html), embeddedAssets: Object.keys(assets).length};
  });
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--help')) console.log('Usage: node export-offline.cjs [--out-dir] [output-directory]\nDefault: ./exports/last-trade-en.html and ./exports/last-trade-zh.html');
  else {
    const directory = args[0] === '--out-dir' ? args[1] : args[0];
    if (args.length > (args[0] === '--out-dir' ? 2 : 1) || args[0] === '--out-dir' && !directory || args[0]?.startsWith('--') && args[0] !== '--out-dir') throw new Error('Use --help for export options.');
    exportOffline(directory).forEach(result => console.log(JSON.stringify(result)));
  }
}

module.exports = {exportOffline, buildDocument, assetMap};
