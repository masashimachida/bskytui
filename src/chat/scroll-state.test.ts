import { describe, expect, it } from 'vitest'
import { initialScrollState, isAtTop, pageStep, scrollReducer } from './scroll-state.js'

describe('scrollReducer', () => {
  it('初期状態は最下部・新着0', () => {
    expect(initialScrollState).toEqual({ offset: 0, unseenBelow: 0 })
  })

  it('page-upはoffsetをstep増やし、total-1で止まる', () => {
    expect(scrollReducer(initialScrollState, { type: 'page-up', step: 5, total: 20 }).offset).toBe(5)
    expect(scrollReducer({ offset: 18, unseenBelow: 0 }, { type: 'page-up', step: 5, total: 20 }).offset).toBe(19)
  })

  it('page-downはoffsetをstep減らし、0で止まる', () => {
    expect(scrollReducer({ offset: 8, unseenBelow: 2 }, { type: 'page-down', step: 5 })).toEqual({ offset: 3, unseenBelow: 2 })
  })

  it('page-downで最下部に戻ったら新着数を0にする', () => {
    expect(scrollReducer({ offset: 3, unseenBelow: 2 }, { type: 'page-down', step: 5 })).toEqual({ offset: 0, unseenBelow: 0 })
  })

  it('スクロール中に新着が来たら位置を保ち(offsetを増やし)、新着数を加算する', () => {
    expect(scrollReducer({ offset: 4, unseenBelow: 1 }, { type: 'appended', count: 3 })).toEqual({ offset: 7, unseenBelow: 4 })
  })

  it('最下部を見ているときの新着は追従する(状態は変わらない)', () => {
    expect(scrollReducer(initialScrollState, { type: 'appended', count: 3 })).toEqual(initialScrollState)
  })

  it('resetで初期状態に戻る', () => {
    expect(scrollReducer({ offset: 4, unseenBelow: 1 }, { type: 'reset' })).toEqual(initialScrollState)
  })
})

describe('isAtTop', () => {
  it('隠れている下側+表示中の件数が全件以上なら最上部', () => {
    expect(isAtTop({ offset: 5, unseenBelow: 0 }, 20, 15)).toBe(true)
    expect(isAtTop({ offset: 4, unseenBelow: 0 }, 20, 15)).toBe(false)
  })
})

describe('pageStep', () => {
  it('PageUp/PageDownで動かす件数は、画面に見えている件数の半分', () => {
    expect(pageStep(8)).toBe(4)
    expect(pageStep(7)).toBe(3)
  })

  it('見えている件数が少なくても1件は動かす', () => {
    expect(pageStep(1)).toBe(1)
    expect(pageStep(0)).toBe(1)
  })
})
