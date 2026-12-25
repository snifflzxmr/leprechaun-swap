#!/usr/bin/env node
// Builds a browser IIFE of the qrcode core so the offline paper-wallet HTML can
// draw QR codes with no network and no module loader.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const core = join(root, 'node_modules/qrcode/lib/core')
const files = [
  'alignment-pattern.js',
  'bit-buffer.js',
  'bit-matrix.js',
  'error-correction-code.js',
  'error-correction-level.js',
  'finder-pattern.js',
  'format-info.js',
  'galois-field.js',
  'mask-pattern.js',
  'mode.js',
  'polynomial.js',
  'reed-solomon-encoder.js',
  'regex.js',
  'version-check.js',
  'version.js',
  'utils.js',
  'numeric-data.js',
  'alphanumeric-data.js',
  'byte-data.js',
  'kanji-data.js',
  'segments.js',
  'qrcode.js'
]

function hardenQrSource(name, source) {
  if (name !== 'regex.js') return source
  // qrcode builds Unicode escapes with replace(/u/g, '\\u'). CodeQL treats that
  // as incomplete escaping because a backslash in the input would not be escaped
  // first. Escape backslashes before inserting the Unicode prefix.
  const unsafe = "kanji = kanji.replace(/u/g, '\\\\u')"
  const safe = "kanji = kanji.replace(/\\\\/g, '\\\\\\\\').replace(/u/g, '\\\\u')"
  if (!source.includes(unsafe)) throw new Error('qrcode regex.js escape line changed')
  return source.replace(unsafe, safe)
}

const modules = files
  .map(name => {
    const source = hardenQrSource(name, readFileSync(join(core, name), 'utf8'))
    return `  ${JSON.stringify('./' + name)}: function(module, exports, require) {\n${source}\n  }`
  })
  .concat([
    `  "dijkstrajs.js": function(module, exports, require) {\n${readFileSync(join(root, 'node_modules/dijkstrajs/dijkstra.js'), 'utf8')}\nmodule.exports = dijkstra;\n  }`
  ])
  .join(',\n')

const bundle = `window.LeprechaunQr = (function() {
  var modules = {
${modules}
  };
  var cache = {};
  function require(id) {
    var key = id === 'dijkstrajs' ? 'dijkstrajs.js' : id.endsWith('.js') ? id : id + '.js';
    if (cache[key]) return cache[key].exports;
    var module = { exports: {} };
    cache[key] = module;
    modules[key](module, module.exports, require);
    return module.exports;
  }
  var QRCode = require('./qrcode.js');
  return {
    create: function(text) { return QRCode.create(text, { errorCorrectionLevel: 'M' }); }
  };
})();
`

writeFileSync(join(root, 'scripts/paper-wallet-offline/offline-qr-bundle.js'), bundle)
console.log('wrote offline QR bundle', bundle.length)
