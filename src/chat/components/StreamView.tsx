import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Box, Text, measureElement } from 'ink'
import type { DOMElement } from 'ink'
import { StreamPost } from './StreamPost.js'
import { StreamNotification } from './StreamNotification.js'
import { fitFromBottom, imagesShownFrom } from '../fit.js'
import type { StreamEntry } from '../stream-entry.js'
import type { ScrollState } from '../scroll-state.js'
import type { TypableMap } from '../typable-map.js'
import type { ImageSize } from './Thumbnails.js'

// 描画件数の安全上限。可変高さのエントリを下から積むため、画面に収まる件数より十分多めに描画し
// 上側をoverflowで切る。
const MAX_RENDER_COUNT = 40
// スクロール等の後、画像を出すまで待つ時間
const IMAGE_SETTLE_MS = 300

function EntryView({
  entry,
  typableMap,
  showImages,
  imageSize,
}: {
  entry: StreamEntry
  typableMap: TypableMap
  showImages: boolean
  imageSize?: ImageSize
}) {
  if (entry.kind === 'post') {
    const it = entry.item
    return (
      <StreamPost
        post={it.post}
        typableMap={typableMap}
        repostedByHandle={it.repostedBy?.handle}
        replyToHandle={it.connectsToNext ? undefined : it.replyToHandle}
        isContext={it.connectsToNext}
        showImages={showImages}
        imageSize={imageSize}
      />
    )
  }
  if (entry.kind === 'notification') return <StreamNotification item={entry.item} typableMap={typableMap} showImages={showImages} imageSize={imageSize} />
  return (
    <Box flexDirection="column" marginBottom={1}>
      {entry.lines.map((line, i) => (
        <Text key={i} color="#9a9a9a">
          {line === '' ? ' ' : line}
        </Text>
      ))}
    </Box>
  )
}

// 区切り線はエントリと同じBoxの中に描き、高さの計測にも含める(エントリ数は変えないのでスクロール位置に影響しない)
function NewDivider() {
  return (
    <Box marginBottom={1}>
      <Text color="#FFA500">── ここから新着 </Text>
      {/* 残りの幅いっぱいに線を伸ばす(長い文字列を切ると末尾に「…」が付くため、上枠線で描く) */}
      <Box flexGrow={1} borderStyle="single" borderColor="#FFA500" borderTop borderBottom={false} borderLeft={false} borderRight={false} />
    </Box>
  )
}

// チャットと同じく下端基準で積む表示。scroll.offset件を下から隠し、その上の最大MAX_RENDER_COUNT件を
// justifyContent="flex-end"で下寄せに描画、収まらない上側はoverflowYで切る。
export function StreamView({
  entries,
  scroll,
  availableRows,
  typableMap,
  newDividerIndex,
  imageSize,
  onVisibleCountChange,
}: {
  entries: StreamEntry[]
  // このエントリの手前に「ここから新着」の線を引く(なければundefined)
  newDividerIndex?: number
  // 画像の大きさの上限(スレッドでは大きく)
  imageSize?: ImageSize
  scroll: ScrollState
  availableRows: number
  typableMap: TypableMap
  onVisibleCountChange: (n: number) => void
}) {
  const end = Math.max(0, entries.length - scroll.offset)
  const start = Math.max(0, end - MAX_RENDER_COUNT)
  const visible = entries.slice(start, end)
  const refs = useRef<(DOMElement | null)[]>([])
  const lastReported = useRef(-1)
  // 最下部の1件だけで画面を超えるときは上寄せにして、その投稿の名前とIDを見せる
  const [tallBottom, setTallBottom] = useState(false)
  // 画像を出してよいエントリの先頭位置(visible内の添字)。画面に全体が収まっている下側だけ
  const [imagesFrom, setImagesFrom] = useState(Number.MAX_SAFE_INTEGER)
  // スクロール・新着の追加・画面サイズの変化の直後は画像を出さず、落ち着いてから出す
  // (画像部品の直接書き込みとInkの描画が重なると文字が欠けるため)
  const [settled, setSettled] = useState(false)
  const layoutKey = `${scroll.offset}:${entries.length}:${availableRows}`
  useEffect(() => {
    setSettled(false)
    const timer = setTimeout(() => setSettled(true), IMAGE_SETTLE_MS)
    return () => clearTimeout(timer)
  }, [layoutKey])

  // 下から高さを積み、画面に収まっている件数を数える(PageUpの送り幅と最上部判定に使う)
  useLayoutEffect(() => {
    const heights: number[] = []
    for (let i = 0; i < visible.length; i++) {
      const el = refs.current[i]
      heights.push(el ? measureElement(el).height : 0)
    }
    const fit = fitFromBottom(heights, availableRows)
    if (fit.tallBottom !== tallBottom) setTallBottom(fit.tallBottom)
    const from = imagesShownFrom(heights, availableRows)
    if (from !== imagesFrom) setImagesFrom(from)
    if (fit.count !== lastReported.current) {
      lastReported.current = fit.count
      onVisibleCountChange(fit.count)
    }
  })

  return (
    <Box flexDirection="column" height={availableRows} justifyContent={tallBottom ? 'flex-start' : 'flex-end'} overflowY="hidden">
      {(tallBottom ? visible.slice(-1) : visible).map((entry, j, shown) => {
        const i = visible.length - shown.length + j
        return (
        <Box
          key={entry.key}
          flexShrink={0}
          flexDirection="column"
          ref={(el) => {
            refs.current[i] = el
          }}
        >
          {start + i === newDividerIndex && <NewDivider />}
          <EntryView entry={entry} typableMap={typableMap} showImages={settled && !tallBottom && i >= imagesFrom} imageSize={imageSize} />
        </Box>
        )
      })}
    </Box>
  )
}
