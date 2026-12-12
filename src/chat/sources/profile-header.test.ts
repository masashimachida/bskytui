import { describe, expect, it } from 'vitest'
import { profileHeaderLines } from './useProfileSource.js'

describe('profileHeaderLines', () => {
  it('名前・ID・説明・数・状態を並べる', () => {
    const lines = profileHeaderLines(
      {
        author: { did: 'did:plc:x', handle: 'x.bsky.social', displayName: 'エックス' },
        description: '一行目\n二行目',
        followersCount: 1,
        followsCount: 2,
        postsCount: 3,
        followingUri: 'at://f',
        muted: true,
      },
      'kna',
    )
    expect(lines).toEqual([
      'エックス @x.bsky.social  kna',
      '一行目',
      '二行目',
      'フォロー 2  フォロワー 1  投稿 3  [フォロー中 / ミュート中]',
      '/follow /mute /block で切り替え',
    ])
  })
})
