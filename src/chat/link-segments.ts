import { trimUrl, URL_PATTERN } from './selection.js'

// 本文を、リンク(マウスでクリックすると開く部分)とそれ以外に切り分ける。リンクを色付けして見せるのに使う
export interface Segment {
  text: string
  link: boolean
}

export function linkSegments(text: string, links: { text: string }[] = []): Segment[] {
  const ranges: [number, number][] = []
  const overlaps = (start: number, end: number) => ranges.some(([s, e]) => start < e && s < end)

  // facetのリンク(縮められたリンクなど)。facetは本文の前から順に並ぶので、前の一致の後ろから探す
  let cursor = 0
  for (const link of links) {
    let start = text.indexOf(link.text, cursor)
    if (start === -1) start = text.indexOf(link.text)
    if (start === -1 || link.text === '') continue
    const end = start + link.text.length
    if (overlaps(start, end)) continue
    ranges.push([start, end])
    cursor = end
  }
  // 本文にそのまま書かれたURL
  for (const m of text.matchAll(URL_PATTERN)) {
    const end = m.index + trimUrl(m[0]).length
    if (!overlaps(m.index, end)) ranges.push([m.index, end])
  }

  ranges.sort((a, b) => a[0] - b[0])
  const segments: Segment[] = []
  let pos = 0
  for (const [start, end] of ranges) {
    if (start > pos) segments.push({ text: text.slice(pos, start), link: false })
    segments.push({ text: text.slice(start, end), link: true })
    pos = end
  }
  if (pos < text.length) segments.push({ text: text.slice(pos), link: false })
  return segments
}
