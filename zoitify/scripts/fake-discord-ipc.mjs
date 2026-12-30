#!/usr/bin/env node
// Test helper: pretends to be the Discord desktop app on a local IPC socket.
// Used to check the presence bridge without a real Discord client.
//
//   XDG_RUNTIME_DIR=/tmp/zoitify-test node scripts/fake-discord-ipc.mjs
//
// It prints each SET_ACTIVITY it receives and saves the last one to the path
// in FAKE_DISCORD_OUT (default /tmp/zoitify-fake-discord.json).

import net from 'node:net'
import fs from 'node:fs'
import path from 'node:path'

const dir = process.env.XDG_RUNTIME_DIR || '/tmp/zoitify-test'
const outFile = process.env.FAKE_DISCORD_OUT || '/tmp/zoitify-fake-discord.json'
const sockPath = path.join(dir, 'discord-ipc-0')

fs.mkdirSync(dir, { recursive: true })
try {
  fs.unlinkSync(sockPath)
} catch (e) {
  /* ignore */
}

const frame = (op, obj) => {
  const json = Buffer.from(JSON.stringify(obj), 'utf8')
  const buf = Buffer.alloc(8 + json.length)
  buf.writeInt32LE(op, 0)
  buf.writeInt32LE(json.length, 4)
  json.copy(buf, 8)
  return buf
}

const server = net.createServer((sock) => {
  let buf = Buffer.alloc(0)
  sock.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk])
    while (buf.length >= 8) {
      const op = buf.readInt32LE(0)
      const len = buf.readInt32LE(4)
      if (buf.length < 8 + len) break
      const msg = JSON.parse(buf.subarray(8, 8 + len).toString('utf8'))
      buf = buf.subarray(8 + len)
      if (op === 0) {
        console.log('[fake-discord] handshake', JSON.stringify(msg))
        sock.write(
          frame(1, {
            cmd: 'DISPATCH',
            evt: 'READY',
            nonce: null,
            data: { v: 1, user: { id: '1', username: 'fake' }, config: {} },
          }),
        )
      } else if (op === 1 && msg.cmd === 'SET_ACTIVITY') {
        const activity = msg.args ? msg.args.activity : null
        console.log('[fake-discord] SET_ACTIVITY', JSON.stringify(activity))
        fs.writeFileSync(outFile, JSON.stringify({ at: Date.now(), activity }, null, 2))
        sock.write(frame(1, { cmd: 'SET_ACTIVITY', evt: 'ACTIVITY_UPDATE', nonce: msg.nonce, data: activity }))
      } else if (op === 3) {
        sock.write(frame(4, msg))
      }
    }
  })
  sock.on('error', () => {})
})

server.listen(sockPath, () => {
  console.log(`[fake-discord] listening on ${sockPath}`)
})
