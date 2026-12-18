import { describe, expect, it } from 'vitest'
import stringWidth from 'string-width'
import { clickCount, lineRange, linkAt, linkRangeAt, rowSpans, selectedText, snapToCell, urlAt, urlRangeAt, wordRange } from './selection.js'
import type { Grid } from './selection.js'

// 文字列の配列から、端末のマス目と同じ並び(全角は2マス目が幅0の空セル)を作る
function grid(lines: string[], cols = 30): Grid {
  const rows = lines.map((line) => {
    const cells: { chars: string; width: number }[] = []
    for (const ch of line) {
      const w = stringWidth(ch)
      cells.push({ chars: ch, width: w })
      if (w === 2) cells.push({ chars: '', width: 0 })
    }
    while (cells.length < cols) cells.push({ chars: '', width: 1 })
    return cells
  })
  return { rows: rows.length, cols, cell: (r, c) => rows[r]?.[c] }
}

describe('rowSpans', () => {
  it('1行の中なら、その範囲だけ', () => {
    expect(rowSpans({ row: 2, col: 5 }, { row: 2, col: 1 }, 10)).toEqual([{ row: 2, from: 1, to: 5 }])
  })

  it('複数行なら、最初の行は行末まで・途中は全体・最後の行は行頭から', () => {
    expect(rowSpans({ row: 1, col: 3 }, { row: 3, col: 2 }, 10)).toEqual([
      { row: 1, from: 3, to: 9 },
      { row: 2, from: 0, to: 9 },
      { row: 3, from: 0, to: 2 },
    ])
  })

  it('下から上へドラッグしても同じ', () => {
    expect(rowSpans({ row: 3, col: 2 }, { row: 1, col: 3 }, 10)).toEqual(rowSpans({ row: 1, col: 3 }, { row: 3, col: 2 }, 10))
  })
})

describe('selectedText', () => {
  it('全角を含む範囲を取り出し、行末の空白は落とす', () => {
    const g = grid(['こんにちは world', 'second'])
    expect(selectedText(g, rowSpans({ row: 0, col: 2 }, { row: 1, col: 2 }, g.cols))).toBe('んにちは world\nsec')
  })
})

describe('snapToCell', () => {
  it('全角の右半分を指したら、その文字の頭へ寄せる', () => {
    const g = grid(['あい'])
    expect(snapToCell(g, { row: 0, col: 3 })).toEqual({ row: 0, col: 2 })
    expect(snapToCell(g, { row: 0, col: 2 })).toEqual({ row: 0, col: 2 })
  })
})

describe('wordRange', () => {
  it('空白で区切られたひとかたまりを選ぶ(URLやパスも1つ)', () => {
    const g = grid(['see https://a.b/c now'])
    expect(wordRange(g, { row: 0, col: 8 })).toEqual([{ row: 0, from: 4, to: 16 }])
  })

  it('空白の上ならなし', () => {
    expect(wordRange(grid(['a b']), { row: 0, col: 1 })).toBeUndefined()
  })
})

describe('lineRange', () => {
  it('行の文字のあるところだけ', () => {
    expect(lineRange(grid(['  abc  ']), 0)).toEqual([{ row: 0, from: 2, to: 4 }])
  })

  it('空行ならなし', () => {
    expect(lineRange(grid(['']), 0)).toBeUndefined()
  })
})

describe('urlAt', () => {
  it('クリックした位置のURLを返す', () => {
    const g = grid(['見て https://example.com/a?b=1 です'])
    expect(urlAt(g, { row: 0, col: 10 })).toBe('https://example.com/a?b=1')
  })

  it('URLの外ならなし', () => {
    expect(urlAt(grid(['見て https://example.com/a']), { row: 0, col: 0 })).toBeUndefined()
  })

  it('全角文字が直後に続いても、URLの部分だけ', () => {
    expect(urlAt(grid(['https://x.com/aです']), { row: 0, col: 3 })).toBe('https://x.com/a')
  })

  it('文末の句読点や閉じ括弧は含めない', () => {
    expect(urlAt(grid(['(https://x.com/a).']), { row: 0, col: 3 })).toBe('https://x.com/a')
  })

  it('折り返されたURLは、次の行の続きもつなげる(どちらの行をクリックしても)', () => {
    const g = grid(['  https://example.com/very', '  /long/path', '  next'], 26)
    expect(urlAt(g, { row: 0, col: 5 })).toBe('https://example.com/very/long/path')
    expect(urlAt(g, { row: 1, col: 4 })).toBe('https://example.com/very/long/path')
  })

  it('リンクカードの枠の中で折り返されたURLもつなげる(短いURLはつなげない)', () => {
    const g = grid(['╭──────────────────╮', '│ https://x.com/ab │', '│ /cd              │', '╰──────────────────╯'], 30)
    expect(urlAt(g, { row: 1, col: 4 })).toBe('https://x.com/ab/cd')
    const short = grid(['╭──────────────────╮', '│ https://x.com/   │', '│ /cd              │', '╰──────────────────╯'], 30)
    expect(urlAt(short, { row: 1, col: 4 })).toBe('https://x.com/')
  })

  it('行末で終わらないURLは、次の行とつなげない', () => {
    const g = grid(['  https://x.com/a  ', '  /b'], 30)
    expect(urlAt(g, { row: 0, col: 4 })).toBe('https://x.com/a')
  })

  it('枠のない行で、右端の1マス手前で終わるURLは次の行とつなげない(単語の折り返し)', () => {
    const g = grid(['see https://a.com/x', 'Thanks all'], 20)
    expect(urlAt(g, { row: 0, col: 6 })).toBe('https://a.com/x')
    expect(urlAt(g, { row: 1, col: 1 })).toBeUndefined()
  })

  it('絵文字の直後に続くURLも、先頭の文字から開ける', () => {
    const g = grid(['👉https://a.com/x'])
    expect(urlAt(g, { row: 0, col: 2 })).toBe('https://a.com/x')
    expect(urlAt(g, { row: 0, col: 0 })).toBeUndefined()
  })

  it('http(s)で始まらないものはURLとみなさない', () => {
    expect(urlAt(grid(['example.com/a']), { row: 0, col: 2 })).toBeUndefined()
  })
})

