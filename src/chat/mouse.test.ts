import { describe, expect, it } from 'vitest'
import { DISABLE_MOUSE, ENABLE_MOUSE, extractWheelEvents, parseMouseEvents } from './mouse.js'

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

  it('有効化・無効化シーケンス(ボタンを押していない移動も受け取る1003)', () => {
    expect(ENABLE_MOUSE).toBe('\x1b[?1003h\x1b[?1006h')
    expect(DISABLE_MOUSE).toBe('\x1b[?1003l\x1b[?1006l')
  })
})

describe('parseMouseEvents', () => {
  it('左ボタンの押下・ドラッグ・離すを、0始まりの行・列で返す', () => {
    expect(parseMouseEvents('\x1b[<0;3;4M[<32;5;4M[<0;6;4m')).toEqual({
      events: [
        { type: 'press', button: 0, row: 3, col: 2 },
        { type: 'drag', button: 0, row: 3, col: 4 },
        { type: 'release', button: 0, row: 3, col: 5 },
      ],
      rest: '',
    })
  })

  it('ボタンを押していない移動(35)はmove', () => {
    expect(parseMouseEvents('[<35;5;2M').events).toEqual([{ type: 'move', button: 3, row: 1, col: 4 }])
  })

  it('ホイールは上下を区別する', () => {
    expect(parseMouseEvents('[<64;1;1M[<65;1;1M').events.map((e) => e.type)).toEqual(['wheel-up', 'wheel-down'])
  })

  it('修飾キー(Shift=4 Alt=8 Ctrl=16)を外してボタンを判定する', () => {
    expect(parseMouseEvents('[<16;2;2M').events).toEqual([{ type: 'press', button: 0, row: 1, col: 1 }])
  })

  it('右・中ボタンもボタン番号つきで返す', () => {
    expect(parseMouseEvents('[<2;1;1M').events).toEqual([{ type: 'press', button: 2, row: 0, col: 0 }])
  })

  it('横のホイール(66・67)と追加ボタン(128以上)は無視する(シーケンスは取り除く)', () => {
    expect(parseMouseEvents('[<66;1;1M[<67;1;1Ma[<128;1;1M[<129;1;1m')).toEqual({ events: [], rest: 'a' })
  })

  it('マウス以外の文字は残す', () => {
    expect(parseMouseEvents('a[<0;1;1Mb')).toEqual({ events: [{ type: 'press', button: 0, row: 0, col: 0 }], rest: 'ab' })
  })
})
