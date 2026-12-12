import { describe, expect, it } from 'vitest'
import { initialNavState, navReducer, currentScroll, currentView } from './nav-state.js'

describe('navReducer', () => {
  it('初期はタイムライン・最下部', () => {
    expect(currentView(initialNavState)).toEqual({ name: 'timeline' })
    expect(currentScroll(initialNavState)).toEqual({ offset: 0, unseenBelow: 0 })
  })

  it('/backで戻ると、戻り先のスクロール位置と新着数が復元される(I3)', () => {
    let s = navReducer(initialNavState, { type: 'scroll', action: { type: 'page-up', step: 5, total: 50 } })
    s = navReducer(s, { type: 'scroll', action: { type: 'appended', count: 2 } })
    s = navReducer(s, { type: 'push', view: { name: 'thread', uri: 'at://p/a' } })
    expect(currentScroll(s)).toEqual({ offset: 0, unseenBelow: 0 })
    s = navReducer(s, { type: 'back' })
    expect(currentView(s)).toEqual({ name: 'timeline' })
    expect(currentScroll(s)).toEqual({ offset: 7, unseenBelow: 2 })
  })

  it('resetは最下部から始める', () => {
    let s = navReducer(initialNavState, { type: 'scroll', action: { type: 'page-up', step: 5, total: 50 } })
    s = navReducer(s, { type: 'reset', view: { name: 'notifications' } })
    expect(s.stack).toHaveLength(1)
    expect(currentScroll(s)).toEqual({ offset: 0, unseenBelow: 0 })
  })

  it('スタックが1つならbackは何もしない', () => {
    expect(navReducer(initialNavState, { type: 'back' })).toBe(initialNavState)
  })

  it('appendedToは指定した表示が今の表示のときだけスクロールに反映する', () => {
    let s = navReducer(initialNavState, { type: 'scroll', action: { type: 'page-up', step: 5, total: 50 } })
    s = navReducer(s, { type: 'appended-to', viewKey: 'notifications', count: 3 })
    expect(currentScroll(s)).toEqual({ offset: 5, unseenBelow: 0 })
    s = navReducer(s, { type: 'appended-to', viewKey: 'timeline', count: 3 })
    expect(currentScroll(s)).toEqual({ offset: 8, unseenBelow: 3 })
  })
})
