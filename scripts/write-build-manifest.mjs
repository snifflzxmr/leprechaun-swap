import { writeManifest } from './lib/build-manifest.mjs'

const manifest = writeManifest(process.cwd())
process.stdout.write(`Wrote public/build-manifest.json (${manifest.assets.length} assets, commit ${manifest.commit ?? 'unknown'})\n`)
