import type { NotificationItem, PostSummary, TimelineItem } from '../api/types.js'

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
