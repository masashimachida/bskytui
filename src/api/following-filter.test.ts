import { describe, expect, it } from 'vitest'
import { showInFollowingFeed } from './format.js'

// 公式アプリ(bluesky-social/social-app src/lib/api/feed-manip.ts)のフォロー中タイムラインの
// removeOrphans + followedRepliesOnly と同じ判定になることを確かめる
const ME = 'did:plc:me'
const author = (did: string, following = false) => ({ did, handle: `${did}.test`, viewer: following ? { following: `at://${ME}/follow/${did}` } : {} })
const post = (uri: string, by: ReturnType<typeof author>, reply?: { root: string; parent: string }) => ({
  uri,
  cid: `c-${uri}`,
  author: by,
  record: { text: '', createdAt: '2026-12-01T00:00:00.000Z', ...(reply ? { reply: { root: { uri: reply.root, cid: 'c' }, parent: { uri: reply.parent, cid: 'c' } } } : {}) },
})
const followed = author('did:plc:f', true)
const followed2 = author('did:plc:g', true)
const stranger = author('did:plc:s')
const me = author(ME)

const replyItem = (by: ReturnType<typeof author>, parentBy: ReturnType<typeof author>, rootBy = parentBy, extra: object = {}) => ({
  post: post('at://r', by, { root: 'at://root', parent: 'at://p' }),
  reply: { root: post('at://root', rootBy), parent: post('at://p', parentBy) },
  ...extra,
})

describe('showInFollowingFeed', () => {
  it('返信でない投稿は出す', () => {
    expect(showInFollowingFeed({ post: post('at://a', followed) } as never, ME)).toBe(true)
  })

  it('フォローしている人どうしの返信は出す', () => {
    expect(showInFollowingFeed(replyItem(followed, followed2) as never, ME)).toBe(true)
  })

  it('フォローしている人が、フォローしていない人へ返信したものは出さない', () => {
    expect(showInFollowingFeed(replyItem(followed, stranger) as never, ME)).toBe(false)
  })

  it('自分への返信は出す', () => {
    expect(showInFollowingFeed(replyItem(followed, me) as never, ME)).toBe(true)
  })

  it('自分のスレッドへの続き(返信先も起点も本人)は出す', () => {
    expect(showInFollowingFeed(replyItem(followed, followed) as never, ME)).toBe(true)
  })

  it('返信先がフォロー外でも、スレッドの起点か返信先の返信先がフォロー中(または自分)なら出す', () => {
    expect(showInFollowingFeed(replyItem(followed, stranger, followed2) as never, ME)).toBe(true)
    expect(showInFollowingFeed(replyItem(followed, stranger, stranger, { reply: { root: post('at://root', stranger), parent: post('at://p', stranger), grandparentAuthor: me } }) as never, ME)).toBe(true)
  })

  it('誰かのリポストは、フォロー外への返信でも出す', () => {
    const item = replyItem(followed, stranger, stranger, { reason: { $type: 'app.bsky.feed.defs#reasonRepost', by: followed2 } })
    expect(showInFollowingFeed(item as never, ME)).toBe(true)
  })

  it('返信先が削除済み・ブロックで見えない返信は出さない(孤立した返信)', () => {
    const item = { post: post('at://r', followed, { root: 'at://root', parent: 'at://p' }), reply: { root: { $type: 'app.bsky.feed.defs#notFoundPost', uri: 'at://root' }, parent: { $type: 'app.bsky.feed.defs#notFoundPost', uri: 'at://p' } } }
    expect(showInFollowingFeed(item as never, ME)).toBe(false)
  })

  it('返信なのに返信先の情報が付いていないものは出さない', () => {
    expect(showInFollowingFeed({ post: post('at://r', followed, { root: 'at://root', parent: 'at://p' }) } as never, ME)).toBe(false)
  })

  it('フォローしていない人の返信は出さない', () => {
    expect(showInFollowingFeed(replyItem(stranger, followed) as never, ME)).toBe(false)
  })
})
