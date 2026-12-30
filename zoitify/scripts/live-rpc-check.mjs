// Live checks for the Zoitify Discord RPC code against the real Discord service.
//
// These checks use the real `src/lib/discordRpc.js` module and a made-up token.
// They prove that the code reaches Discord, does the v9 gateway handshake, sends
// the web-session headers and handles Discord's rejection. They do NOT prove
// presence display, artwork mirroring or buttons on a real account: that needs
// a real Discord account token, which is never stored in this repo.
//
// Run: node scripts/live-rpc-check.mjs

import { registerHooks } from 'node:module'

// The app source imports without file extensions (Vite resolves them). Node
// needs the `.js` added so the same source files can be loaded here.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[a-z0-9]+$/i.test(specifier)) {
      try {
        return nextResolve(`${specifier}.js`, context)
      } catch (e) {
        /* fall through */
      }
    }
    return nextResolve(specifier, context)
  },
})

const WEBVIEW_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36'
const CHROME_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.135 Mobile Safari/537.36'

// The app runs inside an Android WebView, so the check sets the same user agent.
try {
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: WEBVIEW_UA, language: 'en-US' },
    configurable: true,
  })
} catch (e) {
  /* Node keeps its own navigator: the checks below still run */
}

const GATEWAY = 'wss://gateway.discord.gg/?v=9&encoding=json'
const API = 'https://discord.com/api/v9'
// Shaped like a Discord user token (three dot-separated parts), but made up.
const FAKE = 'MTA' + 'a'.repeat(40) + '.Gaaa.' + 'b'.repeat(40)

const results = []
function record(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail || ''}`)
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out`)), ms)),
  ])
}

// 1. Real gateway hello, then identify with the made-up token. Discord should
//    answer with close code 4004 (authentication failed).
async function gatewayCheck() {
  let hello = null
  let closeCode = null
  await withTimeout(
    new Promise((resolve) => {
      const ws = new WebSocket(GATEWAY)
      const done = () => {
        try {
          ws.close()
        } catch (e) {
          /* ignore */
        }
        resolve()
      }
      ws.onmessage = (ev) => {
        let msg
        try {
          msg = JSON.parse(ev.data)
        } catch (e) {
          return
        }
        if (msg.op === 10) {
          hello = msg.d || {}
          ws.send(
            JSON.stringify({
              op: 2,
              d: {
                token: FAKE,
                capabilities: 0,
                properties: { os: 'Android', browser: 'Android Chrome', device: '' },
                compress: false,
                large_threshold: 250,
                presence: { since: 0, activities: [], status: 'online', afk: false },
              },
            }),
          )
        }
      }
      ws.onclose = (ev) => {
        closeCode = ev.code
        done()
      }
      ws.onerror = () => {
        done()
      }
    }),
    20000,
    'gateway',
  )
  const intervalOk = hello && Number(hello.heartbeat_interval) > 0
  record(
    'gateway v9 HELLO + IDENTIFY rejected with 4004',
    !!intervalOk && closeCode === 4004,
    `heartbeat_interval=${hello ? hello.heartbeat_interval : 'none'}, close=${closeCode}`,
  )
}

// 2. Real REST check through the module: the token is checked with /users/@me
//    using the web-session user agent and X-Super-Properties. Discord should
//    answer 401 (not a Cloudflare block or a network error).
async function restCheck(validateDiscordToken) {
  try {
    await validateDiscordToken(FAKE)
    record('REST /users/@me rejects the made-up token', false, 'no error thrown')
  } catch (e) {
    const msg = (e && e.message) || ''
    record(
      'REST /users/@me rejects the made-up token',
      /rejected this token/i.test(msg),
      `message="${msg}"`,
    )
  }
}

// 3. Real connection through the module: connectDiscordRpc runs the gateway
//    handshake and must report the rejection in its state (not hang or crash).
async function moduleCheck(discordRpc) {
  discordRpc.disconnectDiscordRpc()
  discordRpc.connectDiscordRpc(FAKE)
  const ok = await withTimeout(
    new Promise((resolve) => {
      const unsub = discordRpc.subscribeDiscord(() => {
        const s = discordRpc.getDiscordState()
        if (s.status === 'error') {
          unsub()
          resolve(/rejected/i.test(s.error || ''))
        }
      })
      const s = discordRpc.getDiscordState()
      if (s.status === 'error') {
        unsub()
        resolve(/rejected/i.test(s.error || ''))
      }
    }),
    25000,
    'module connect',
  ).catch(() => false)
  discordRpc.disconnectDiscordRpc()
  record('discordRpc.js gateway session reports the token rejection', ok, '')
}

// 4. External-assets endpoint used for artwork mirroring: check it exists and
//    refuses an unauthenticated call (401/403/404, not 5xx or a timeout).
async function assetsEndpointCheck() {
  try {
    const res = await fetch(`${API}/applications/1234567890123456789/external-assets`, {
      method: 'POST',
      headers: {
        Authorization: FAKE,
        'User-Agent': CHROME_UA,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ urls: ['https://example.com/cover.png'] }),
    })
    record(
      'external-assets endpoint reachable (auth refused)',
      res.status === 401 || res.status === 403 || res.status === 404,
      `HTTP ${res.status}`,
    )
  } catch (e) {
    record('external-assets endpoint reachable (auth refused)', false, (e && e.message) || 'network error')
  }
}

async function main() {
  const discordRpc = await import('../src/lib/discordRpc.js')
  await gatewayCheck()
  await restCheck(discordRpc.validateDiscordToken)
  await moduleCheck(discordRpc)
  await assetsEndpointCheck()
  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} live checks passed`)
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error('live check crashed:', e)
  process.exit(1)
})
