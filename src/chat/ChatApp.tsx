import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Box, Text, useApp, useInput } from 'ink'
import open from 'open'
import { fetchFeed, fetchPosts, fetchProfile, fetchTimeline, fetchUnreadCount } from '../api/client.js'
import { HeaderBar } from '../components/HeaderBar.js'
import { ImageViewScreen } from '../screens/ImageViewScreen.js'
import { useConfig } from '../config/ConfigContext.js'
import { useTerminalSize } from '../navigation/useTerminalSize.js'
import { ChatInput } from './components/ChatInput.js'
import { StreamView } from './components/StreamView.js'
import { deleteById, execute } from './execute.js'
import { parseMouseEvents } from './mouse.js'
import { MouseSelection } from './mouse-selection.js'
import { screenMirror } from './screen-mirror.js'
import { copyToClipboard } from './clipboard.js'
import { isSafeExternalUrl, sanitizeText } from '../api/sanitize.js'
import { scheduleITerm2Repaint } from './components/ITerm2Image.js'
import { parseInput } from './parse-input.js'
import { isAtTop, pageStep } from './scroll-state.js'
import { currentScroll, currentView, initialNavState, navReducer } from './nav-state.js'
import { addNew, clearMark, dividerIndex } from './new-marks.js'
import { pushHistory } from './input-history.js'
import type { NewMarks } from './new-marks.js'
import { createTypableMap } from './typable-map.js'
import { viewKey, viewLabel } from './view.js'
import { useNotificationsSource } from './sources/useNotificationsSource.js'
import { useProfileSource } from './sources/useProfileSource.js'
import { useThreadSource } from './sources/useThreadSource.js'
import { useTimelineSource } from './sources/useTimelineSource.js'
import type { AtpClient } from '../api/atp-client.js'
import type { Author, ImageAttachment, ProfileSummary } from '../api/types.js'
import type { ExecuteContext, ExecuteEffect } from './execute.js'
import type { StreamSource } from './sources/types.js'
import { unreadNotice } from './unread-notice.js'
import { statusClearDelay } from './status-timeout.js'
import { entryLinks, visiblePostUris } from './stream-entry.js'
import type { StreamEntry } from './stream-entry.js'
import { linkRangeAt } from './selection.js'
import type { TypableMap } from './typable-map.js'

const UNREAD_POLL_INTERVAL_MS = 60000
const HEADER_ROWS = 1
// メッセージの枠 = メッセージ行1 + 入力欄との区切り線1(メッセージがないときは隠すが、行は空けておく)
const STATUS_BLOCK_ROWS = 2
// 入力欄まわりの固定行数 = 投稿との区切り線1 + 空行1 + 文字数行1(本文は入力に合わせて1〜3行で別に数える)
const INPUT_FIXED_ROWS = 3
const SAFETY_ROWS = 1
const WHEEL_STEP = 3

// 表示中のソースをChatAppへ知らせる。フィード・スレッド・プロフィールは表示中だけマウントする
interface ActiveSource {
  source: StreamSource
  profile?: ProfileSummary
  setProfile?: (p: ProfileSummary) => void
}

function FeedPane({
  client,
  uri,
  onSource,
  onAppended,
}: {
  client: AtpClient
  uri: string
  onSource: (s: ActiveSource) => void
  onAppended: (n: number) => void
}) {
  const fetchPage = useCallback((cursor?: string) => fetchFeed(client, uri, cursor), [client, uri])
  const source = useTimelineSource(fetchPage, { poll: true, dedupeThreads: true, onAppended })
  useEffect(() => onSource({ source }))
  return null
}

function ThreadPane({ client, uri, onSource }: { client: AtpClient; uri: string; onSource: (s: ActiveSource) => void }) {
  const source = useThreadSource(client, uri)
  useEffect(() => onSource({ source }))
  return null
}

function ProfilePane({
  client,
  actor,
  typableMap,
  onSource,
}: {
  client: AtpClient
  actor: string
  typableMap: TypableMap
  onSource: (s: ActiveSource) => void
}) {
  const { profile, setProfile, ...source } = useProfileSource(client, actor, typableMap)
  useEffect(() => onSource({ source, profile, setProfile }))
  return null
}

