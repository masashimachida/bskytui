import { createRequire } from 'node:module'
import xterm from '@xterm/headless'
import type { Cell, Grid, Span } from './selection.js'

// fnを実行する間だけ、Bufferが共有の領域(プール)を使わないようにする。
// 小さいBufferはプールの途中に置かれ(byteOffsetが0でない)、.bufferを先頭から読む処理が別のデータを読んでしまうため
export function withUnpooledBuffers<T>(fn: () => T): T {
  const saved = Buffer.poolSize
  Buffer.poolSize = 0
  try {
    return fn()
  } finally {
    Buffer.poolSize = saved
  }
}

// @xterm/addon-unicode-graphemes(0.4.0)は読み込み時に文字幅の表をbase64から展開するが、
// Buffer.from(…, 'base64') の結果を new DataView(data.buffer) で先頭から読む(byteOffsetを見ない)。
// それまでにプールが使われていると表の見出しを読み違え、"Data error"で読み込みに失敗したり、巨大な領域を確保したりする。
// 読み込む間だけプールを使わせず、専用の領域に展開させる
const { UnicodeGraphemesAddon } = withUnpooledBuffers(
  () => createRequire(import.meta.url)('@xterm/addon-unicode-graphemes') as typeof import('@xterm/addon-unicode-graphemes'),
)

// Inkは描いた画面の中身を外へ出さないので、端末へ書き出したものを画面外の仮想端末(xterm)にも流し、
// 「いま画面のどのマスに何が出ているか」をそこから読む。マウスでの選択・リンクのクリックに使う。
// 自前の上書き(選択の反転表示)は仮想端末に流さないので、仮想端末はInkが描いたままの画面を保つ。

type BufferCell = NonNullable<ReturnType<NonNullable<ReturnType<xterm.Terminal['buffer']['active']['getLine']>>['getCell']>>

export class ScreenMirror implements Grid {
  private term: xterm.Terminal
  private pending = 0
  private idleWaiters: (() => void)[] = []

  constructor(cols: number, rows: number) {
    // 実際の端末ではOSの端末ドライバが \n を \r\n に変えて届けるので、仮想端末でも同じ扱いにする(convertEol)
    this.term = new xterm.Terminal({ cols, rows, scrollback: 0, allowProposedApi: true, convertEol: true })
    // 文字の幅を、見た目の1文字(書記素)単位でInkのstring-widthと同じに数える。
    // コードポイント単位で数えると ❤️ が1マス、👍🏽 が4マスになり、Inkの描いた行より長くなって下の行がずれる
    this.term.loadAddon(new UnicodeGraphemesAddon() as never)
  }

  get rows(): number {
    return this.term.rows
  }

  get cols(): number {
    return this.term.cols
  }

  write(data: string | Uint8Array): void {
    this.pending++
    this.term.write(data, () => {
      this.pending--
      if (this.pending === 0) for (const resolve of this.idleWaiters.splice(0)) resolve()
    })
  }

  // 書き込んだものを仮想端末が読み終えたら解決する
  whenIdle(): Promise<void> {
    if (this.pending === 0) return Promise.resolve()
    return new Promise((resolve) => this.idleWaiters.push(resolve))
  }

  resize(cols: number, rows: number): void {
    this.term.resize(cols, rows)
  }

  private bufferCell(row: number, col: number): BufferCell | undefined {
    const buffer = this.term.buffer.active
    return buffer.getLine(buffer.baseY + row)?.getCell(col)
  }

  cell(row: number, col: number): Cell | undefined {
    const c = this.bufferCell(row, col)
    return c && { chars: c.getChars(), width: c.getWidth() }
  }

  // 範囲のマスを、元の色・装飾に style の反転・下線を重ねて描き直すエスケープシーケンス(何も重ねなければ元どおり)
  paint(spans: Span[], style: (row: number, col: number) => CellStyle): string {
    let out = ''
    for (const span of spans) {
      let col = span.from
      if (col > 0 && this.cell(span.row, col)?.width === 0) col--
      out += `\x1b[${span.row + 1};${col + 1}H`
      for (; col <= span.to && col < this.cols; col++) {
        const c = this.bufferCell(span.row, col)
        if (!c) break
        if (c.getWidth() === 0) continue
        out += sgr(c, style(span.row, col)) + (c.getChars() || ' ')
      }
    }
    return out === '' ? '' : `\x1b7${out}\x1b[0m\x1b8`
  }
}

function color(mode: 'fg' | 'bg', c: BufferCell): string {
  const isDefault = mode === 'fg' ? c.isFgDefault() : c.isBgDefault()
  const isPalette = mode === 'fg' ? c.isFgPalette() : c.isBgPalette()
  const value = mode === 'fg' ? c.getFgColor() : c.getBgColor()
  const base = mode === 'fg' ? 30 : 40
  if (isDefault) return String(base + 9)
  if (isPalette) {
    if (value < 8) return String(base + value)
    if (value < 16) return String(base + 60 + value - 8)
    return `${base + 8};5;${value}`
  }
  return `${base + 8};2;${(value >> 16) & 255};${(value >> 8) & 255};${value & 255}`
}

// 選択中は反転、マウスの下のリンクは下線
export interface CellStyle {
  inverse?: boolean
  underline?: boolean
}

function sgr(c: BufferCell, style: CellStyle): string {
  const codes = ['0', color('fg', c), color('bg', c)]
  if (c.isBold()) codes.push('1')
  if (c.isDim()) codes.push('2')
  if (c.isItalic()) codes.push('3')
  if (c.isUnderline() || style.underline) codes.push('4')
  if (c.isStrikethrough()) codes.push('9')
  if (!!c.isInverse() !== !!style.inverse) codes.push('7')
  return `\x1b[${codes.join(';')}m`
}

let active: { mirror: ScreenMirror; rawWrite: (data: string) => void; onWrite: Set<() => void> } | undefined

// stdoutへの書き出しを仮想端末にも流す。マウスを使う設定のときだけ、Inkのrender()より前に呼ぶ
export function attachScreenMirror(stdout: NodeJS.WriteStream): void {
  const mirror = new ScreenMirror(stdout.columns || 80, stdout.rows || 24)
  const original = stdout.write.bind(stdout) as (...args: unknown[]) => boolean
  const onWrite = new Set<() => void>()
  stdout.write = ((chunk: unknown, ...rest: unknown[]) => {
    if (typeof chunk === 'string' || chunk instanceof Uint8Array) mirror.write(chunk)
    for (const listener of onWrite) listener()
    return original(chunk, ...rest)
  }) as typeof stdout.write
  stdout.on('resize', () => mirror.resize(stdout.columns || 80, stdout.rows || 24))
  active = { mirror, rawWrite: (data) => void original(data), onWrite }
}

// マウスを使わない設定なら undefined
export function screenMirror(): typeof active {
  return active
}
