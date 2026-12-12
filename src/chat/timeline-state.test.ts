import { describe, expect, it } from 'vitest'
import { createTimelineState, mergeOlderPage, mergePolledPage } from './timeline-state.js'
import type { PostSummary, TimelineItem } from '../api/types.js'

function post(uri: string): PostSummary {
  return {
    uri,
    cid: 'c',
    author: { did: 'did:plc:a', handle: 'a' },
    text: '',
    createdAt: '2026-08-01T00:00:00.000Z',
    images: [],
    hasVideo: false,
    replyCount: 0,
    repostCount: 0,
    likeCount: 0,
  }
}
const item = (uri: string, rootUri = uri): TimelineItem => ({ post: post(uri), sliceKey: uri, rootUri })
const uris = (items: TimelineItem[]) => items.map((it) => it.post.uri)

describe('mergeOlderPage', () => {
  it('古い順にして先頭に足し、次のカーソルを覚える', () => {
    const s = createTimelineState()
    const r = mergeOlderPage(s, [], { items: [item('b'), item('a')], cursor: 'c1' }, true)
    expect(uris(r.items)).toEqual(['a', 'b'])
    expect(s.cursor).toBe('c1')
    expect(s.exhausted).toBe(false)
  })

  it('空ページ、またはカーソルが進まなければ終端とみなす(C1)', () => {
    const s = createTimelineState()
    mergeOlderPage(s, [], { items: [item('a')], cursor: 'c1' }, true)
    mergeOlderPage(s, [], { items: [], cursor: 'c2' }, true)
    expect(s.exhausted).toBe(true)
    const s2 = createTimelineState()
    mergeOlderPage(s2, [], { items: [item('a')], cursor: 'c1' }, true)
    mergeOlderPage(s2, [], { items: [item('b')], cursor: 'c1' }, true)
    expect(s2.exhausted).toBe(true)
    const s3 = createTimelineState()
    mergeOlderPage(s3, [], { items: [item('a')], cursor: undefined }, true)
    expect(s3.exhausted).toBe(true)
  })

  it('新しいアイテムがなければitemsは同じ配列を返す(無駄な再描画をしない)', () => {
    const s = createTimelineState()
    const prev = mergeOlderPage(s, [], { items: [item('a')], cursor: 'c1' }, true).items
    const r = mergeOlderPage(s, prev, { items: [item('a')], cursor: 'c2' }, true)
    expect(r.items).toBe(prev)
  })
})

describe('mergePolledPage', () => {
  it('スレッド単位の重複排除で捨てたスライスは、上が消えても新着として出ない(I5)', () => {
    const s = createTimelineState()
    // 初回ページ: S1とS2は同じスレッドR。S2は捨てられる
    const { items } = mergeOlderPage(s, [], { items: [item('s1', 'R'), item('s2', 'R'), item('z')], cursor: 'c1' }, true)
    expect(uris(items)).toEqual(['z', 's1'])
    // S1が削除され、次のポーリングでは S2 が先頭に来る
    const appended = mergePolledPage(s, items.filter((it) => it.post.uri !== 's1'), { items: [item('s2', 'R'), item('z')] })
    expect(appended).toEqual([])
  })

  it('本当の新着は返す', () => {
    const s = createTimelineState()
    const { items } = mergeOlderPage(s, [], { items: [item('a')], cursor: 'c1' }, true)
    expect(uris(mergePolledPage(s, items, { items: [item('n'), item('a')] }))).toEqual(['n'])
  })
})
