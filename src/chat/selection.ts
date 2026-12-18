// マウスでの選択・クリックの、画面のマス目に対する計算(描画や端末には触れない)。
// 位置はすべて画面の左上を0とする行・列。

export interface Cell {
  // 全角文字の右半分は chars '' / width 0。何も書かれていないマスは chars '' / width 1
  chars: string
  width: number
}

export interface Grid {
  rows: number
  cols: number
  cell(row: number, col: number): Cell | undefined
}

export interface Pos {
  row: number
  col: number
}

// 1行ぶんの選択範囲(from・toとも含む)
export interface Span {
  row: number
  from: number
  to: number
}

function before(a: Pos, b: Pos): boolean {
  return a.row < b.row || (a.row === b.row && a.col <= b.col)
}

// ドラッグの始点と終点から、行ごとの範囲を作る(逆向きのドラッグも同じ結果)
export function rowSpans(a: Pos, b: Pos, cols: number): Span[] {
  const [start, end] = before(a, b) ? [a, b] : [b, a]
  const spans: Span[] = []
  for (let row = start.row; row <= end.row; row++) {
    spans.push({ row, from: row === start.row ? start.col : 0, to: row === end.row ? end.col : cols - 1 })
  }
  return spans
}

export function selectedText(grid: Grid, spans: Span[]): string {
  return spans
    .map((span) => {
      let line = ''
      for (let col = span.from; col <= span.to; col++) {
        const cell = grid.cell(span.row, col)
        if (!cell || cell.width === 0) continue
        line += cell.chars === '' ? ' ' : cell.chars
      }
      return line.trimEnd()
    })
    .join('\n')
}

// 全角文字の右半分を指していたら、その文字の頭へ寄せる
export function snapToCell(grid: Grid, pos: Pos): Pos {
  if (pos.col > 0 && grid.cell(pos.row, pos.col)?.width === 0) return { row: pos.row, col: pos.col - 1 }
  return pos
}

// 引用やリンクカードの枠線。単語やURLの区切りとして扱う
const BORDER = /^[│┃╭╮╰╯─━┌┐└┘]$/

function isBlank(cell: Cell | undefined): boolean {
  return !cell || (cell.width !== 0 && (cell.chars === '' || cell.chars === ' '))
}

function isSeparator(cell: Cell | undefined): boolean {
  return isBlank(cell) || BORDER.test(cell!.chars)
}

// posを含む、空白(と枠線)で区切られたひとかたまり。全角の右半分も含める
function tokenAt(grid: Grid, row: number, col: number): [number, number] | undefined {
  if (isSeparator(grid.cell(row, col))) return undefined
  let from = col
  let to = col
  while (from > 0 && !isSeparator(grid.cell(row, from - 1))) from--
  while (to < grid.cols - 1 && !isSeparator(grid.cell(row, to + 1))) to++
  return [from, to]
}

export function wordRange(grid: Grid, pos: Pos): Span[] | undefined {
  const t = tokenAt(grid, pos.row, snapToCell(grid, pos).col)
  return t && [{ row: pos.row, from: t[0], to: t[1] }]
}

export function lineRange(grid: Grid, row: number): Span[] | undefined {
  let from = 0
  let to = grid.cols - 1
  while (from <= to && isBlank(grid.cell(row, from))) from++
  while (to >= from && isBlank(grid.cell(row, to))) to--
  return from <= to ? [{ row, from, to }] : undefined
}

function textOf(grid: Grid, row: number, from: number, to: number): { text: string; cols: number[] } {
  let text = ''
  const cols: number[] = []
  for (let col = from; col <= to; col++) {
    const cell = grid.cell(row, col)
    if (!cell || cell.width === 0) continue
    // 位置はUTF-16の単位で数える(正規表現の一致位置と合わせるため。絵文字は2単位)
    text += cell.chars
    for (let i = 0; i < cell.chars.length; i++) cols.push(col)
  }
  return { text, cols }
}

