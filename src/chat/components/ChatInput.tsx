import React, { useRef } from 'react'
import { Box } from 'ink'
import { MultilineTextInput } from '../../components/MultilineTextInput.js'
import { escapeAction } from '../escape-action.js'
import { historyDown, historyUp, initialHistoryNav } from '../input-history.js'

// 最下部に常駐する入力欄。上にメッセージ行があるときは線1本で区切る(投稿との区切り線は呼び出し側が引く)。
// 送信成功時は呼び出し側がkeyを変えて再マウントし、入力内容をクリアする。
export function ChatInput({
  history,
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
  // 上にメッセージ行があるとき、それとのあいだに線を引く
  separator: boolean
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
  return (
    <Box borderStyle="single" borderColor="gray" borderTop={separator} borderBottom={false} borderLeft={false} borderRight={false} flexDirection="column">
      <MultilineTextInput
        active={active}
        onSubmit={onSubmit}
        onCancel={(value) => {
          const action = escapeAction(value, separator)
          if (action === 'clear') onClear()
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
        hint={hint}
      />
    </Box>
  )
}
