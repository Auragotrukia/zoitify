import { Resvg } from '@resvg/resvg-js'
import fs from 'node:fs'
import path from 'node:path'
const iconSvg = fs.readFileSync('public/icon.svg', 'utf8')
const inner = iconSvg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
const root = 'android/app/src/main/res'
for (const dir of fs.readdirSync(root)) {
  if (!dir.startsWith('drawable')) continue
  const f = path.join(root, dir, 'splash.png')
  if (!fs.existsSync(f)) continue
  const buf = fs.readFileSync(f)
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20)
  const size = Math.round(Math.min(w, h) * (w > h ? 0.34 : 0.3))
  const x = Math.round((w - size) / 2), y = Math.round((h - size) / 2)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#050506"/><svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 1024 1024">${inner}</svg></svg>`
  fs.writeFileSync(f, new Resvg(svg, { fitTo: { mode: 'width', value: w } }).render().asPng())
  console.log('splash', dir, w + 'x' + h)
}
