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
    const text = 'x.co\x1bm/a link'
    const facets = [{ index: { byteStart: 0, byteEnd: 8 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://x.com/a' }] }]
    expect(extractLinks(text, facets)).toEqual([{ text: 'x.com/a', uri: 'https://x.com/a' }])
  })

  it('リンク先に紛れ込ませた制御文字(端末への命令)は、URLの正規化でエスケープされる', () => {
    const text = 'x.com/a...'
    const [link] = extractLinks(text, [linkFacet(text, text, 'https://x.com/a\x1b]52;c;QUJD\x1b\\b')])
    expect(link.uri).not.toMatch(/[\x00-\x1f\x7f]/)
    expect(link.uri.startsWith('https://x.com/a')).toBe(true)
  })

  it('表示の文字列がリンク先のドメインで始まらないもの(偽装の恐れ)は使わない', () => {
    const cases: [string, string][] = [
      ['a.com', 'https://evil.example/'],
      ['こちら', 'https://x.com/'],
      ['a.com.evil.example/x', 'https://a.com/'],
    ]
    for (const [shown, uri] of cases) expect(extractLinks(shown, [linkFacet(shown, shown, uri)])).toEqual([])
  })

  it('www.の有無やスキームの有無は問わない', () => {
    const cases: [string, string][] = [
      ['example.com/abc...', 'https://www.example.com/abcdef'],
      ['www.example.com/abc...', 'https://www.example.com/abcdef'],
      ['https://example.com/abc', 'https://example.com/abc'],
      ['Example.COM', 'https://example.com/'],
    ]
    for (const [shown, uri] of cases) expect(extractLinks(shown, [linkFacet(shown, shown, uri)])).toHaveLength(1)
  })
})
