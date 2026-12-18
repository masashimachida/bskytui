import { spawn } from 'node:child_process'

// OSC 52: 端末経由でクリップボードへ書き込む(SSH越しなど、pbcopyが使えないとき)
export function osc52(text: string): string {
  return `\x1b]52;c;${Buffer.from(text, 'utf8').toString('base64')}\x07`
}

// macOSはpbcopy、それ以外はOSC 52でクリップボードへ書き込む
export function copyToClipboard(text: string, writeRaw: (data: string) => void): Promise<void> {
  if (process.platform !== 'darwin' || process.env.SSH_TTY) {
    writeRaw(osc52(text))
    return Promise.resolve()
  }
  return new Promise((resolve, reject) => {
    const child = spawn('pbcopy', [], { stdio: ['pipe', 'ignore', 'ignore'] })
    child.on('error', reject)
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`pbcopy exited with ${code}`))))
    child.stdin.end(text)
  })
}
