// behavior.mouseScroll: true のときだけ使うマウスレポーティング(X11ボタン報告 + SGR拡張形式)。
// 有効にすると多くの端末で通常のドラッグ選択ができなくなるため、既定では使わない。
export const ENABLE_MOUSE = '\x1b[?1000h\x1b[?1006h'
export const DISABLE_MOUSE = '\x1b[?1000l\x1b[?1006l'

// SGR形式: ESC [ < b ; x ; y (M|m)。InkのuseInputにはESCが剥がされて届くことがあるため両方受理する。
const SGR_MOUSE = /\x1b?\[<(\d+);\d+;\d+[Mm]/g
const WHEEL_UP = 64
const WHEEL_DOWN = 65

export function extractWheelEvents(input: string): { wheel: ('up' | 'down')[]; rest: string } {
  const wheel: ('up' | 'down')[] = []
  const rest = input.replace(SGR_MOUSE, (_m, button: string) => {
    const b = Number(button)
    if (b === WHEEL_UP) wheel.push('up')
    else if (b === WHEEL_DOWN) wheel.push('down')
    return ''
  })
  return { wheel, rest }
}
