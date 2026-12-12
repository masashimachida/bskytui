import type { PostSummary } from '../../api/types.js'
import type { StreamEntry } from '../stream-entry.js'

export interface StreamSource {
  entries: StreamEntry[]
  loading: boolean
  error?: string
  // 過去の読み込み(終端・読み込み中なら何もしない)。前回失敗していたら、manual(PageUp操作)のときだけ再試行する
  loadOlder(opts?: { manual?: boolean }): void
  appendOwnPost(post: PostSummary, replyToHandle?: string): void
  updatePost(post: PostSummary): void
  removePost(uri: string): void
  // /refresh。新着をすぐ取りに行き、足した件数を返す(取り直す表示はundefined)。失敗したら例外
  refresh(): Promise<number | undefined>
}

export const AUTO_REFRESH_INTERVAL_MS = 60000

export function replacePost<T extends { post: PostSummary }>(items: T[], post: PostSummary): T[] {
  return items.map((it) => (it.post.uri === post.uri ? { ...it, post } : it))
}
