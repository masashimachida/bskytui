import type { NotificationItem, PostSummary, TimelineItem } from '../api/types.js'
import type { TextLink } from '../api/facets.js'

// 流れに並ぶ1件。keyはReactのkeyと、表示済み判定に使う。
export type StreamEntry =
  | { kind: 'post'; key: string; item: TimelineItem }
  | { kind: 'notification'; key: string; item: NotificationItem }
  | { kind: 'info'; key: string; lines: string[] }

// 流れの中には画像を描画せず(スクロール時の描画崩れを避けるため)、表記だけを出す
export function imageLabel(post: PostSummary): string | undefined {
  if (post.images.length > 0) return `[画像${post.images.length}枚]`
  if (post.hasVideo) return '[動画]'
  return undefined
}

// 画面に見えている投稿のuri(/refreshでいいね数などを取り直す対象)。offsetは下端から隠れている件数
export function visiblePostUris(entries: StreamEntry[], offset: number, visibleCount: number): string[] {
  const end = Math.max(0, entries.length - offset)
  const start = Math.max(0, end - visibleCount)
  const uris = new Set<string>()
  for (const entry of entries.slice(start, end)) {
    if (entry.kind === 'post') uris.add(entry.item.post.uri)
    else if (entry.kind === 'notification' && entry.item.subjectPost) uris.add(entry.item.subjectPost.uri)
  }
  return [...uris]
}

// 流れに並ぶ投稿(と引用元)の本文リンク。マウスでクリックした文字からリンク先を引くのに使う
export function entryLinks(entries: StreamEntry[]): TextLink[] {
  const links: TextLink[] = []
  const add = (post: PostSummary | undefined) => {
    if (!post) return
    if (post.links) links.push(...post.links)
    if (post.quotedPost?.status === 'available' && post.quotedPost.links) links.push(...post.quotedPost.links)
  }
  for (const entry of entries) {
    if (entry.kind === 'post') add(entry.item.post)
    else if (entry.kind === 'notification') add(entry.item.subjectPost)
  }
  return links
}
