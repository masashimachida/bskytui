import { isSafeExternalUrl, sanitizeText } from './sanitize.js'

// 本文中のリンク。textは画面に出る文字列(Blueskyは長いURLを「example.com/abc...」のように縮めて本文に入れる)、
// uriはリンク先の本当のURL。マウスでクリックしたときに、画面の文字からリンク先を引くのに使う。
export interface TextLink {
  text: string
  uri: string
}

const LINK = 'app.bsky.richtext.facet#link'

const stripHostPrefix = (s: string) => s.replace(/^https?:\/\//, '').replace(/^www\./, '')

// 表示の文字列が、リンク先のドメインで始まっているか。Blueskyは縮めたリンクを必ずドメインから書く。
// 「a.com」と見せて別のサイトへ飛ばすような偽装のリンクは使わない(画面の文字と行き先が食い違うため)
function shownMatchesHost(shown: string, uri: string): boolean {
  const text = stripHostPrefix(shown.toLowerCase())
  const host = stripHostPrefix(new URL(uri).host.toLowerCase())
  if (!text.startsWith(host)) return false
  const rest = text.slice(host.length)
  return rest === '' || /^[/?#]/.test(rest) || rest.startsWith('...') || rest.startsWith('…')
}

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
    const raw = feature?.uri
    if (typeof raw !== 'string' || !isSafeExternalUrl(raw)) continue
    // 正規化すると、URLに紛れ込ませた制御文字(端末への命令になりうる)はエスケープされる
    const uri = new URL(raw).href
    const shown = sanitizeText(decoder.decode(bytes.slice(start, end))).trim()
    if (shown !== '' && shownMatchesHost(shown, uri)) links.push({ text: shown, uri })
  }
  return links
}
