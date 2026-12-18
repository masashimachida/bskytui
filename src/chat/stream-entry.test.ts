import { describe, expect, it } from 'vitest'
import { entryLinks, imageLabel, visiblePostUris } from './stream-entry.js'
import type { StreamEntry } from './stream-entry.js'
import type { PostSummary } from '../api/types.js'

const base: PostSummary = {
  uri: 'at://p/a',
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
const img = { thumbUrl: 't', fullsizeUrl: 'f', alt: '' }

describe('imageLabel', () => {
  it('画像も動画もなければundefined', () => {
    expect(imageLabel(base)).toBeUndefined()
  })
  it('画像N枚', () => {
    expect(imageLabel({ ...base, images: [img, img] })).toBe('[画像2枚]')
  })
  it('動画', () => {
    expect(imageLabel({ ...base, hasVideo: true })).toBe('[動画]')
  })
})

describe('visiblePostUris', () => {
  const postEntry = (uri: string): StreamEntry => ({ kind: 'post', key: uri, item: { post: { ...base, uri }, sliceKey: uri, rootUri: uri } })
  const notifEntry = (uri: string | undefined): StreamEntry => ({
    kind: 'notification',
    key: `n-${uri}`,
    item: { subjectPost: uri ? { ...base, uri } : undefined } as never,
  })
  const entries = ['a', 'b', 'c', 'd', 'e'].map(postEntry)

  it('下端から隠れている件数(offset)と見えている件数から、画面に見えている投稿のuriを返す', () => {
    expect(visiblePostUris(entries, 0, 2)).toEqual(['d', 'e'])
    expect(visiblePostUris(entries, 1, 2)).toEqual(['c', 'd'])
  })

  it('見えている件数が全体より多くても先頭で止まる', () => {
    expect(visiblePostUris(entries, 0, 10)).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('通知は対象の投稿を返し、投稿のない通知(フォロー等)は飛ばす。同じ投稿は1回だけ', () => {
    expect(visiblePostUris([notifEntry('x'), notifEntry(undefined), notifEntry('x'), postEntry('y')], 0, 4)).toEqual(['x', 'y'])
  })
})

describe('entryLinks', () => {
  it('投稿・引用元・通知の対象投稿の本文リンクを集める', () => {
    const a = { text: 'a.com/x...', uri: 'https://a.com/xyz' }
    const b = { text: 'b.com', uri: 'https://b.com/' }
    const c = { text: 'c.com', uri: 'https://c.com/' }
    const entries: StreamEntry[] = [
      {
        kind: 'post',
        key: 'p',
        item: {
          post: { ...base, links: [a], quotedPost: { status: 'available', author: base.author, text: '', createdAt: base.createdAt, links: [b] } },
          sliceKey: 'p',
          rootUri: 'p',
        },
      },
      { kind: 'notification', key: 'n', item: { subjectPost: { ...base, links: [c] } } as never },
      { kind: 'info', key: 'i', lines: [] },
    ]
    expect(entryLinks(entries)).toEqual([a, b, c])
  })
})
