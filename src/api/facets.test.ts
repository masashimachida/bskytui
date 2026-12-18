import { describe, expect, it } from 'vitest'
import { extractLinks } from './facets.js'

const bytes = (s: string) => new TextEncoder().encode(s).length
function linkFacet(text: string, part: string, uri: string) {
  const start = bytes(text.slice(0, text.indexOf(part)))
  return { index: { byteStart: start, byteEnd: start + bytes(part) }, features: [{ $type: 'app.bsky.richtext.facet#link', uri }] }
}

describe('extractLinks', () => {
  it('UTF-8のバイト位置から、表示されている文字列とURLの組を取り出す', () => {
    const text = '見てね example.com/abc... です'
    expect(extractLinks(text, [linkFacet(text, 'example.com/abc...', 'https://example.com/abcdef')])).toEqual([
      { text: 'example.com/abc...', uri: 'https://example.com/abcdef' },
    ])
  })

  it('リンク以外(メンション・ハッシュタグ)は無視する', () => {
    const text = '@alice #tag'
    const facets = [
      { index: { byteStart: 0, byteEnd: 6 }, features: [{ $type: 'app.bsky.richtext.facet#mention', did: 'did:plc:a' }] },
      { index: { byteStart: 7, byteEnd: 11 }, features: [{ $type: 'app.bsky.richtext.facet#tag', tag: 'tag' }] },
    ]
    expect(extractLinks(text, facets)).toEqual([])
  })

  it('http(s)以外のURLは使わない', () => {
    const text = 'click me'
    expect(extractLinks(text, [linkFacet(text, 'click', 'javascript:alert(1)')])).toEqual([])
  })

  it('範囲がおかしいもの・facetがないものは無視する', () => {
    expect(extractLinks('abc', [{ index: { byteStart: 5, byteEnd: 2 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://x' }] }])).toEqual([])
    expect(extractLinks('abc', undefined)).toEqual([])
    expect(extractLinks('abc', [null, { index: 'x' }])).toEqual([])
  })

  it('表示する本文と同じく制御文字を取り除く', () => {
    const text = 'a\x1bb link'
    const facets = [{ index: { byteStart: 0, byteEnd: 3 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://x.com/' }] }]
    expect(extractLinks(text, facets)).toEqual([{ text: 'ab', uri: 'https://x.com/' }])
  })
})