describe('linkAt', () => {
  const links = [{ text: 'example.com/abc...', uri: 'https://example.com/abcdef' }]

  it('本文中の縮められたリンクの文字をクリックしたら、本当のURLを返す', () => {
    const g = grid(['見てね example.com/abc... です'])
    expect(linkAt(g, { row: 0, col: 10 }, links)).toBe('https://example.com/abcdef')
  })

  it('リンクの文字の外ならなし', () => {
    const g = grid(['見てね example.com/abc... です'])
    expect(linkAt(g, { row: 0, col: 2 }, links)).toBeUndefined()
    expect(linkAt(g, { row: 0, col: 27 }, links)).toBeUndefined()
  })

  it('折り返されて2行にまたがるリンクも、どちらの行からでも探せる', () => {
    const g = grid(['とても長い文章の中の example.c', 'om/abc... です'], 30)
    expect(linkAt(g, { row: 0, col: 24 }, links)).toBe('https://example.com/abcdef')
    expect(linkAt(g, { row: 1, col: 2 }, links)).toBe('https://example.com/abcdef')
  })

  it('引用の枠の中でも探せる', () => {
    const g = grid(['╭────────────────────────────╮', '│ 見て example.com/abc...    │', '╰────────────────────────────╯'], 30)
    expect(linkAt(g, { row: 1, col: 10 }, links)).toBe('https://example.com/abcdef')
  })

  it('同じ場所に重なる候補があれば、長いほうを選ぶ', () => {
    const g = grid(['go example.com/abc... now'])
    const both = [{ text: 'example.com', uri: 'https://short/' }, ...links]
    expect(linkAt(g, { row: 0, col: 5 }, both)).toBe('https://example.com/abcdef')
  })
})

describe('urlRangeAt / linkRangeAt', () => {
  it('URLが画面上で占める範囲を、折り返しも含めて行ごとに返す', () => {
    const g = grid(['  https://example.com/very', '  /long/path', '  next'], 26)
    expect(urlRangeAt(g, { row: 1, col: 4 })).toEqual({
      url: 'https://example.com/very/long/path',
      spans: [
        { row: 0, from: 2, to: 25 },
        { row: 1, from: 2, to: 11 },
      ],
    })
  })

  it('縮められたリンクの範囲(全角の右半分も含む位置で)', () => {
    const g = grid(['見て example.com/a... です'])
    const links = [{ text: 'example.com/a...', uri: 'https://example.com/abc' }]
    expect(linkRangeAt(g, { row: 0, col: 8 }, links)).toEqual({ url: 'https://example.com/abc', spans: [{ row: 0, from: 5, to: 20 }] })
  })
})

describe('clickCount', () => {
  it('同じ場所を素早く押すと2回目・3回目、4回目は1に戻る', () => {
    const p = { row: 1, col: 1 }
    const c1 = clickCount(undefined, p, 1000)
    const c2 = clickCount(c1, p, 1200)
    const c3 = clickCount(c2, p, 1400)
    const c4 = clickCount(c3, p, 1600)
    expect([c1.count, c2.count, c3.count, c4.count]).toEqual([1, 2, 3, 1])
  })

  it('間が空くか、場所が違えば1から', () => {
    const c1 = clickCount(undefined, { row: 1, col: 1 }, 1000)
    expect(clickCount(c1, { row: 1, col: 1 }, 2000).count).toBe(1)
    expect(clickCount(c1, { row: 1, col: 5 }, 1100).count).toBe(1)
  })
})