// 行の中身の先頭(枠線と余白を飛ばした最初の文字)
function rowStart(grid: Grid, row: number): number | undefined {
  for (let col = 0; col < grid.cols; col++) if (!isSeparator(grid.cell(row, col))) return col
  return undefined
}

// 行の中身の最後のかたまり
function lastToken(grid: Grid, row: number): [number, number] | undefined {
  for (let col = grid.cols - 1; col >= 0; col--) if (!isSeparator(grid.cell(row, col))) return tokenAt(grid, row, col)
  return undefined
}

// toで終わるかたまりが、行の幅いっぱいまで埋まっているか(=折り返しで次の行に続いている)。
// 画面の右端ちょうどに達しているか、余白1マスを挟んで枠線に達していれば埋まっているとみなす。
// 枠のない行で右端の手前に空きがあるのは、単語の区切りで折り返した(次の行は別の単語)ということ
function reachesEdge(grid: Grid, row: number, to: number): boolean {
  if (to >= grid.cols - 1) return true
  let col = to + 1
  if (isBlank(grid.cell(row, col))) col++
  return col < grid.cols && BORDER.test(grid.cell(row, col)?.chars ?? '')
}

const URL_SAFE = /^[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+$/
export const URL_PATTERN = /https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/g
const MAX_WRAP_LINES = 10

// URLの末尾に付いた句読点や、対になっていない閉じ括弧を外す
export function trimUrl(url: string): string {
  let u = url
  for (;;) {
    if (/[.,;:!?'"]$/.test(u)) u = u.slice(0, -1)
    else if (u.endsWith(')') && (u.match(/\(/g)?.length ?? 0) < (u.match(/\)/g)?.length ?? 0)) u = u.slice(0, -1)
    else return u
  }
}

// クリックした位置にあるURL。折り返されて複数行にまたがるURLもつなげて返す
// リンクの行き先と、画面上でそのリンクが占める範囲(下線を引く範囲)
export interface LinkRange {
  url: string
  spans: Span[]
}

// 文字の位置の並び(UTF-16の単位ごと)のうち from〜to を、行ごとの範囲にまとめる
function spansOf(positions: Pos[], from: number, to: number): Span[] {
  const spans: Span[] = []
  for (const q of positions.slice(from, to)) {
    const last = spans[spans.length - 1]
    if (last && last.row === q.row) last.to = Math.max(last.to, q.col)
    else spans.push({ row: q.row, from: q.col, to: q.col })
  }
  return spans
}

export function urlAt(grid: Grid, pos: Pos): string | undefined {
  return urlRangeAt(grid, pos)?.url
}

export function urlRangeAt(grid: Grid, pos: Pos): LinkRange | undefined {
  const p = snapToCell(grid, pos)
  const first = tokenAt(grid, p.row, p.col)
  if (!first) return undefined

  // 前の行から続いているなら、さかのぼってつなげる
  const segments: Span[] = [{ row: p.row, from: first[0], to: first[1] }]
  for (let i = 0; i < MAX_WRAP_LINES; i++) {
    const head = segments[0]
    if (head.row === 0 || rowStart(grid, head.row) !== head.from) break
    if (/https?:\/\//.test(textOf(grid, head.row, head.from, head.to).text)) break
    const prev = lastToken(grid, head.row - 1)
    if (!prev || !reachesEdge(grid, head.row - 1, prev[1])) break
    segments.unshift({ row: head.row - 1, from: prev[0], to: prev[1] })
  }
  // 行の幅いっぱいで終わっていれば、次の行の頭へ続ける
  for (let i = 0; i < MAX_WRAP_LINES; i++) {
    const tail = segments[segments.length - 1]
    if (tail.row + 1 >= grid.rows || !reachesEdge(grid, tail.row, tail.to)) break
    const start = rowStart(grid, tail.row + 1)
    const next = start === undefined ? undefined : tokenAt(grid, tail.row + 1, start)
    if (!next || !URL_SAFE.test(textOf(grid, tail.row + 1, next[0], next[1]).text)) break
    segments.push({ row: tail.row + 1, from: next[0], to: next[1] })
  }

  let text = ''
  const positions: Pos[] = []
  for (const s of segments) {
    const t = textOf(grid, s.row, s.from, s.to)
    text += t.text
    for (const col of t.cols) positions.push({ row: s.row, col })
  }
  const clicked = positions.findIndex((q) => q.row === p.row && q.col === p.col)
  for (const m of text.matchAll(URL_PATTERN)) {
    const url = trimUrl(m[0])
    if (clicked >= m.index && clicked < m.index + url.length) return { url, spans: spansOf(positions, m.index, m.index + url.length) }
  }
  return undefined
}

// 行の中身(枠線と余白を除いた部分)の最後の列
function rowEnd(grid: Grid, row: number): number | undefined {
  for (let col = grid.cols - 1; col >= 0; col--) if (!isSeparator(grid.cell(row, col))) return col
  return undefined
}

// クリックした行の前後この行数までを、折り返し前の1つの文としてつなげて探す
const LINK_CONTEXT_ROWS = 3

// 本文中のリンク(Blueskyは長いURLを「example.com/abc...」のように縮めて本文に入れ、本当のURLはfacetに持つ)。
// クリックした位置が、画面に出ている投稿のリンクの文字に当たっていれば、そのリンク先を返す
export function linkAt(grid: Grid, pos: Pos, links: { text: string; uri: string }[]): string | undefined {
  return linkRangeAt(grid, pos, links)?.url
}

export function linkRangeAt(grid: Grid, pos: Pos, links: { text: string; uri: string }[]): LinkRange | undefined {
  const p = snapToCell(grid, pos)
  if (links.length === 0 || isSeparator(grid.cell(p.row, p.col))) return undefined

  // 前後の行の中身を、行の区切りなしでつなげる(Inkの折り返しは区切りに文字を足さない)
  let text = ''
  let clicked = -1
  const positions: Pos[] = []
  for (let row = Math.max(0, p.row - LINK_CONTEXT_ROWS); row <= Math.min(grid.rows - 1, p.row + LINK_CONTEXT_ROWS); row++) {
    const start = rowStart(grid, row)
    const end = rowEnd(grid, row)
    if (start === undefined || end === undefined) continue
    for (let col = start; col <= end; col++) {
      const cell = grid.cell(row, col)
      if (!cell || cell.width === 0) continue
      if (row === p.row && col === p.col) clicked = text.length
      const chars = cell.chars === '' ? ' ' : cell.chars
      text += chars
      for (let i = 0; i < chars.length; i++) positions.push({ row, col })
    }
  }
  if (clicked < 0) return undefined

  let best: { link: { text: string; uri: string }; at: number } | undefined
  for (const link of links) {
    if (best && link.text.length <= best.link.text.length) continue
    for (let i = text.indexOf(link.text); i !== -1; i = text.indexOf(link.text, i + 1)) {
      if (clicked >= i && clicked < i + link.text.length) {
        best = { link, at: i }
        break
      }
    }
  }
  return best && { url: best.link.uri, spans: spansOf(positions, best.at, best.at + best.link.text.length) }
}

// 同じ場所をこの時間内に続けて押したら、ダブル・トリプルクリックとみなす
const MULTI_CLICK_MS = 500

export interface Click {
  pos: Pos
  time: number
  count: number
}

export function clickCount(prev: Click | undefined, pos: Pos, time: number): Click {
  const same = prev && prev.pos.row === pos.row && prev.pos.col === pos.col && time - prev.time <= MULTI_CLICK_MS
  return { pos, time, count: same && prev.count < 3 ? prev.count + 1 : 1 }
}