export function ChatApp({ client, onLogout }: { client: AtpClient; onLogout: () => void }) {
  const config = useConfig()
  const { exit } = useApp()
  const { rows } = useTerminalSize()
  const typableMap = useMemo(() => createTypableMap(), [])
  const [nav, dispatchNav] = useReducer(navReducer, initialNavState)
  const view = currentView(nav)
  const scroll = currentScroll(nav)
  const [visibleCount, setVisibleCount] = useState(0)
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null)
  const [inputGen, setInputGen] = useState(0)
  const [busy, setBusy] = useState(false)
  const [images, setImages] = useState<ImageAttachment[] | null>(null)
  // 削除の確認(y/n)待ちの投稿ID。待っている間は入力欄を止め、y/nのキーだけ受け付ける
  const [askDelete, setAskDelete] = useState<string>()
  const [dismissedError, setDismissedError] = useState<string>()
  const [unreadCount, setUnreadCount] = useState(0)
  // /help や /feed 一覧の重ね表示。開いている間は入力欄を止め、Escで閉じる
  const [overlay, setOverlay] = useState<{ title: string; lines: string[] } | null>(null)
  // 入力欄の本文の行数(1〜3)。入力に合わせて伸び縮みし、そのぶん流れの高さを調整する
  const [inputLines, setInputLines] = useState(1)
  const [me, setMe] = useState<Author>({ did: client.did ?? '', handle: client.did ?? '' })
  const [paneSource, setPaneSource] = useState<ActiveSource | null>(null)

  // 「ここから新着」の区切り線。表示ごとに、最後に送信してから自動更新で足された件数
  const [newMarks, setNewMarks] = useState<NewMarks>({})
  // 入力欄の↑/↓で呼び出すコマンド履歴
  const [history, setHistory] = useState<string[]>([])

  const appendedFor = useCallback((key: string) => {
    return (n: number) => {
      dispatchNav({ type: 'appended-to', viewKey: key, count: n })
      setNewMarks((m) => addNew(m, key, n))
    }
  }, [])
  const tlFetch = useCallback((cursor?: string) => fetchTimeline(client, cursor), [client])
  const tl = useTimelineSource(tlFetch, { poll: true, dedupeThreads: true, onAppended: appendedFor('timeline') })
  const notif = useNotificationsSource(client, { onAppended: appendedFor('notifications') })

  // マウスでの選択・コピーとリンクのクリック(マウスを使う設定のときだけ)。
  // 本文のリンクは、いま表示している流れの投稿から引く
  const entriesRef = useRef<StreamEntry[]>([])
  const selection = useMemo(() => {
    const mirror = screenMirror()
    if (!mirror) return null
    return new MouseSelection(mirror.mirror, {
      write: mirror.rawWrite,
      copy: (text) => copyToClipboard(text, mirror.rawWrite),
      openUrl: (url) => {
        if (!isSafeExternalUrl(url)) return
        open(url).catch(() => {})
        setStatus({ text: `リンクを開きました: ${sanitizeText(url)}`, error: false })
      },
      linkRangeAt: (grid, pos) => linkRangeAt(grid, pos, entryLinks(entriesRef.current)),
      onCopied: () => setStatus({ text: 'コピーしました', error: false }),
      onCopyFailed: () => setStatus({ text: 'コピーに失敗しました', error: true }),
      onRestored: scheduleITerm2Repaint,
    })
  }, [])
  useEffect(() => {
    const mirror = screenMirror()
    if (!mirror || !selection) return
    const listener = () => selection.screenWritten()
    mirror.onWrite.add(listener)
    return () => {
      mirror.onWrite.delete(listener)
    }
  }, [selection])

  // 「投稿しました」などの一時的なメッセージは、しばらくしたら消す。
  // 新しいメッセージが出たら、そこから数え直す
  useEffect(() => {
    const delay = statusClearDelay(status)
    if (delay === undefined) return
    const timer = setTimeout(() => setStatus(null), delay)
    return () => clearTimeout(timer)
  }, [status])

  useEffect(() => {
    if (!client.did) return
    fetchProfile(client, client.did)
      .then((p) => setMe(p.author))
      .catch(() => {})
  }, [client])

  useEffect(() => {
    let cancelled = false
    const poll = () =>
      fetchUnreadCount(client)
        .then((count) => {
          if (!cancelled) setUnreadCount(count)
        })
        .catch(() => {})
    poll()
    const interval = setInterval(poll, UNREAD_POLL_INTERVAL_MS)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [client])

  const key = viewKey(view)
  const active: ActiveSource | null =
    view.name === 'timeline' ? { source: tl } : view.name === 'notifications' ? { source: notif } : paneSource
  const sourceEntries = active?.source.entries ?? []
  const entries = sourceEntries
  entriesRef.current = entries

  const newBelowRows = scroll.unseenBelow > 0 ? 1 : 0
  // Escで消した読み込みエラーは、エラーがいったん解消するまで出さない
  const currentSourceError = active?.source.error
  useEffect(() => {
    if (!currentSourceError) setDismissedError(undefined)
  }, [currentSourceError])
  const sourceError = active?.source.error !== dismissedError ? active?.source.error : undefined
  // ほかに出すものがないときは、未読通知の件数を知らせる(Escでは消えない。/notifで見れば消える)
  const notice = unreadNotice(unreadCount)
  const message = askDelete
    ? `${askDelete} を削除しますか？ (y/n)`
    : (status?.text ?? sourceError ?? (active?.source.loading ? '読み込み中...' : undefined))
  const statusText = message ?? notice ?? ' '
  const statusColor =
    message === undefined && notice ? 'yellow' : askDelete ? '#FFA500' : status?.error || (!status && sourceError) ? 'red' : 'gray'
  // Escで消せるメッセージがあるか(未読の知らせは消せない。これがあるだけなら空欄のEscは前の表示へ戻る)
  const hasMessage = message !== undefined
  const availableRows = Math.max(3, rows - HEADER_ROWS - STATUS_BLOCK_ROWS - INPUT_FIXED_ROWS - inputLines - SAFETY_ROWS - newBelowRows)

  // 最上部まで来たら(画面が埋まっていない場合も)過去を読み込む
  useEffect(() => {
    if (!active || active.source.loading || entries.length === 0) return
    if (isAtTop(scroll, entries.length, visibleCount)) active.source.loadOlder()
  }, [active, scroll, entries.length, visibleCount])


  function jumpToBottom() {
    dispatchNav({ type: 'scroll', action: { type: 'page-down', step: Number.MAX_SAFE_INTEGER } })
  }

  function applyEffect(effect: ExecuteEffect) {
    switch (effect.type) {
      case 'navigate':
        if (effect.view.name === 'notifications') setUnreadCount(0)
        setPaneSource(null)
        dispatchNav(effect.mode === 'reset' ? { type: 'reset', view: effect.view } : { type: 'push', view: effect.view })
        return
      case 'back':
        if (nav.stack.length > 1) setPaneSource(null)
        dispatchNav({ type: 'back' })
        return
      case 'own-post':
        tl.appendOwnPost(effect.post, effect.replyToHandle)
        // 別の表示から送った自分の投稿もTLの末尾に足されるので、TLの区切り線がずれないよう新着側に数える
        if (key !== 'timeline') setNewMarks((m) => (m.timeline ? addNew(m, 'timeline', 1) : m))
        if (active && active.source !== tl && active.source !== notif) active.source.appendOwnPost(effect.post, effect.replyToHandle)
        jumpToBottom()
        return
      case 'update-post':
        for (const s of new Set([tl, notif, active?.source])) s?.updatePost(effect.post)
        return
      case 'remove-post':
        for (const s of new Set([tl, notif, active?.source])) s?.removePost(effect.uri)
        return
      case 'update-profile':
        active?.setProfile?.(effect.profile)
        return
      case 'show-overlay':
        setOverlay({ title: effect.title, lines: effect.lines })
        return
      case 'open-images':
        setImages(effect.images)
        return
      case 'ask-delete':
        setAskDelete(effect.id)
        return
      case 'logout':
        onLogout()
        return
      case 'quit':
        exit()
        return
    }
  }

  function dismissMessage() {
    setStatus(null)
    if (active?.source.error) setDismissedError(active.source.error)
  }

  function executeContext(): ExecuteContext {
    return {
      client,
      typableMap,
      view,
      me,
      profile: active?.profile,
      confirmDelete: config.behavior.confirmDelete,
      now: () => Date.now(),
      openUrl: async (url) => {
        await open(url)
      },
      refresh: async () => {
        // 新着を取りに行き、あわせて画面に見えている投稿のいいね数・リポスト数・返信数も取り直す
        const uris = visiblePostUris(entries, scroll.offset, visibleCount)
        const n = active ? await active.source.refresh() : 0
        try {
          for (const post of await fetchPosts(client, uris)) applyEffect({ type: 'update-post', post })
        } catch {
          // 数字の取り直しに失敗しても、新着の取得結果はそのまま知らせる
        }
        return n
      },
    }
  }

  async function answerDelete(yes: boolean) {
    const id = askDelete
    setAskDelete(undefined)
    if (!id || !yes) {
      setStatus({ text: '削除をやめました', error: false })
      return
    }
    setBusy(true)
    try {
      const result = await deleteById(id, executeContext())
      for (const effect of result.effects) applyEffect(effect)
      setStatus(result.status ? { text: result.status, error: !result.ok } : null)
    } finally {
      setBusy(false)
    }
  }

  async function handleSubmit(text: string) {
    if (busy) return
    setBusy(true)
    const parsed = parseInput(text)
    setHistory((h) => pushHistory(h, text))
    // 何か送信したら、この表示の「ここから新着」は読んだものとして消す。
    // ただし/refreshは新着を見に行く操作なので、それまでの線を残し、取ってきた新着もその下に続ける
    if (!(parsed.type === 'command' && parsed.name === 'refresh')) setNewMarks((m) => clearMark(m, key))
    try {
      const result = await execute(parsed, executeContext())
      for (const effect of result.effects) applyEffect(effect)
      setStatus(result.status ? { text: result.status, error: !result.ok } : null)
      if (result.ok) setInputGen((g) => g + 1)
      // 一覧(/help・/feed)は、それを見ながら打ったコマンドが通ったら閉じる。
      // 失敗(IDの打ち間違いなど)なら、打ち直せるよう出したままにする
      if (result.ok && !result.effects.some((e) => e.type === 'show-overlay')) setOverlay(null)
    } finally {
      setBusy(false)
    }
  }

  useInput(
    (input, k) => {
      if (input === 'y' || input === 'Y') void answerDelete(true)
      else if (input === 'n' || input === 'N' || k.escape) void answerDelete(false)
    },
    { isActive: !!askDelete && !images && !overlay },
  )

  useInput(
    (input, k) => {
      const step = pageStep(visibleCount)
      const up = (n: number) => {
        // 最上部(または初回読み込み失敗で空)でのPageUpは、前回失敗していても過去の読み込みを再試行する
        if (entries.length === 0 || isAtTop(scroll, entries.length, visibleCount)) active?.source.loadOlder({ manual: true })
        dispatchNav({ type: 'scroll', action: { type: 'page-up', step: n, total: entries.length } })
      }
      const down = (n: number) => dispatchNav({ type: 'scroll', action: { type: 'page-down', step: n } })
      if (k.pageUp) up(step)
      if (k.pageDown) down(step)
      if (config.behavior.mouseScroll) {
        const { events, rest } = parseMouseEvents(input)
        // マウス以外の入力(キー)が来たら選択を外す
        if (events.length === 0 || rest !== '') selection?.clear()
        for (const e of events) {
          if (e.type === 'wheel-up' || e.type === 'wheel-down') {
            selection?.clear()
            if (e.type === 'wheel-up') up(WHEEL_STEP)
            else down(WHEEL_STEP)
          } else {
            selection?.handle(e)
          }
        }
      }
    },
    { isActive: !images },
  )



  // ペイン(フィード・スレッド・プロフィールのデータソース)は画像表示中もマウントしたままにし、
  // 戻ったときに読み込み済みの内容を失わないようにする
  const panes = (
    <>
      {view.name === 'feed' && <FeedPane key={key} client={client} uri={view.uri} onSource={setPaneSourceOnce(setPaneSource)} onAppended={appendedFor(key)} />}
      {view.name === 'thread' && <ThreadPane key={key} client={client} uri={view.uri} onSource={setPaneSourceOnce(setPaneSource)} />}
      {view.name === 'profile' && (
        <ProfilePane key={key} client={client} actor={view.actor} typableMap={typableMap} onSource={setPaneSourceOnce(setPaneSource)} />
      )}
    </>
  )

  // panesは常に同じ親の先頭に置く。画像表示の切り替えで親の要素型が変わるとReactが再マウントし、
  // フィード等の読み込み済み内容が失われるため。
  return (
    <Box flexDirection="column">
      {panes}
      {images ? (
        <ImageViewScreen images={images} initialIndex={0} onBack={() => setImages(null)} />
      ) : (
        <ChatBody>
      <HeaderBar label={viewLabel(view)} />
      {overlay ? (
        <Overlay title={overlay.title} lines={overlay.lines} rows={availableRows} />
      ) : (
        <StreamView
          entries={entries}
          scroll={scroll}
          availableRows={availableRows}
          typableMap={typableMap}
          newDividerIndex={dividerIndex(entries.length, newMarks[key])}
          imageSize={
            // スレッドでは画像を大きく。ただし1件が画面に収まらないと画像が出なくなるので、流れの高さの半分まで
            view.name === 'thread' ? { maxRows: Math.max(4, Math.min(12, Math.floor(availableRows / 2))), maxCols: 200 } : undefined
          }
          onVisibleCountChange={setVisibleCount}
        />
      )}
      {newBelowRows > 0 && (
        <Box justifyContent="flex-end">
          <Text color="#FFA500">↓ 新着{scroll.unseenBelow}件 (PageDown)</Text>
        </Box>
      )}
      {/* メッセージ(削除の確認や「いいねしました」など)と入力欄を、線で投稿と区切る */}
      <Box borderStyle="single" borderColor="gray" borderTop borderBottom={false} borderLeft={false} borderRight={false} flexDirection="column">
        {/* メッセージがなくても行と区切り線は常に出し、位置を固定する */}
        <Text color={statusColor} wrap="truncate-end">
          {statusText}
        </Text>
        <ChatInput
          history={history}
          ids={() => typableMap.entries()}
          separator
          hasMessage={hasMessage}
          hasOverlay={!!overlay}
          onCloseOverlay={() => setOverlay(null)}
          onDismiss={dismissMessage} key={inputGen} active={!busy && !images && !askDelete} onSubmit={handleSubmit} onClear={() => {
            setInputGen((g) => g + 1)
            dismissMessage()
          }}
          onBack={() => applyEffect({ type: 'back' })}
          canGoBack={nav.stack.length > 1}
          onLinesChange={setInputLines}
        />
      </Box>
        </ChatBody>
      )}
    </Box>
  )
}

