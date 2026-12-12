import React, { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { Box, Text, measureElement, useCursor, useInput } from 'ink'
import type { DOMElement } from 'ink'
import { cursorOffset } from './cursor-offset.js'
import { cursorRowCol, wrapToLines } from './text-lines.js'
import { textBufferReducer, initialTextBufferState } from './text-buffer.js'
import { extractWheelEvents } from '../chat/mouse.js'

// 枠線なし(チャット画面の最下部に置き、発言との区切りは呼び出し側の線で示す)。
// 本文の左にプロンプト「> 」を置き、2行目以降もその幅だけ空けて本文の頭を揃える。
const PROMPT = '> '
const PROMPT_WIDTH = PROMPT.length
const VISIBLE_LINES = 3
const SCROLLOFF = 1

export function MultilineTextInput({
  onSubmit,
  onCancel,
  active,
  hint = 'Enter:投稿 Alt+Enter:改行 Esc:キャンセル',
  onLinesChange,
  onHistoryUp,
  onHistoryDown,
  onTab,
  leftHint,
  suggestion,
}: {
  onSubmit: (text: string) => void
  // Escが押された。valueは押した時点の入力内容
  onCancel: (value: string) => void
  active: boolean
  // 入力内容に応じて変えたいときは関数で渡す
  hint?: string | ((value: string) => string)
  // 表示中の本文行数(1〜VISIBLE_LINES)が変わったら知らせる。呼び出し側のレイアウト計算用
  onLinesChange?: (lines: number) => void
  // カーソルが一番上/下の行で↑/↓が押されたら、履歴から入れ替える文を返す(なければundefined)
  onHistoryUp?: (current: string) => string | undefined
  onHistoryDown?: () => string | undefined
  // Tabが押されたら、入れ替える文を返す(なければundefined)
  onTab?: (value: string) => string | undefined
  // ヒント行の左側に出す文(補完候補など)。出すときは右側は文字数だけにする
  leftHint?: (value: string) => string | undefined
  // 入力の続きとして薄く出す文(補完の続きなど)。カーソルが末尾にあるときだけ出す
  suggestion?: (value: string) => string | undefined
}) {
  const [state, dispatch] = useReducer(textBufferReducer, initialTextBufferState)
  const { setCursorPosition } = useCursor()
  const boxRef = useRef<DOMElement>(null)
  const [box, setBox] = useState<{ x: number; y: number; width: number } | null>(null)
  const [viewStart, setViewStart] = useState(0)

  // Boxの絶対位置とテキスト折返し計算に必要な幅は、親要素の構成が変わらない限り
  // 一定なので、測定できたらstateにキャッシュする。measureElementはレンダー後
  // (post-render)でないと正確な値を返さないため、useLayoutEffectで測定する。
  useLayoutEffect(() => {
    if (!boxRef.current) return
    const { x, y, width } = measureElement(boxRef.current)
    setBox((prev) => (prev && prev.x === x && prev.y === y && prev.width === width ? prev : { x, y, width }))
  })

  // <Text>はBox幅を超えると自動折返しされるため、テキスト折返し計算にも同じ利用可能幅を渡す
  const availableWidth = box ? Math.max(1, box.width - PROMPT_WIDTH) : 1
  const lines = wrapToLines(state.value, availableWidth)
  const { row: cursorRow } = cursorRowCol(state.value, state.cursor, availableWidth)

  // 表示範囲(viewStart起点でVISIBLE_LINES行)からカーソル行がSCROLLOFF行以内に近づいたら
  // 1行分スクロールする。measureElementは使わず、文字列操作の結果だけで完結する計算
  // なので、レンダー中に直接補正してよい(cursorOffsetの計算と同じレンダー中パターン)。
  let nextViewStart = viewStart
  if (cursorRow - SCROLLOFF < nextViewStart) {
    nextViewStart = Math.max(0, cursorRow - SCROLLOFF)
  } else if (cursorRow + SCROLLOFF > nextViewStart + VISIBLE_LINES - 1) {
    nextViewStart = Math.min(cursorRow + SCROLLOFF - VISIBLE_LINES + 1, Math.max(0, lines.length - VISIBLE_LINES))
  }
  if (nextViewStart !== viewStart) {
    setViewStart(nextViewStart)
  }

  // 本文は入力に合わせて1〜VISIBLE_LINES行で伸び縮みさせ、上下に空行を作らない。
  // 空行は空文字列だと高さが潰れるInkの罠があるため半角スペースにする。
  const visibleLines = lines.slice(nextViewStart, nextViewStart + VISIBLE_LINES)
  const shownLines = visibleLines.length > 0 ? visibleLines : ['']
  const shownCount = shownLines.length
  useEffect(() => {
    onLinesChange?.(shownCount)
  }, [shownCount, onLinesChange])

  // setCursorPositionはレンダー中に呼ぶ設計(内部でuseInsertionEffectに反映
  // タイミングを委ねている)のため、post-renderのuseLayoutEffect内では呼ばない。
  // boxが確定していれば、その場でカーソルの絶対位置を計算できる。
  if (active && box) {
    const offset = cursorOffset(state.value, state.cursor, availableWidth)
    setCursorPosition({
      x: box.x + offset.x + PROMPT_WIDTH,
      y: box.y + (offset.y - nextViewStart),
    })
  } else {
    setCursorPosition(undefined)
  }

  useInput(
    (rawInput, key) => {
      // PageUp/PageDownとマウスホイールは流れのスクロール用(ChatApp側で処理)なので入力欄には入れない
      if (key.pageUp || key.pageDown) return
      const input = extractWheelEvents(rawInput).rest
      if (key.escape) {
        onCancel(state.value)
        return
      }
      if (key.tab) {
        const next = onTab?.(state.value)
        if (next !== undefined) dispatch({ type: 'set', value: next })
        return
      }
      if (key.return && key.meta) {
        dispatch({ type: 'insert', text: '\n' })
        return
      }
      if (key.return) {
        onSubmit(state.value)
        return
      }
      if (key.backspace || key.delete) {
        dispatch({ type: 'backspace' })
        return
      }
      if (key.upArrow) {
        // 一番上の行での↑は履歴(複数行の途中では従来どおり行移動)
        if (onHistoryUp && cursorRowCol(state.value, state.cursor, availableWidth).row === 0) {
          const value = onHistoryUp(state.value)
          if (value !== undefined) dispatch({ type: 'set', value })
          return
        }
        dispatch({ type: 'move-up', maxWidth: availableWidth })
        return
      }
      if (key.downArrow) {
        if (onHistoryDown && cursorRowCol(state.value, state.cursor, availableWidth).row >= lines.length - 1) {
          const value = onHistoryDown()
          if (value !== undefined) dispatch({ type: 'set', value })
          return
        }
        dispatch({ type: 'move-down', maxWidth: availableWidth })
        return
      }
      if (key.leftArrow) {
        dispatch({ type: 'move-left' })
        return
      }
      if (key.rightArrow) {
        dispatch({ type: 'move-right' })
        return
      }
      if (input) {
        dispatch({ type: 'insert', text: input })
      }
    },
    { isActive: active },
  )

  const left = leftHint?.(state.value)
  // 続きの薄い文字は、末尾まで表示していてカーソルが末尾にあるときだけ(途中に出すと打った文字とずれる)
  const ghost =
    state.cursor === state.value.length && viewStart + shownLines.length >= lines.length ? suggestion?.(state.value) : undefined
  return (
    <Box ref={boxRef} flexDirection="column">
      <Box>
        <Box width={PROMPT_WIDTH} flexShrink={0}>
          <Text color="cyan">{PROMPT}</Text>
        </Box>
        <Text>
          {shownLines.map((line) => (line === '' && !ghost ? ' ' : line)).join('\n')}
          {ghost ? <Text dimColor>{ghost}</Text> : null}
        </Text>
      </Box>
      <Text> </Text>
      {left !== undefined ? (
        <Box justifyContent="space-between">
          <Text color="gray" wrap="truncate-end">
            {left}
          </Text>
          <Box flexShrink={0} marginLeft={1}>
            <Text dimColor>{state.value.length}/300文字</Text>
          </Box>
        </Box>
      ) : (
        <Box justifyContent="flex-end">
          <Text dimColor wrap="truncate-end">
            {state.value.length}/300文字 {typeof hint === 'function' ? hint(state.value) : hint}
          </Text>
        </Box>
      )}
    </Box>
  )
}
