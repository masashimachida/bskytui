import type { MouseEvent } from './mouse.js'
import { clickCount, lineRange, rowSpans, selectedText, snapToCell, urlRangeAt, wordRange } from './selection.js'
import type { Click, Grid, LinkRange, Pos, Span } from './selection.js'
import type { CellStyle } from './screen-mirror.js'

// マウスで選択・コピー・リンクを開く操作をまとめる。
// ドラッグで選択して離すとコピー、ダブルクリックで単語(URL)、トリプルクリックで1行を選んでコピー。
// URLを1回クリックすると開く(ダブルクリックと区別するため、少し待ってから開く)。マウスの下のリンクには下線を引く。
// 選択(反転)と下線はInkの描いた画面に上書きし、Inkが描き直したら置き直す。

export interface SelectionScreen extends Grid {
  paint(spans: Span[], style: (row: number, col: number) => CellStyle): string
  whenIdle(): Promise<void>
}

export interface SelectionDeps {
  write: (data: string) => void
  copy: (text: string) => Promise<void>
  openUrl: (url: string) => void
  // 本文中の縮められたリンクなど、画面の文字だけでは分からないリンク先とその範囲を引く(画面のURLの文字が優先)
  linkRangeAt?: (grid: Grid, pos: Pos) => LinkRange | undefined
  onCopied: (text: string) => void
  onCopyFailed: () => void
  // 選択の反転表示を戻した(画像のマスも文字で上書きしたので、iTerm2方式の画像を置き直してほしい)
  onRestored?: () => void
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (timer: unknown) => void
}

const OPEN_DELAY_MS = 500
const LEFT = 0

function covers(spans: Span[], row: number, col: number): boolean {
  return spans.some((s) => s.row === row && s.from <= col && col <= s.to)
}

function sameSpans(a: Span[], b: Span[]): boolean {
  return a.length === b.length && a.every((s, i) => s.row === b[i].row && s.from === b[i].from && s.to === b[i].to)
}

export class MouseSelection {
  private spans: Span[] = []
  // マウスの下にあるリンクの範囲(下線を引く)と、最後にマウスがあった位置
  private hover: Span[] = []
  private hoverPos: Pos | undefined
  // 選んだときの文字。画面が描き直されて中身が変わったら、選択を外す
  private text = ''
  private anchor: Pos | undefined
  private dragged = false
  private lastClick: Click | undefined
  private openTimer: unknown
  private repaintScheduled = false

  constructor(
    private screen: SelectionScreen,
    private deps: SelectionDeps,
  ) {}

  get hasSelection(): boolean {
    return this.spans.length > 0
  }

  handle(e: MouseEvent): void {
    const pos = this.clamp({ row: e.row, col: e.col })
    if (e.type === 'move') {
      this.hoverPos = pos
      this.updateHover()
      return
    }
    if (e.button !== LEFT) return
    if (e.type === 'press') this.press(pos)
    else if (e.type === 'drag') this.drag(pos)
    else if (e.type === 'release') this.release(pos)
  }

  // キー入力やスクロールで選択を外す
  clear(): void {
    this.anchor = undefined
    this.setSpans([])
  }

  // Inkなどが画面へ書き出したら呼ぶ。書き直しで消えた反転表示・下線を置き直す
  screenWritten(): void {
    if (this.repaintScheduled || (this.spans.length === 0 && !this.hoverPos)) return
    this.repaintScheduled = true
    setImmediate(() => {
      void this.screen.whenIdle().then(() => {
        this.repaintScheduled = false
        if (this.spans.length > 0 && !this.anchor && selectedText(this.screen, this.spans) !== this.text) {
          // 中身が変わった(スクロールや新着など)。Inkが描き直し済みなので消す必要はない
          this.spans = []
        }
        // スクロールなどでマウスの下に来たもの(または去ったもの)に合わせて下線を引き直す
        this.hover = this.hoverRange()
        this.paint([...this.spans, ...this.hover])
      })
    })
  }

  private clamp(pos: Pos): Pos {
    return {
      row: Math.max(0, Math.min(this.screen.rows - 1, pos.row)),
      col: Math.max(0, Math.min(this.screen.cols - 1, pos.col)),
    }
  }

  // 範囲のマスを、今の選択・下線の状態で描き直す
  private paint(spans: Span[]): void {
    if (spans.length === 0) return
    const out = this.screen.paint(spans, (row, col) => ({ inverse: covers(this.spans, row, col), underline: covers(this.hover, row, col) }))
    if (out) this.deps.write(out)
  }

  private setSpans(next: Span[]): void {
    const restored = this.spans.length > 0
    const prev = this.spans
    this.spans = next
    this.paint([...prev, ...next])
    // ドラッグ中は動かすたびに描き直さず、離したときにまとめて置き直す
    if (restored && !this.anchor) this.deps.onRestored?.()
  }

  private hoverRange(): Span[] {
    // ドラッグ中は下線を出さない
    if (!this.hoverPos || this.anchor) return []
    return this.linkAt(this.hoverPos)?.spans ?? []
  }

  private updateHover(): void {
    const next = this.hoverRange()
    if (sameSpans(next, this.hover)) return
    const prev = this.hover
    this.hover = next
    this.paint([...prev, ...next])
  }

  // 画面に完全なURLが出ていればそれを優先し、縮められたリンクだけ投稿のリンク情報から引く
  private linkAt(pos: Pos): LinkRange | undefined {
    return urlRangeAt(this.screen, pos) ?? this.deps.linkRangeAt?.(this.screen, pos)
  }

  private press(pos: Pos): void {
    this.cancelOpen()
    this.lastClick = clickCount(this.lastClick, pos, this.now())
    this.dragged = false
    if (this.lastClick.count === 1) {
      this.setSpans([])
      this.anchor = snapToCell(this.screen, pos)
      return
    }
    this.anchor = undefined
    const spans = (this.lastClick.count === 2 ? wordRange(this.screen, pos) : lineRange(this.screen, pos.row)) ?? []
    this.setSpans(spans)
    this.copySelection()
  }

  private drag(pos: Pos): void {
    if (!this.anchor) return
    this.dragged = true
    this.hoverPos = pos
    this.updateHover()
    this.setSpans(rowSpans(this.anchor, snapToCell(this.screen, pos), this.screen.cols))
  }

  private release(pos: Pos): void {
    const anchor = this.anchor
    this.anchor = undefined
    this.hoverPos = pos
    if (!anchor) return
    if (this.dragged) {
      this.copySelection()
      this.updateHover()
      this.deps.onRestored?.()
      return
    }
    const url = this.linkAt(pos)?.url
    if (url) {
      const setTimer = this.deps.setTimer ?? setTimeout
      this.openTimer = setTimer(() => {
        this.openTimer = undefined
        this.deps.openUrl(url)
      }, OPEN_DELAY_MS)
    }
  }

  private copySelection(): void {
    this.text = selectedText(this.screen, this.spans)
    if (this.text.trim() === '') {
      this.setSpans([])
      return
    }
    const text = this.text
    this.deps.copy(text).then(
      () => this.deps.onCopied(text),
      () => this.deps.onCopyFailed(),
    )
  }

  private cancelOpen(): void {
    if (this.openTimer === undefined) return
    const clearTimer = this.deps.clearTimer ?? ((t: unknown) => clearTimeout(t as NodeJS.Timeout))
    clearTimer(this.openTimer)
    this.openTimer = undefined
  }

  private now(): number {
    return (this.deps.now ?? Date.now)()
  }
}
