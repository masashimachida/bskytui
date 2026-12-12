import React, { useRef } from 'react'
import { Box } from 'ink'
import { MultilineTextInput } from '../../components/MultilineTextInput.js'
import { escapeAction } from '../escape-action.js'
import { historyDown, historyUp, initialHistoryNav } from '../input-history.js'
import { completionHint, completionSuffix, idCompletion, idSuffix, nextCompletion } from '../command-complete.js'
import type { CompletionState, IdEntry } from '../command-complete.js'

// 最下部に常駐する入力欄。上にメッセージ行があるときは線1本で区切る(投稿との区切り線は呼び出し側が引く)。
// 送信成功時は呼び出し側がkeyを変えて再マウントし、入力内容をクリアする。
export function ChatInput({
  history,
  ids,
  hasMessage,
  hasOverlay,
  onCloseOverlay,
  separator,
  canGoBack,
  active,
  onSubmit,
  onClear,
  onDismiss,
  onBack,
  onLinesChange,
}: {
  // ↑/↓で呼び出すコマンド履歴(古い順)
  history: string[]
  // 補完に使う、流れに出ている投稿・ユーザー・フィードのID
  ids: () => IdEntry[]
  // 上にメッセージ行があるとき、それとのあいだに線を引く
  separator: boolean
  // Escで消せるメッセージが出ているか
  hasMessage: boolean
  // 一覧(/help・/feed)が出ているか。出ている間も入力でき、空欄のEscで閉じる
  hasOverlay: boolean
  onCloseOverlay: () => void
  // 戻れる表示があるとき、空欄でのEscの案内を出す
  canGoBack: boolean
  active: boolean
  onSubmit: (text: string) => void
  // 入力をクリアした(表示中のメッセージも消す)
  onClear: () => void
  // 入力欄が空の状態でEscが押され、メッセージが出ていた(メッセージだけ消す)
  onDismiss: () => void
  // 入力欄が空の状態でEscが押された(前の表示へ戻る)
  onBack: () => void
  onLinesChange: (lines: number) => void
}) {
  const hint = `Enter:送信 Alt+Enter:改行 Esc:${canGoBack ? 'クリア/戻る' : 'クリア'} /help:コマンド一覧`
  // 履歴のどこを表示しているか。送信で入力欄ごと作り直されるので、送信のたびに最新から始まる
  const nav = useRef(initialHistoryNav)
  // Tabでコマンド名を補完している最中の状態
  const completion = useRef<CompletionState | null>(null)
  return (
    <Box borderStyle="single" borderColor="gray" borderTop={separator} borderBottom={false} borderLeft={false} borderRight={false} flexDirection="column">
      <MultilineTextInput
        active={active}
        onSubmit={onSubmit}
        onCancel={(value) => {
          const action = escapeAction(value, hasMessage, hasOverlay)
          if (action === 'clear') onClear()
          else if (action === 'close-overlay') onCloseOverlay()
          else if (action === 'dismiss') onDismiss()
          else onBack()
        }}
        onLinesChange={onLinesChange}
        onHistoryUp={(current) => {
          const r = historyUp(history, nav.current, current)
          if (r) nav.current = r.nav
          return r?.value
        }}
        onHistoryDown={() => {
          const r = historyDown(history, nav.current)
          if (r) nav.current = r.nav
          return r?.value
        }}
        onTab={(value) => {
          const r = nextCompletion(value, completion.current)
          if (r) {
            completion.current = r.state
            return r.value
          }
          return idCompletion(value, ids())
        }}
        leftHint={(value) => completionHint(value, completion.current)}
        suggestion={(value) => completionSuffix(value, completion.current) ?? idSuffix(value, ids())}
        hint={hint}
      />
    </Box>
  )
}
