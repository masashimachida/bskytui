import { describe, expect, it } from 'vitest'
import { fitFromBottom, imagesShownFrom } from './fit.js'

describe('fitFromBottom', () => {
  it('下から積んで収まる件数を返す', () => {
    expect(fitFromBottom([3, 4, 5], 10)).toEqual({ count: 2, tallBottom: false })
  })

  it('最下部の1件だけで画面を超える場合も1件と数え、tallBottomを立てる(I4)', () => {
    expect(fitFromBottom([3, 20], 10)).toEqual({ count: 1, tallBottom: true })
  })

  it('空なら0', () => {
    expect(fitFromBottom([], 10)).toEqual({ count: 0, tallBottom: false })
  })
})

describe('imagesShownFrom', () => {
  it('画面に全体が収まっている下側のエントリだけ画像を出す(この位置以降)', () => {
    expect(imagesShownFrom([3, 4, 5], 10)).toBe(1)
  })

  it('最下部の1件が画面より高いときは、どれにも画像を出さない', () => {
    expect(imagesShownFrom([3, 20], 10)).toBe(2)
  })

  it('空なら0', () => {
    expect(imagesShownFrom([], 10)).toBe(0)
  })
})
