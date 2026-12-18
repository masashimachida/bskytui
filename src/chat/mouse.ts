// behavior.mouseScroll: true のときだけ使うマウスレポーティング(ボタンを押していない移動も報告する1003 + SGR拡張形式)。
// 移動はリンクの上に来たら下線を引くのに使う。
// 有効にすると端末の通常のドラッグ選択・リンクのクリックが効かなくなるため、選択とリンクはアプリ側で扱う(mouse-selection.ts)。
export const ENABLE_MOUSE = '\x1b[?1003h\x1b[?1006h'
export const DISABLE_MOUSE = '\x1b[?1003l\x1b[?1006l'

// SGR形式: ESC [ < b ; x ; y (M|m)。InkのuseInputにはESCが剥がされて届くことがあるため両方受理する。
const SGR_MOUSE = /\x1b?\[<(\d+);(\d+);(\d+)([Mm])/g
const WHEEL = 64
const WHEEL_UP = 64
const WHEEL_DOWN = 65
// 戻る・進むなどの追加ボタン
const EXTRA_BUTTONS = 128
const MOTION = 32
// 移動の報告で、どのボタンも押していないことを示す番号
const NO_BUTTON = 3
// Shift=4 Alt=8 Ctrl=16
const MODIFIERS = 4 | 8 | 16

// move: ボタンを押さずに動かした。drag: ボタンを押したまま動かした
export type MouseEventType = 'press' | 'drag' | 'move' | 'release' | 'wheel-up' | 'wheel-down'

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
    const type: MouseEventType = final === 'm' ? 'release' : b & MOTION ? (button === NO_BUTTON ? 'move' : 'drag') : 'press'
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
