import { isSafeExternalUrl, sanitizeText } from './sanitize.js'

// 本文中のリンク。textは画面に出る文字列(Blueskyは長いURLを「example.com/abc...」のように縮めて本文に入れる)、
// uriはリンク先の本当のURL。マウスでクリックしたときに、画面の文字からリンク先を引くのに使う。
export interface TextLink {
  text: string
  uri: string
}

const LINK = 'app.bsky.richtext.facet#link'

// facetの位置はUTF-8のバイト単位
export function extractLinks(text: string, facets: unknown): TextLink[] {
  if (!Array.isArray(facets)) return []
  const bytes = new TextEncoder().encode(text)
  const decoder = new TextDecoder()
  const links: TextLink[] = []
  for (const facet of facets) {
    const start = facet?.index?.byteStart
    const end = facet?.index?.byteEnd
    if (typeof start !== 'number' || typeof end !== 'number' || start < 0 || end > bytes.length || start >= end) continue
    const feature = Array.isArray(facet.features) ? facet.features.find((f: { $type?: unknown }) => f?.$type === LINK) : undefined
    const uri = feature?.uri
    if (typeof uri !== 'string' || !isSafeExternalUrl(uri)) continue
    const shown = sanitizeText(decoder.decode(bytes.slice(start, end))).trim()
    if (shown !== '') links.push({ text: shown, uri })
  }
  return links
}
