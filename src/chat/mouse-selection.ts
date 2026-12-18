import type { MouseEvent } from './mouse.js'
import { clickCount, lineRange, rowSpans, selectedText, snapToCell, urlAt, wordRange } from './selection.js'
import type { Click, Grid, Pos, Span } from './selection.js'

// マウスで選択・コピー・リンクを開く操作をまとめる。
// ドラッグで選択して離すとコピー、ダブルクリックで単語(URL)、トリプルクリックで1行を選んでコピー。
// URLを1回クリックすると開く(ダブルクリックと区別するため、少し待ってから開く)。
// 選択はInkの描いた画面に反転表示で上書きし、Inkが描き直したら置き直す。

export interface SelectionScreen extends Grid {
  paint(spans: Span[], highlight: boolean): string
  whenIdle(): Promise<void>
}

export interface SelectionDeps {
  write: (data: string) => void
  copy: (text: string) => Promise<void>
  openUrl: (url: string) => void
  // 本文中の縮められたリンクなど、画面の文字だけでは分からないリンク先を引く(なければ画面のURLの文字を使う)
  linkAt?: (grid: Grid, pos: Pos) => string | undefined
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

export class MouseSelection {
  private spans: Span[] = []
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
    if (e.button !== LEFT) return
    const pos = this.clamp({ row: e.row, col: e.col })
    if (e.type === 'press') this.press(pos)
    else if (e.type === 'drag') this.drag(pos)
    else if (e.type === 'release') this.release(pos)
  }

  // キー入力やスクロールで選択を外す
  clear(): void {
    this.anchor = undefined
    this.setSpans([])
  }

  // Inkなどが画面へ書き出したら呼ぶ。書き直しで消えた反転表示を置き直す
  screenWritten(): void {
    if (this.spans.length === 0 || this.repaintScheduled) return
    this.repaintScheduled = true
    setImmediate(() => {
      void this.screen.whenIdle().then(() => {
        this.repaintScheduled = false
        if (this.spans.length === 0) return
        if (!this.anchor && selectedText(this.screen, this.spans) !== this.text) {
          // 中身が変わった(スクロールや新着など)。Inkが描き直し済みなので消す必要はない
          this.spans = []
          return
        }
        this.deps.write(this.screen.paint(this.spans, true))
      })
    })
  }

  private clamp(pos: Pos): Pos {
    return {
      row: Math.max(0, Math.min(this.screen.rows - 1, pos.row)),
      col: Math.max(0, Math.min(this.screen.cols - 1, pos.col)),
    }
  }

  private setSpans(next: Span[]): void {
    const restored = this.spans.length > 0
    const out = (restored ? this.screen.paint(this.spans, false) : '') + (next.length > 0 ? this.screen.paint(next, true) : '')
    this.spans = next
    if (out) this.deps.write(out)
    // ドラッグ中は動かすたびに描き直さず、離したときにまとめて置き直す
    if (restored && !this.anchor) this.deps.onRestored?.()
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
    this.setSpans(rowSpans(this.anchor, snapToCell(this.screen, pos), this.screen.cols))
  }

  private release(pos: Pos): void {
    const anchor = this.anchor
    this.anchor = undefined
    if (!anchor) return
    if (this.dragged) {
      this.copySelection()
      this.deps.onRestored?.()
      return
    }
    // 画面に完全なURLが出ていればそれを優先し、縮められたリンクだけ投稿のリンク情報から引く
    const url = urlAt(this.screen, pos) ?? this.deps.linkAt?.(this.screen, pos)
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
