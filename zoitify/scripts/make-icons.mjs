// Renders public/icon.svg into PNG app icons (web + Android mipmaps).
// Run with: node scripts/make-icons.mjs
import { Resvg } from '@resvg/resvg-js'
import fs from 'node:fs'
import path from 'node:path'

const read = (p) => fs.readFileSync(p, 'utf8')
const innerOf = (svg) => svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
const render = (svg, width) =>
  new Resvg(svg, { fitTo: { mode: 'width', value: width }, background: 'rgba(0,0,0,0)' }).render().asPng()

const iconSvg = read('public/icon.svg')
const markInner = innerOf(read('public/logo-mark.svg'))

// Adaptive-icon foreground: the mark on transparent, inside the safe zone.
const foregroundSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><svg x="222" y="292" width="580" height="440" viewBox="180 250 660 500">${markInner}</svg></svg>`
// Maskable: full-bleed dark square with the rounded icon at ~77%.
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#050506"/><svg x="118" y="118" width="788" height="788" viewBox="0 0 1024 1024">${innerOf(iconSvg)}</svg></svg>`

fs.mkdirSync('public/icons', { recursive: true })
fs.writeFileSync('public/icons/icon-1024.png', render(iconSvg, 1024))
fs.writeFileSync('public/icons/icon-512.png', render(iconSvg, 512))
fs.writeFileSync('public/icons/icon-192.png', render(iconSvg, 192))
fs.writeFileSync('public/icons/icon-maskable-512.png', render(maskableSvg, 512))

const androidDir = 'android/app/src/main/res'
if (fs.existsSync(androidDir)) {
  const legacy = {
    'mipmap-mdpi': 48,
    'mipmap-hdpi': 72,
    'mipmap-xhdpi': 96,
    'mipmap-xxhdpi': 144,
    'mipmap-xxxhdpi': 192,
  }
  for (const [dir, size] of Object.entries(legacy)) {
    const out = path.join(androidDir, dir)
    fs.mkdirSync(out, { recursive: true })
    fs.writeFileSync(path.join(out, 'ic_launcher.png'), render(iconSvg, size))
    fs.writeFileSync(path.join(out, 'ic_launcher_round.png'), render(iconSvg, size))
    fs.writeFileSync(path.join(out, 'ic_launcher_foreground.png'), render(foregroundSvg, Math.round((size * 108) / 48)))
  }
  console.log('Android mipmaps written to', androidDir)
}
console.log('Icons written to public/icons')
