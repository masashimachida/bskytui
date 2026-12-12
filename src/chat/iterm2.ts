import { prefersKitty } from './kitty.js'

// iTerm2方式(OSC 1337)で画像を描くための部品。WezTerm・iTerm2で使う。
// ink-pictureは「今のカーソル位置から何行上」で画像を置くが、Inkはカーソルを入力欄へ動かすため上にずれる。
// ここでは画面上の絶対位置に、列数×行数を指定して置く。

export function iterm2PlaceAt(
  at: { row: number; col: number },
  size: { cols: number; rows: number },
  image: { base64: string; size: number },
): string {
  return (
    `\x1b7\x1b[${at.row + 1};${at.col + 1}H` +
    `\x1b]1337;File=inline=1;size=${image.size};width=${size.cols};height=${size.rows};preserveAspectRatio=0:${image.base64}\x07` +
    '\x1b8'
  )
}

export type ImageBackend = 'kitty' | 'iterm2' | 'fallback'

export function imageBackend(
  info: { supportsKittyGraphics?: boolean; supportsITerm2Graphics?: boolean },
  env: { TERM_PROGRAM?: string },
): ImageBackend {
  if (prefersKitty(info, env)) return 'kitty'
  if (info.supportsITerm2Graphics) return 'iterm2'
  return 'fallback'
}
