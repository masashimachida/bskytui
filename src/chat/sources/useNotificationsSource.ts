import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchNotifications } from '../../api/client.js'
import { AUTO_REFRESH_INTERVAL_MS } from './types.js'
import type { AtpClient } from '../../api/atp-client.js'
import type { NotificationItem, PostSummary } from '../../api/types.js'
import type { StreamSource } from './types.js'

// 通知のデータソース。itemsは古い順に保持し、60秒ごとに新着を下に足す。
// 新着判定は、ページ内で最初に現れる表示済み通知より上(新しい側)の未出通知だけを対象にする。
export function useNotificationsSource(client: AtpClient, opts: { onAppended: (n: number) => void }): StreamSource {
  const [items, setItems] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>()
  const cursorRef = useRef<string | undefined>(undefined)
  const exhaustedRef = useRef(false)
  const loadedOnceRef = useRef(false)
  const failedRef = useRef(false)
  const busyRef = useRef(false)
  const seen = useRef(new Set<string>())
  const onAppendedRef = useRef(opts.onAppended)
  onAppendedRef.current = opts.onAppended

  const loadOlder = useCallback(async (loadOpts?: { manual?: boolean }) => {
    if (busyRef.current || exhaustedRef.current) return
    if (failedRef.current && !loadOpts?.manual) return
    busyRef.current = true
    setLoading(true)
    try {
      const page = await fetchNotifications(client, cursorRef.current)
      const fresh = page.items.filter((n) => !seen.current.has(n.uri))
      for (const n of fresh) seen.current.add(n.uri)
      if (fresh.length > 0) setItems((prev) => [...[...fresh].reverse(), ...prev])
      // 空ページ・カーソルが進まない・カーソルなしは終端(自動読み込みが止まらなくなるのを防ぐ)
      if (page.items.length === 0 || !page.cursor || (loadedOnceRef.current && page.cursor === cursorRef.current)) {
        exhaustedRef.current = true
      }
      cursorRef.current = page.cursor
      loadedOnceRef.current = true
      failedRef.current = false
      setError(undefined)
    } catch {
      failedRef.current = true
      setError('読み込みに失敗しました — PageUpで再試行')
    } finally {
      busyRef.current = false
      setLoading(false)
    }
  }, [client])

  useEffect(() => {
    loadOlder()
  }, [loadOlder])

  // 最新ページを取り、未出の新着を下に足す(60秒ごとの自動更新と/refreshで共用)
  const refresh = useCallback(async (): Promise<number> => {
    const page = await fetchNotifications(client, undefined)
    const boundary = page.items.findIndex((n) => seen.current.has(n.uri))
    const candidates = boundary >= 0 ? page.items.slice(0, boundary) : page.items
    if (candidates.length === 0) return 0
    for (const n of candidates) seen.current.add(n.uri)
    setItems((prev) => [...prev, ...[...candidates].reverse()])
    onAppendedRef.current(candidates.length)
    return candidates.length
  }, [client])

  useEffect(() => {
    const interval = setInterval(async () => {
      if (busyRef.current) return
      try {
        await refresh()
      } catch {
        // 次回のポーリングに任せる
      }
    }, AUTO_REFRESH_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [refresh])

  const updatePost = useCallback((post: PostSummary) => {
    setItems((prev) => prev.map((n) => (n.subjectPost?.uri === post.uri ? { ...n, subjectPost: post } : n)))
  }, [])
  const removePost = useCallback((uri: string) => {
    setItems((prev) => prev.filter((n) => n.subjectPost?.uri !== uri || !['reply', 'mention', 'quote'].includes(n.reason)))
  }, [])

  const entries = useMemo(() => items.map((item) => ({ kind: 'notification' as const, key: item.uri, item })), [items])

  return { entries, loading, error, loadOlder, appendOwnPost: () => {}, updatePost, removePost, refresh }
}
