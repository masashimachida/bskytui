import { describe, expect, it } from 'vitest'
import { unreadNotice } from './unread-notice.js'

describe('unreadNotice', () => {
  it('未読が1件以上なら件数を知らせる', () => {
    expect(unreadNotice(3)).toBe('3件の通知があります (/notif で表示)')
  })

  it('未読がなければ何も出さない', () => {
    expect(unreadNotice(0)).toBeUndefined()
  })
})
