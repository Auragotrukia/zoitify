#!/usr/bin/env node
// Zoitify presence bridge.
// A tiny local helper (no dependencies) that lets the Zoitify web app show
// what you are playing on Discord Rich Presence. It listens on
// http://127.0.0.1:8765 and talks to the Discord desktop app over its local
// IPC socket. No Discord bot token or secret is needed: only an application
// (client) ID from https://discord.com/developers/applications.
//
//   npm run presence
//   PORT=8765 DISCORD_CLIENT_ID=123456789012345678 node bridge/presence-bridge.mjs

import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

const PORT = Number(process.env.PORT || 8765)
const ENV_CLIENT_ID = process.env.DISCORD_CLIENT_ID || ''
const HOST = '127.0.0.1'

function ipcCandidates() {
  const ids = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
  if (process.platform === 'win32') {
    return ids.map((i) => `\\\\?\\pipe\\discord-ipc-${i}`)
  }
  const bases = []
  const add = (dir) => {
    if (dir && !bases.includes(dir)) bases.push(dir)
  }
  add(process.env.XDG_RUNTIME_DIR)
  add(process.env.TMPDIR)
  add(process.env.TMP)
  add(os.tmpdir())
  add('/tmp')
  add(path.join(os.homedir(), '.config', 'discord'))
  if (process.env.XDG_RUNTIME_DIR) {
    add(path.join(process.env.XDG_RUNTIME_DIR, 'app', 'com.discordapp.Discord'))
    add(path.join(process.env.XDG_RUNTIME_DIR, 'snap.discord'))
  }
  const paths = []
  for (const base of bases) {
    for (const i of ids) {
      const p = path.join(base, `discord-ipc-${i}`)
      if (!paths.includes(p)) paths.push(p)
    }
  }
  return paths
}

function encode(op, payload) {
  const json = Buffer.from(JSON.stringify(payload), 'utf8')
  const buf = Buffer.alloc(8 + json.length)
  buf.writeInt32LE(op, 0)
  buf.writeInt32LE(json.length, 4)
  json.copy(buf, 8)
  return buf
}

function connectSocket() {
  return new Promise((resolve, reject) => {
    const paths = ipcCandidates()
    let index = 0
    const tryNext = () => {
      if (index >= paths.length) {
        reject(new Error('Discord is not running (no IPC socket found)'))
        return
      }
      const p = paths[index++]
      const sock = net.createConnection(p)
      const onError = () => {
        sock.removeAllListeners()
        sock.destroy()
        tryNext()
      }
      sock.once('error', onError)
      sock.once('connect', () => {
        sock.removeListener('error', onError)
        resolve(sock)
      })
    }
    tryNext()
  })
}

// Open a fresh Discord connection, send one SET_ACTIVITY command, wait for the reply.
function sendActivity(clientId, activity) {
  return new Promise((resolve, reject) => {
    let sock
    let buffer = Buffer.alloc(0)
    let sentCommand = false
    const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    let done = false
    const finish = (err, value) => {
      if (done) return
      done = true
      clearTimeout(timer)
      try {
        sock && sock.removeAllListeners()
        sock && sock.destroy()
      } catch (e) {
        /* ignore */
      }
      if (err) reject(err)
      else resolve(value)
    }
    const timer = setTimeout(() => finish(new Error('Discord did not answer in time')), 4000)

    connectSocket()
      .then((s) => {
        sock = s
        sock.on('error', (e) => finish(e))
        sock.on('close', () => finish(new Error('Discord closed the connection')))
        sock.on('data', (chunk) => {
          buffer = Buffer.concat([buffer, chunk])
          while (buffer.length >= 8) {
            const op = buffer.readInt32LE(0)
            const len = buffer.readInt32LE(4)
            if (len < 0 || len > 1024 * 1024) {
              finish(new Error('Discord sent an invalid frame'))
              return
            }
            if (buffer.length < 8 + len) break
            let msg = {}
            const raw = buffer.subarray(8, 8 + len)
            buffer = buffer.subarray(8 + len)
            if (raw.length) {
              try {
                msg = JSON.parse(raw.toString('utf8'))
              } catch (e) {
                finish(new Error('Discord sent invalid JSON'))
                return
              }
            }
            // CLOSE from Discord (bad client ID, user closed the app, ...)
            if (op === 2) {
              finish(new Error(msg.message || `Discord closed the connection (code ${msg.code || 'unknown'})`))
              return
            }
            // Keep-alive ping: echo it back as a pong.
            if (op === 3) {
              sock.write(encode(4, msg))
              continue
            }
            // Discord answers the handshake with a FRAME (opcode 1) READY event.
            if (msg.evt === 'READY' && !sentCommand) {
              sentCommand = true
              sock.write(
                encode(1, {
                  cmd: 'SET_ACTIVITY',
                  args: { pid: process.pid, activity: activity || null },
                  nonce,
                }),
              )
              continue
            }
            if (msg.nonce === nonce) {
              if (msg.evt === 'ERROR') {
                finish(new Error(msg.data && msg.data.message ? msg.data.message : 'Discord rejected the presence'))
              } else {
                finish(null, msg.data || { ok: true })
              }
              return
            }
            if (msg.evt === 'ERROR') {
              finish(new Error(msg.data && msg.data.message ? msg.data.message : 'Discord refused the connection'))
              return
            }
          }
        })
        sock.write(encode(0, { v: 1, client_id: String(clientId) }))
      })
      .catch((e) => finish(e))
  })
}

