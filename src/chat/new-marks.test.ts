import { describe, expect, it } from 'vitest'
import { addNew, clearMark, dividerIndex } from './new-marks.js'

describe('new-marks', () => {
  it('自動更新で足された件数を表示ごとに積み上げる', () => {
    let marks = addNew({}, 'timeline', 3)
    marks = addNew(marks, 'timeline', 2)
    marks = addNew(marks, 'notifications', 1)
    expect(marks).toEqual({ timeline: 5, notifications: 1 })
  })

  it('送信したらその表示の印だけ消す', () => {
    expect(clearMark({ timeline: 5, notifications: 1 }, 'timeline')).toEqual({ notifications: 1 })
  })

  it('印のない表示を消しても同じオブジェクトを返す(無駄な再描画をしない)', () => {
    const marks = { timeline: 5 }
    expect(clearMark(marks, 'notifications')).toBe(marks)
  })

  it('区切り線は末尾から新着件数ぶん手前の位置に引く', () => {
    expect(dividerIndex(10, 3)).toBe(7)
    expect(dividerIndex(10, 0)).toBeUndefined()
    expect(dividerIndex(10, undefined)).toBeUndefined()
  })

  it('新着件数が全件以上なら先頭に引く', () => {
    expect(dividerIndex(2, 5)).toBe(0)
  })
})
