import { describe, expect, it } from 'vitest'
import { statusClearDelay, STATUS_CLEAR_MS } from './status-timeout.js'

describe('statusClearDelay', () => {
  it('成功のメッセージは一定時間で消す', () => {
    expect(statusClearDelay({ text: '投稿しました', error: false })).toBe(STATUS_CLEAR_MS)
    expect(STATUS_CLEAR_MS).toBe(10_000)
  })

  it('エラーは読んで対処できるよう、自動では消さない', () => {
    expect(statusClearDelay({ text: '投稿に失敗しました', error: true })).toBeUndefined()
  })

  it('メッセージがなければ何もしない', () => {
    expect(statusClearDelay(null)).toBeUndefined()
  })
})