function cleanActivity(input) {
  if (!input || typeof input !== 'object') throw new Error('activity is required')
  const details = String(input.details || '').slice(0, 128)
  const state = String(input.state || '').slice(0, 128)
  if (!details) throw new Error('activity.details is required')
  const activity = { type: 2, details, state: state || undefined, instance: false }
  if (input.timestamps && typeof input.timestamps === 'object') {
    const ts = {}
    if (Number.isFinite(input.timestamps.start)) ts.start = Math.round(input.timestamps.start)
    if (Number.isFinite(input.timestamps.end)) ts.end = Math.round(input.timestamps.end)
    if (Object.keys(ts).length) activity.timestamps = ts
  }
  if (input.assets && typeof input.assets === 'object') {
    const assets = {}
    if (input.assets.large_image) assets.large_image = String(input.assets.large_image).slice(0, 256)
    if (input.assets.large_text) assets.large_text = String(input.assets.large_text).slice(0, 128)
    if (input.assets.small_image) assets.small_image = String(input.assets.small_image).slice(0, 256)
    if (input.assets.small_text) assets.small_text = String(input.assets.small_text).slice(0, 128)
    if (Object.keys(assets).length) activity.assets = assets
  }
  return activity
}

function validClientId(value) {
  return /^\d{15,22}$/.test(String(value || '').trim())
}

function readBody(req, limit = 32 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > limit) {
        reject(new Error('Body is too large'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text ? JSON.parse(text) : {})
      } catch (e) {
        reject(new Error('Body must be JSON'))
      }
    })
    req.on('error', reject)
  })
}

function send(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Cache-Control': 'no-store',
  })
  res.end(text)
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Max-Age': '600',
    })
    res.end()
    return
  }

  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`)

  if (req.method === 'GET' && url.pathname === '/status') {
    try {
      const sock = await connectSocket()
      sock.once('error', () => {})
      sock.destroy()
      send(res, 200, { ok: true, bridge: true, discord: true, port: PORT })
    } catch (e) {
      send(res, 200, { ok: true, bridge: true, discord: false, error: e.message, port: PORT })
    }
    return
  }

  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(
      'Zoitify presence bridge\n\n' +
        'GET  /status    bridge and Discord state\n' +
        'POST /presence  { clientId, activity } show a track on Discord\n' +
        'POST /clear     { clientId } clear the presence\n',
    )
    return
  }

  if (req.method === 'POST' && (url.pathname === '/presence' || url.pathname === '/clear')) {
    try {
      const body = await readBody(req)
      const clientId = String(body.clientId || ENV_CLIENT_ID).trim()
      if (!validClientId(clientId)) {
        send(res, 400, { ok: false, error: 'Set a Discord application (client) ID in Zoitify settings' })
        return
      }
      if (url.pathname === '/clear') {
        await sendActivity(clientId, null)
        send(res, 200, { ok: true, cleared: true })
        return
      }
      const activity = cleanActivity(body.activity)
      await sendActivity(clientId, activity)
      send(res, 200, { ok: true, sent: true })
    } catch (e) {
      send(res, 502, { ok: false, error: e.message || 'Presence update failed' })
    }
    return
  }

  send(res, 404, { ok: false, error: 'Not found' })
})

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Is the bridge already running?`)
  } else {
    console.error('Bridge error:', e.message)
  }
  process.exit(1)
})

server.listen(PORT, HOST, () => {
  console.log(`Zoitify presence bridge on http://${HOST}:${PORT}`)
  console.log('Keep the Discord desktop app open. Add your Discord application ID in Zoitify settings.')
})
