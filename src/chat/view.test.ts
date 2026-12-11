import { describe, expect, it } from 'vitest'
import { viewLabel } from './view.js'

describe('viewLabel', () => {
  it('各表示の帯ラベル', () => {
    expect(viewLabel({ name: 'timeline' })).toBe('タイムライン')
    expect(viewLabel({ name: 'notifications' })).toBe('通知')
    expect(viewLabel({ name: 'feed', uri: 'at://f/1', displayName: 'Discover' })).toBe('Discover')
    expect(viewLabel({ name: 'thread', uri: 'at://p/1' })).toBe('スレッド')
    expect(viewLabel({ name: 'profile', actor: 'alice.bsky.social' })).toBe('プロフィール')
  })
})
