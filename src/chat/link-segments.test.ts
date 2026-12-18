import { describe, expect, it } from 'vitest'
import { linkSegments } from './link-segments.js'

describe('linkSegments', () => {
  it('facetのリンクの文字を、リンクとして切り分ける', () => {
    expect(linkSegments('見て example.com/abc... です', [{ text: 'example.com/abc...' }])).toEqual([
      { text: '見て ', link: false },
      { text: 'example.com/abc...', link: true },
      { text: ' です', link: false },
    ])
  })

  it('本文にそのまま書かれたhttp(s)のURLもリンクにする(末尾の句読点は含めない)', () => {
    expect(linkSegments('(https://x.com/a). ok')).toEqual([
      { text: '(', link: false },
      { text: 'https://x.com/a', link: true },
      { text: '). ok', link: false },
    ])
  })

  it('同じ文字のリンクが複数あれば、前から順に当てる', () => {
    expect(linkSegments('a.com と a.com', [{ text: 'a.com' }, { text: 'a.com' }]).filter((s) => s.link)).toHaveLength(2)
  })

  it('facetの文字がURLを含んでいても二重にしない', () => {
    expect(linkSegments('https://x.com/a', [{ text: 'https://x.com/a' }])).toEqual([{ text: 'https://x.com/a', link: true }])
  })

  it('リンクがなければ全体を1つ', () => {
    expect(linkSegments('plain')).toEqual([{ text: 'plain', link: false }])
    expect(linkSegments('')).toEqual([])
  })
})
