// behavior.mouseScroll: true のときだけ使うマウスレポーティング(ボタン押下中の移動も報告する1002 + SGR拡張形式)。
// 有効にすると端末の通常のドラッグ選択・リンクのクリックが効かなくなるため、選択とリンクはアプリ側で扱う(mouse-selection.ts)。
export const ENABLE_MOUSE = '\x1b[?1002h\x1b[?1006h'
export const DISABLE_MOUSE = '\x1b[?1002l\x1b[?1006l'

// SGR形式: ESC [ < b ; x ; y (M|m)。InkのuseInputにはESCが剥がされて届くことがあるため両方受理する。
const SGR_MOUSE = /\x1b?\[<(\d+);(\d+);(\d+)([Mm])/g
const WHEEL = 64
const WHEEL_UP = 64
const WHEEL_DOWN = 65
// 戻る・進むなどの追加ボタン
const EXTRA_BUTTONS = 128
const MOTION = 32
// Shift=4 Alt=8 Ctrl=16
const MODIFIERS = 4 | 8 | 16

export type MouseEventType = 'press' | 'drag' | 'release' | 'wheel-up' | 'wheel-down'

// row・colは画面の左上を0とする
export interface MouseEvent {
  type: MouseEventType
  button: number
  row: number
  col: number
}

export function parseMouseEvents(input: string): { events: MouseEvent[]; rest: string } {
  const events: MouseEvent[] = []
  const rest = input.replace(SGR_MOUSE, (_m, code: string, x: string, y: string, final: string) => {
    const b = Number(code) & ~MODIFIERS
    const row = Number(y) - 1
    const col = Number(x) - 1
    // 縦のホイールだけ使う。横のホイール(トラックパッドの横スワイプ)と追加ボタンは無視する
    if (b >= EXTRA_BUTTONS) return ''
    if (b & WHEEL) {
      if (b === WHEEL_UP) events.push({ type: 'wheel-up', button: b, row, col })
      else if (b === WHEEL_DOWN) events.push({ type: 'wheel-down', button: b, row, col })
      return ''
    }
    const button = b & 3
    const type: MouseEventType = final === 'm' ? 'release' : b & MOTION ? 'drag' : 'press'
    events.push({ type, button, row, col })
    return ''
  })
  return { events, rest }
}

export function extractWheelEvents(input: string): { wheel: ('up' | 'down')[]; rest: string } {
  const { events, rest } = parseMouseEvents(input)
  const wheel = events.flatMap((e) => (e.type === 'wheel-up' ? ['up' as const] : e.type === 'wheel-down' ? ['down' as const] : []))
  return { wheel, rest }
}
