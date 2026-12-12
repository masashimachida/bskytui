import { describe, expect, it } from 'vitest'
import { thumbLayout, thumbWidth } from './thumb-size.js'

describe('thumbWidth', () => {
  // セルは幅10px・高さ20px(高さ:幅 = 2:1)とする
  it('縦横比から、指定した行数にぴったり収まる列数を出す', () => {
    // 4行 = 80px の高さ。横長16:9なら幅 ≈ 142px = 14列
    expect(thumbWidth(4, { width: 16, height: 9 }, 10, 20)).toBe(14)
    // 正方形なら幅80px = 8列
    expect(thumbWidth(4, { width: 1, height: 1 }, 10, 20)).toBe(8)
  })

  it('縦長すぎ・横長すぎは最小・最大の列数に収める', () => {
    expect(thumbWidth(4, { width: 1, height: 10 }, 10, 20)).toBe(3)
    expect(thumbWidth(4, { width: 10, height: 1 }, 10, 20)).toBe(30)
  })

  it('縦横比が分からなければ既定の列数', () => {
    expect(thumbWidth(4, undefined, 10, 20)).toBe(10)
    expect(thumbWidth(4, { width: 0, height: 0 }, 10, 20)).toBe(10)
  })

  it('セルの大きさが分からなければ高さ:幅を2:1とみなす', () => {
    expect(thumbWidth(4, { width: 1, height: 1 }, 0, 0)).toBe(8)
  })
})

describe('thumbLayout', () => {
  const sq = { width: 1, height: 1 }
  const wide = { width: 16, height: 9 }

  it('収まるなら指定の最大行数のまま、各画像の列数を出す', () => {
    // 正方形: 4行 → 8列
    expect(thumbLayout([sq, sq], { maxRows: 4, maxCols: 30, availableCols: 100, cellWidth: 10, cellHeight: 20 })).toEqual({
      rows: 4,
      widths: [8, 8],
    })
  })

  it('横に並べると画面幅を超えるなら、全部そろえて行数を減らす', () => {
    // 16:9 を12行 → 43列。4枚+間隔3 = 175列 > 100。行数を減らして収める
    const r = thumbLayout([wide, wide, wide, wide], { maxRows: 12, maxCols: 100, availableCols: 100, cellWidth: 10, cellHeight: 20 })
    expect(r.widths.reduce((a, b) => a + b, 0) + 3).toBeLessThanOrEqual(100)
    expect(r.rows).toBeLessThan(12)
    expect(r.rows).toBeGreaterThanOrEqual(1)
  })

  it('1枚あたりの列数がmaxColsを超えるなら行数を減らす(10:1を4行だと80列 → 1行20列)', () => {
    expect(thumbLayout([{ width: 10, height: 1 }], { maxRows: 4, maxCols: 30, availableCols: 100, cellWidth: 10, cellHeight: 20 })).toEqual({
      rows: 1,
      widths: [20],
    })
  })

  it('横長で幅が上限を超えるなら、幅だけ切り詰めず行数を減らして縦横比を保つ', () => {
    // 画像表示(/img)の枠: 127列×58行、セル16×34。16:9を58行にすると219列必要
    const r = thumbLayout([wide], { maxRows: 58, maxCols: 127, availableCols: 127, cellWidth: 16, cellHeight: 34 })
    expect(r.widths[0]).toBeLessThanOrEqual(127)
    const shown = r.widths[0] / (r.rows * (34 / 16))
    expect(Math.abs(shown - 16 / 9)).toBeLessThan(0.05)
  })
})
