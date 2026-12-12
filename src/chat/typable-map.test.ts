import { describe, expect, it } from 'vitest'
import { createTypableMap, TYPABLE_ID_ALPHABET } from './typable-map.js'
import type { PostSummary } from '../api/types.js'

function post(uri: string, likeCount = 0): PostSummary {
  return {
    uri,
    cid: 'cid',
    author: { did: 'did:plc:a', handle: 'a.bsky.social' },
    text: '',
    createdAt: '2026-08-01T00:00:00.000Z',
    images: [],
    hasVideo: false,
    replyCount: 0,
    repostCount: 0,
    likeCount,
  }
}

describe('createTypableMap', () => {
  it('同じ投稿には同じIDを返し、resolveは最後に渡した値を返す', () => {
    const map = createTypableMap()
    const id1 = map.idFor({ kind: 'post', post: post('at://p/a', 0) })
    const id2 = map.idFor({ kind: 'post', post: post('at://p/a', 5) })
    expect(id2).toBe(id1)
    const resolved = map.resolve(id1)
    expect(resolved?.kind === 'post' && resolved.post.likeCount).toBe(5)
  })

  it('entriesは割り当て済みのIDと対象の種類を返す', () => {
    const map = createTypableMap()
    const id = map.idFor({ kind: 'post', post: post('at://p/a') })
    expect(map.entries()).toEqual([{ id, kind: 'post' }])
  })

  it('IDは紛らわしい文字を除いた英小文字3文字', () => {
    const map = createTypableMap()
    expect(map.idFor({ kind: 'post', post: post('at://p/a') })).toMatch(/^[abcdefghjkmnpqrstuvwxyz]{3}$/)
    expect(TYPABLE_ID_ALPHABET).toBe('abcdefghjkmnpqrstuvwxyz')
  })

  it('乱数が常に同じでも、別の対象には別のIDを割り当てる(3文字が尽きたら4文字)', () => {
    const map = createTypableMap(() => 0)
    const a = map.idFor({ kind: 'post', post: post('at://p/a') })
    const b = map.idFor({ kind: 'post', post: post('at://p/b') })
    expect(a).toBe('aaa')
    expect(b).not.toBe(a)
    expect(b).toHaveLength(4)
  })

  it('resolveは大文字小文字を区別しない。未知IDはundefined', () => {
    const map = createTypableMap()
    const id = map.idFor({ kind: 'post', post: post('at://p/a') })
    expect(map.resolve(id.toUpperCase())).toEqual(map.resolve(id))
    expect(map.resolve('zzzz')).toBeUndefined()
  })

  it('投稿とユーザーはキーが同じ文字列でも別の対象として扱う', () => {
    const map = createTypableMap()
    const p = map.idFor({ kind: 'post', post: post('same') })
    const u = map.idFor({ kind: 'user', author: { did: 'same', handle: 'h' } })
    expect(u).not.toBe(p)
    expect(map.resolve(u)?.kind).toBe('user')
  })

  it('フィードにもIDを振れる', () => {
    const map = createTypableMap()
    const feed = { uri: 'at://f/1', displayName: 'Discover', pinned: false, creatorHandle: 'bsky.app' }
    const id = map.idFor({ kind: 'feed', feed })
    expect(map.resolve(id)).toEqual({ kind: 'feed', feed })
  })
})
