import { describe, expect, it } from 'vitest'
import { DISABLE_MOUSE, ENABLE_MOUSE, extractWheelEvents } from './mouse.js'

describe('extractWheelEvents', () => {
  it('ESC付きのSGRホイール上を抜き出す', () => {
    expect(extractWheelEvents('\x1b[<64;10;5M')).toEqual({ wheel: ['up'], rest: '' })
  })

  it('ESCが剥がされた形が連続していても全部抜き出す', () => {
    expect(extractWheelEvents('[<65;1;1M[<65;1;1M')).toEqual({ wheel: ['down', 'down'], rest: '' })
  })

  it('ホイール以外のマウスイベント(クリック・離す)は捨てる', () => {
    expect(extractWheelEvents('[<0;3;4M[<0;3;4m')).toEqual({ wheel: [], rest: '' })
  })

  it('普通の文字はそのまま残す', () => {
    expect(extractWheelEvents('abc')).toEqual({ wheel: [], rest: 'abc' })
  })

  it('有効化・無効化シーケンス', () => {
    expect(ENABLE_MOUSE).toBe('\x1b[?1000h\x1b[?1006h')
    expect(DISABLE_MOUSE).toBe('\x1b[?1000l\x1b[?1006l')
  })
})
