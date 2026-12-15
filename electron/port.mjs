// デスクトップアプリのポート選定と、ブラウザで開くアドレスの組み立て。
// ポートは固定する。ブラウザのブックマークが、次の起動でも使えるようにするため。
import { connect, createServer } from 'node:net'

export const DEFAULT_PORT = 4310
const HOST = '127.0.0.1'
// 希望のポートが使用中のとき、+1 しながら探す回数
const MAX_TRIES = 20

// 環境変数 OBSERVATORY_PORT で変えられる。1024〜65535 の整数以外は無視する
export function preferredPort(env = process.env) {
  const raw = env.OBSERVATORY_PORT
  if (raw === undefined || !/^\d+$/.test(raw)) return DEFAULT_PORT
  const port = Number(raw)
  return port >= 1024 && port <= 65535 ? port : DEFAULT_PORT
}

// 使用中かどうかは、「接続できるか」と「待ち受けられるか」の両方で見る。
// macOS では、全インターフェースで待ち受けているポートにも、127.0.0.1 の待ち受けが成功してしまうため
export async function isPortFree(port) {
  const answered = await new Promise((resolve) => {
    const socket = connect({ port, host: HOST })
    socket.once('connect', () => (socket.destroy(), resolve(true)))
    socket.once('error', () => resolve(false))
  })
  if (answered) return false
  return new Promise((resolve) => {
    const probe = createServer()
    probe.once('error', () => resolve(false))
    probe.listen(port, HOST, () => probe.close(() => resolve(true)))
  })
}

// 希望のポートから +1 ずつ試し、最初に空いていたものを返す。空きがなければ null
export async function pickPort(preferred, isFree = isPortFree, tries = MAX_TRIES) {
  for (let port = preferred; port < preferred + tries && port <= 65535; port++) {
    if (await isFree(port)) return port
  }
  return null
}

// OS に空きポートを選ばせる（固定のポートの近くがすべて使用中のときの最後の手段）
export function anyFreePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, HOST, () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })
}

// 画面から渡されたパスを、ブラウザで開くアドレスにする。アプリの外を指すものは null
export function browserUrl(origin, path) {
  if (typeof path !== 'string' || !/^\/(?![/\\])/.test(path)) return null
  const url = new URL(path, origin)
  return url.origin === new URL(origin).origin ? url.href : null
}
