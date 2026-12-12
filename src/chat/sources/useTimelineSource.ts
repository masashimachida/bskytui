import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ownPostItem } from '../stream-merge.js'
import { createTimelineState, mergeOlderPage, mergePolledPage } from '../timeline-state.js'
import { AUTO_REFRESH_INTERVAL_MS, replacePost } from './types.js'
import type { Page } from '../../api/client.js'
import type { PostSummary, TimelineItem } from '../../api/types.js'
import type { StreamSource } from './types.js'

// TL・カスタムフィード・著者フィード共通のデータソース。itemsは古い順に保持する。
// dedupeThreads: 初回/過去読み込みでスレッド単位の重複排除をするか(著者フィードではしない)。
// poll: 60秒ごとに新着を取得して下に足すか。
export function useTimelineSource(
  fetchPage: (cursor?: string) => Promise<Page<TimelineItem>>,
  opts: { poll: boolean; dedupeThreads: boolean; onAppended: (n: number) => void },
): StreamSource {
  const [items, setItems] = useState<TimelineItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>()
  const state = useRef(createTimelineState())
  const busyRef = useRef(false)
  const failedRef = useRef(false)
  const itemsRef = useRef(items)
  itemsRef.current = items
  const fetchRef = useRef(fetchPage)
  fetchRef.current = fetchPage
  const onAppendedRef = useRef(opts.onAppended)
  onAppendedRef.current = opts.onAppended

  const loadOlder = useCallback(async (loadOpts?: { manual?: boolean }) => {
    if (busyRef.current || state.current.exhausted) return
    if (failedRef.current && !loadOpts?.manual) return
    busyRef.current = true
    setLoading(true)
    try {
      const page = await fetchRef.current(state.current.cursor)
      const next = mergeOlderPage(state.current, itemsRef.current, page, opts.dedupeThreads).items
      if (next !== itemsRef.current) {
        itemsRef.current = next
        setItems(next)
      }
      failedRef.current = false
      setError(undefined)
    } catch {
      failedRef.current = true
      setError('読み込みに失敗しました — PageUpで再試行')
    } finally {
      busyRef.current = false
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    loadOlder()
  }, [loadOlder])

  // 最新ページを取り、未出の新着を下に足す(60秒ごとの自動更新と/refreshで共用)
  const refresh = useCallback(async (): Promise<number> => {
    const page = await fetchRef.current(undefined)
    const fresh = mergePolledPage(state.current, itemsRef.current, page)
    if (fresh.length === 0) return 0
    itemsRef.current = [...itemsRef.current, ...fresh]
    setItems((prev) => [...prev, ...fresh])
    onAppendedRef.current(fresh.length)
    return fresh.length
  }, [])

  useEffect(() => {
    if (!opts.poll) return
    const interval = setInterval(async () => {
      if (busyRef.current) return
      try {
        await refresh()
      } catch {
        // 次回のポーリングに任せる
      }
    }, AUTO_REFRESH_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [opts.poll, refresh])

  const appendOwnPost = useCallback((post: PostSummary, replyToHandle?: string) => {
    const item = ownPostItem(post, state.current.seenUris, replyToHandle)
    state.current.knownSliceKeys.add(item.sliceKey)
    setItems((prev) => [...prev, item])
  }, [])
  const updatePost = useCallback((post: PostSummary) => setItems((prev) => replacePost(prev, post)), [])
  const removePost = useCallback((uri: string) => setItems((prev) => prev.filter((it) => it.post.uri !== uri)), [])

  const entries = useMemo(
    () => items.map((item) => ({ kind: 'post' as const, key: `${item.sliceKey}|${item.post.uri}`, item })),
    [items],
  )

  return { entries, loading, error, loadOlder, appendOwnPost, updatePost, removePost, refresh }
}
