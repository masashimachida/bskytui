import { describe, expect, it } from 'vitest'
import { toPostSummary } from './format.js'

const author = { did: 'did:plc:abc', handle: 'alice.bsky.social' }
const text = 'see example.com/abc...'
const facets = [{ index: { byteStart: 4, byteEnd: 22 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://example.com/abcdef' }] }]
const link = { text: 'example.com/abc...', uri: 'https://example.com/abcdef' }

function post(extra: object) {
  return { uri: 'at://did:plc:abc/app.bsky.feed.post/1', cid: 'c', author, record: { text: 'hi', createdAt: '2026-08-01T00:00:00.000Z' }, ...extra } as never
}

describe('toPostSummary の本文リンク', () => {
  it('本文のfacetからリンクを取り出す', () => {
    expect(toPostSummary(post({ record: { text, facets, createdAt: '2026-08-01T00:00:00.000Z' } })).links).toEqual([link])
  })

  it('リンクがなければlinksを付けない', () => {
    expect(toPostSummary(post({})).links).toBeUndefined()
  })

  it('引用元の本文のリンクも取り出す', () => {
    const quoted = post({
      embed: {
        $type: 'app.bsky.embed.record#view',
        record: { $type: 'app.bsky.embed.record#viewRecord', author, value: { text, facets, createdAt: '2026-08-01T00:00:00.000Z' } },
      },
    })
    const q = toPostSummary(quoted).quotedPost
    expect(q?.status === 'available' && q.links).toEqual([link])
  })
})
