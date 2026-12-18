import { describe, expect, it } from 'vitest'
import { ScreenMirror, withUnpooledBuffers } from './screen-mirror.js'
import { selectedText } from './selection.js'

async function mirrorOf(text: string, cols = 20, rows = 4) {
  const m = new ScreenMirror(cols, rows)
  m.write(text)
  await m.whenIdle()
  return m
}

describe('withUnpooledBuffers', () => {
  it('中では小さいBufferもプールの途中に置かれず、終われば元のプールの大きさに戻す', () => {
    Buffer.from('x'.repeat(100))
    expect(Buffer.from('QUJD', 'base64').byteOffset).toBeGreaterThan(0)
    const saved = Buffer.poolSize
    const offset = withUnpooledBuffers(() => Buffer.from('QUJD', 'base64').byteOffset)
    expect(offset).toBe(0)
    expect(Buffer.poolSize).toBe(saved)
  })

  it('中で例外が起きてもプールの大きさを戻す', () => {
    const saved = Buffer.poolSize
    expect(() => withUnpooledBuffers(() => { throw new Error('boom') })).toThrow('boom')
    expect(Buffer.poolSize).toBe(saved)
  })
})

describe('ScreenMirror', () => {
  it('書き出された文字をマス目として読める(全角・絵文字は2マス)', async () => {
    const m = await mirrorOf('あ😀x\r\nabc')
    expect([0, 1, 2, 3, 4].map((c) => m.cell(0, c))).toEqual([
      { chars: 'あ', width: 2 },
      { chars: '', width: 0 },
      { chars: '😀', width: 2 },
      { chars: '', width: 0 },
      { chars: 'x', width: 1 },
    ])
    expect(selectedText(m, [{ row: 1, from: 0, to: 19 }])).toBe('abc')
  })

  it('異体字セレクタ・肌の色・ZWJの絵文字もInkと同じ幅で数え、下の行がずれない', async () => {
    const m = await mirrorOf('👍🏽abcdefgh\n❤️👨‍👩‍👧x\nNEXT', 10)
    expect(selectedText(m, [{ row: 0, from: 0, to: 9 }])).toBe('👍🏽abcdefgh')
    expect(selectedText(m, [{ row: 1, from: 0, to: 9 }])).toBe('❤️👨‍👩‍👧x')
    expect(selectedText(m, [{ row: 2, from: 0, to: 9 }])).toBe('NEXT')
  })

  it('\\n だけの改行でも行頭に戻る(実際の端末と同じ)', async () => {
    const m = await mirrorOf('ab\ncd')
    expect(selectedText(m, [{ row: 1, from: 0, to: 19 }])).toBe('cd')
  })

  it('画像(kitty方式・iTerm2方式)のシーケンスはマス目に文字を残さない', async () => {
    const m = await mirrorOf('a\x1b_Ga=T,f=100;QUJD\x1b\\b\x1b]1337;File=inline=1:QUJD\x07c')
    expect(selectedText(m, [{ row: 0, from: 0, to: 19 }])).toBe('abc')
  })

  it('反転表示は元の色を保ったまま反転を足し、戻すときは反転を外す', async () => {
    const m = await mirrorOf('\x1b[31mab\x1b[0m')
    expect(m.paint([{ row: 0, from: 0, to: 1 }], () => ({ inverse: true }))).toBe('\x1b7\x1b[1;1H\x1b[0;31;49;7ma\x1b[0;31;49;7mb\x1b[0m\x1b8')
    expect(m.paint([{ row: 0, from: 0, to: 1 }], () => ({}))).toBe('\x1b7\x1b[1;1H\x1b[0;31;49ma\x1b[0;31;49mb\x1b[0m\x1b8')
  })

  it('全角の右半分から始まる範囲は、文字の頭から描く', async () => {
    const m = await mirrorOf('あい')
    expect(m.paint([{ row: 0, from: 1, to: 2 }], () => ({ inverse: true }))).toBe('\x1b7\x1b[1;1H\x1b[0;39;49;7mあ\x1b[0;39;49;7mい\x1b[0m\x1b8')
  })

  it('下線を重ねられ、マスごとに見た目を変えられる', async () => {
    const m = await mirrorOf('ab')
    expect(m.paint([{ row: 0, from: 0, to: 1 }], (_r, c) => (c === 0 ? { underline: true } : { inverse: true, underline: true }))).toBe(
      '\x1b7\x1b[1;1H\x1b[0;39;49;4ma\x1b[0;39;49;4;7mb\x1b[0m\x1b8',
    )
  })

  it('RGBと256色も描き直せる', async () => {
    const m = await mirrorOf('\x1b[38;2;255;165;0;48;5;100mz')
    expect(m.paint([{ row: 0, from: 0, to: 0 }], () => ({}))).toContain('\x1b[0;38;2;255;165;0;48;5;100mz')
  })
})