function ChatBody({ children }: { children: React.ReactNode }) {
  return <Box flexDirection="column">{children}</Box>
}

// ペインは毎レンダーごとに最新のソースを通知する。同じ内容での無限再レンダーを避けるため、
// 中身(source/profile)が変わったときだけstateを更新する。
function setPaneSourceOnce(set: React.Dispatch<React.SetStateAction<ActiveSource | null>>) {
  return (next: ActiveSource) =>
    set((prev) =>
      prev &&
      prev.source.entries === next.source.entries &&
      prev.source.loading === next.source.loading &&
      prev.source.error === next.source.error &&
      prev.profile === next.profile
        ? prev
        : next,
    )
}

// 流れの領域をそのまま置き換えて表示する(absoluteの重ね書きはInkで描画が崩れやすいため使わない)
function Overlay({ title, lines, rows }: { title: string; lines: string[]; rows: number }) {
  return (
    <Box flexDirection="column" height={rows} overflowY="hidden" borderStyle="round" borderColor="cyan" paddingX={1}>
      <Box justifyContent="space-between">
        <Text bold color="cyan">
          {title}
        </Text>
        <Text dimColor>Esc:閉じる</Text>
      </Box>
      {lines.map((line, i) => (
        <Text key={i}>{line === '' ? ' ' : line}</Text>
      ))}
    </Box>
  )
}
