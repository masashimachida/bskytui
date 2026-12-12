import React, { useEffect, useState } from 'react'
import { Box, Text, useInput, useStdout } from 'ink'
import Image, { useTerminalInfo } from 'ink-picture'
import type { ImageAttachment } from '../api/types.js'
import { imageBackend } from '../chat/iterm2.js'
import type { ImageBackend } from '../chat/iterm2.js'
import { thumbLayout } from '../chat/thumb-size.js'
import { KittyImage, preloadKittyImage } from '../chat/components/KittyImage.js'
import { ITerm2Image, loadITerm2Image } from '../chat/components/ITerm2Image.js'

// kitty・iTerm2方式の端末では自前で描く。ink-pictureは元画像を画面いっぱいのピクセル数へJavaScriptで
// 作り直してから送るため数秒かかる。ここでは取得済みのサムネイルをすぐ大きく出し、
// 元の大きさの画像が届いたら差し替える(拡大縮小は端末側がする)
function ViewImage({
  image,
  cols,
  rows,
  backend,
}: {
  image: ImageAttachment
  cols: number
  rows: number
  backend: Exclude<ImageBackend, 'fallback'>
}) {
  const { stdout } = useStdout()
  const [fullReady, setFullReady] = useState(false)
  useEffect(() => {
    let cancelled = false
    const preload =
      backend === 'kitty' ? preloadKittyImage(image.fullsizeUrl, (s) => stdout.write(s)) : loadITerm2Image(image.fullsizeUrl)
    preload
      .then(() => {
        if (!cancelled) setFullReady(true)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [image.fullsizeUrl, stdout, backend])
  const url = fullReady ? image.fullsizeUrl : image.thumbUrl
  return backend === 'kitty' ? (
    <KittyImage url={url} cols={cols} rows={rows} />
  ) : (
    <ITerm2Image url={url} cols={cols} rows={rows} />
  )
}

const HINT_ROWS = 1
const ALT_TEXT_ROWS = 1
const SAFETY_MARGIN_ROWS = 1

export function ImageViewScreen({
  images,
  initialIndex,
  onBack,
}: {
  images: ImageAttachment[]
  initialIndex: number
  onBack: () => void
}) {
  const [index, setIndex] = useState(initialIndex)
  const { stdout } = useStdout()
  const terminalInfo = useTerminalInfo()

  useInput((input, key) => {
    if (key.escape || input === 'q') {
      onBack()
      return
    }
    if (key.rightArrow) {
      setIndex((i) => Math.min(images.length - 1, i + 1))
      return
    }
    if (key.leftArrow) {
      setIndex((i) => Math.max(0, i - 1))
      return
    }
  })

  if (images.length === 0) return null

  const current = images[Math.min(Math.max(index, 0), images.length - 1)]
  const columns = stdout.columns || 80
  const rows = stdout.rows || 24
  const imageWidth = Math.max(10, columns - 4)
  const pageCounterRows = images.length > 1 ? 1 : 0
  const reservedRows = ALT_TEXT_ROWS + pageCounterRows + HINT_ROWS + SAFETY_MARGIN_ROWS
  const imageHeight = Math.max(5, rows - reservedRows)
  // altテキストに改行が含まれる投稿がある(Blueskyのalt入力は複数行を許容)。
  // wrap="truncate"は横方向の切り詰めのみで改行自体は潰さないため、
  // 改行入りaltだとALT_TEXT_ROWSの想定(1行)を超えてレイアウトが崩れ、
  // ink-pictureのvisibility判定が"partial"になり画像が描画されなくなる。
  const displayAlt = current.alt.replace(/\s*\n+\s*/g, ' ').trim()

  // 縦横比が分かれば、枠いっぱいに収まる大きさを計算して自前で描く
  const backend = imageBackend(terminalInfo ?? {}, process.env)
  const ownLayout =
    current.aspectRatio && backend !== 'fallback'
      ? thumbLayout([current.aspectRatio], {
          maxRows: imageHeight,
          maxCols: imageWidth,
          availableCols: imageWidth,
          cellWidth: terminalInfo?.cellWidth ?? 0,
          cellHeight: terminalInfo?.cellHeight ?? 0,
        })
      : undefined

  return (
    <Box flexDirection="column">
      <Box width={imageWidth} height={imageHeight} justifyContent="center">
        {ownLayout && backend !== 'fallback' ? (
          <ViewImage
            key={current.fullsizeUrl}
            image={current}
            cols={ownLayout.widths[0]}
            rows={ownLayout.rows}
            backend={backend}
          />
        ) : (
          <Image
            src={current.fullsizeUrl}
            width={imageWidth}
            height={imageHeight}
            objectFit="contain"
            alt={displayAlt}
            protocol="kitty"
          />
        )}
      </Box>
      <Text dimColor wrap="truncate">
        {displayAlt}
      </Text>
      {images.length > 1 && (
        <Text dimColor>
          {index + 1}/{images.length}
        </Text>
      )}
      <Text dimColor>←/→:画像切替 Esc/q:戻る</Text>
    </Box>
  )
}
