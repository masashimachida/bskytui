import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchThread } from '../../api/client.js'
import { replacePost } from './types.js'
import type { AtpClient } from '../../api/atp-client.js'
import type { PostSummary, TimelineItem } from '../../api/types.js'
import type { StreamSource } from './types.js'

// スレッド表示。親の連鎖→本体→返信の順(既に古い順)で一度だけ取得する。ポーリングはしない。
export function useThreadSource(client: AtpClient, uri: string): StreamSource {
  const [items, setItems] = useState<TimelineItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>()

  const load = useCallback(async () => {
    const { posts } = await fetchThread(client, uri)
    const rootUri = posts[0]?.uri ?? uri
    setItems(posts.map((post) => ({ post, sliceKey: post.uri, rootUri })))
    setError(undefined)
  }, [client, uri])

  useEffect(() => {
    load()
      .catch(() => setError('スレッドを読み込めませんでした — /back で戻る'))
      .finally(() => setLoading(false))
  }, [load])

  // /refresh。スレッド全体を取り直す(いいね数や新しい返信も反映される)
  const refresh = useCallback(async () => {
    await load()
    return undefined
  }, [load])

  const appendOwnPost = useCallback((post: PostSummary, replyToHandle?: string) => {
    setItems((prev) => [...prev, { post, sliceKey: post.uri, rootUri: prev[0]?.rootUri ?? post.uri, replyToHandle }])
  }, [])
  const updatePost = useCallback((post: PostSummary) => setItems((prev) => replacePost(prev, post)), [])
  const removePost = useCallback((u: string) => setItems((prev) => prev.filter((it) => it.post.uri !== u)), [])

  const entries = useMemo(() => items.map((item) => ({ kind: 'post' as const, key: item.post.uri, item })), [items])
  return { entries, loading, error, loadOlder: () => {}, appendOwnPost, updatePost, removePost, refresh }
}
