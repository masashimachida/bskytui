import { describe, expect, it } from 'vitest'
import { ownPostItem, prepareNewItems, prepareOlderPage, toChronological } from './stream-merge.js'
import type { PostSummary, TimelineItem } from '../api/types.js'

function post(uri: string, extra: Partial<PostSummary> = {}): PostSummary {
  return {
    uri,
    cid: `cid-${uri}`,
    author: { did: 'did:plc:a', handle: 'a.bsky.social' },
    text: '',
    createdAt: '2026-08-01T00:00:00.000Z',
    images: [],
    hasVideo: false,
    replyCount: 0,
    repostCount: 0,
    likeCount: 0,
    ...extra,
  }
}
const item = (uri: string, sliceKey = uri, rootUri = uri): TimelineItem => ({ post: post(uri), sliceKey, rootUri })
const uris = (items: TimelineItem[]) => items.map((it) => it.post.uri)

describe('toChronological', () => {
  it('スライスの順だけ反転し、スライス内(root→本体)の順は保つ', () => {
    const input = [item('C'), item('A', 'B', 'A'), item('B', 'B', 'A')]
    expect(uris(toChronological(input))).toEqual(['A', 'B', 'C'])
  })
})

describe('prepareOlderPage', () => {
  it('スレッド単位の重複排除をしてから時系列化する', () => {
    const seen = new Set<string>()
    const roots = new Set<string>()
    const page = [item('X', 'X', 'R'), item('Y', 'Y', 'R'), item('Z')]
    expect(uris(prepareOlderPage(page, seen, roots))).toEqual(['Z', 'X'])
    expect(roots.has('R')).toBe(true)
  })
})

describe('prepareNewItems', () => {
  const repost = (uri: string, by: string): TimelineItem => ({
    post: post(uri),
    repostedBy: { did: by, handle: `${by}.bsky.social` },
    sliceKey: `${uri}#repost-${by}`,
    rootUri: uri,
  })

  it('既出の投稿でも、誰かの新しいリポストなら出す', () => {
    const seen = new Set(['P'])
    const page = [repost('P', 'did:b'), item('P')]
    const result = prepareNewItems(page, seen, new Set(['P']))
    expect(result.map((it) => it.repostedBy?.did)).toEqual(['did:b'])
  })

  it('同じ人による同じリポストは二度出さない', () => {
    const seen = new Set(['P'])
    expect(prepareNewItems([repost('P', 'did:b')], seen, new Set())).toHaveLength(1)
    expect(prepareNewItems([repost('P', 'did:b')], seen, new Set())).toHaveLength(0)
  })

  it('既出スレッドへの新しい返信は、既出の文脈(root)も剥がさず丸ごと返す', () => {
    const seen = new Set(['R', 'A'])
    const page = [item('R', 'X', 'R'), item('X', 'X', 'R'), item('A')]
    expect(uris(prepareNewItems(page, seen, new Set(['A'])))).toEqual(['R', 'X'])
  })

  it('スライス本体が既出ならそのスライスは返さない', () => {
    const seen = new Set(['R', 'X'])
    const page = [item('R', 'X', 'R'), item('X', 'X', 'R')]
    expect(prepareNewItems(page, seen, new Set())).toEqual([])
  })

  it('表示済みスライスより下の未読アイテムは返さない', () => {
    const seen = new Set(['a', 'b'])
    const page = [item('n'), item('a'), item('b'), item('z')]
    expect(uris(prepareNewItems(page, seen, new Set(['a', 'b'])))).toEqual(['n'])
  })

  it('複数の新着は古い順に並べて返す', () => {
    const page = [item('n2'), item('n1'), item('a')]
    expect(uris(prepareNewItems(page, new Set(['a']), new Set(['a'])))).toEqual(['n1', 'n2'])
  })

  it('即時挿入済みの自分の投稿がページに来ても返さない', () => {
    const seen = new Set(['a'])
    ownPostItem(post('mine'), seen)
    const page = [item('mine'), item('a')]
    expect(prepareNewItems(page, seen, new Set(['a']))).toEqual([])
  })

  it('返したアイテムのuriをseenUrisに登録する', () => {
    const seen = new Set<string>()
    prepareNewItems([item('n')], seen, new Set())
    expect(seen.has('n')).toBe(true)
  })
})

describe('ownPostItem', () => {
  it('返信ならrootUriはreplyRefのroot、seenUrisにも登録する', () => {
    const seen = new Set<string>()
    const it1 = ownPostItem(
      post('mine', { replyRef: { root: { uri: 'R', cid: 'c' }, parent: { uri: 'P', cid: 'c' } } }),
      seen,
      'bob.bsky.social',
    )
    expect(it1).toMatchObject({ sliceKey: 'mine', rootUri: 'R', replyToHandle: 'bob.bsky.social' })
    expect(seen.has('mine')).toBe(true)
  })
})
