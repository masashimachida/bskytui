import React, { useEffect, useState } from 'react'
import { Box, Text } from 'ink'
import Image, { useTerminalInfo } from 'ink-picture'
import { thumbLayout } from '../thumb-size.js'
import { imageBackend } from '../iterm2.js'
import { KittyImage } from './KittyImage.js'
import { ITerm2Image } from './ITerm2Image.js'
import { useTerminalSize } from '../../navigation/useTerminalSize.js'
import type { ImageAttachment } from '../../api/types.js'

// 画像の大きさの上限。表示によって変える(スレッドでは大きく)
export interface ImageSize {
  maxRows: number
  maxCols: number
}

export const DEFAULT_IMAGE_SIZE: ImageSize = { maxRows: 4, maxCols: 30 }

const GAP = 1
// 画像の下に空ける行。端末によって画像が少し下にはみ出す分を吸収する
const BOTTOM_MARGIN_ROWS = 1

// 非表示にした瞬間に画像をアンマウントすると、画像部品の直接書き込みの後始末がInkの描画と
// 競合して画像が残ることがある。アンマウントだけ1ティック遅らせ、描画サイクルの外で後始末させる。
export function useDelayedUnmount(show: boolean): boolean {
  const [mounted, setMounted] = useState(show)
  useEffect(() => {
    if (show) {
      setMounted(true)
      return
    }
    const timer = setTimeout(() => setMounted(false), 0)
    return () => clearTimeout(timer)
  }, [show])
  return mounted
}

// 流れの中の画像。確保する高さは画像の縦横比と画面幅だけで決め、画像を出す/出さないで
// 投稿の高さが変わらないようにする(高さが変わると流れが跳ね、画面に収まる件数の計算もぶれる)。
export function Thumbnails({ images, show, size }: { images: ImageAttachment[]; show: boolean; size: ImageSize }) {
  const terminalInfo = useTerminalInfo()
  const { columns } = useTerminalSize()
  const mounted = useDelayedUnmount(show)

  // 枠を画像の縦横比に合わせ、縮めたときの左右の余白(中央寄せ)を出さない。横に並べて画面幅を超えるなら全部そろえて縮める
  const layout = thumbLayout(
    images.map((img) => img.aspectRatio),
    {
      maxRows: size.maxRows,
      maxCols: Math.min(size.maxCols, Math.max(1, columns - 1)),
      availableCols: Math.max(1, columns - 1),
      cellWidth: terminalInfo?.cellWidth ?? 0,
      cellHeight: terminalInfo?.cellHeight ?? 0,
    },
  )
  const reservedRows = layout.rows + BOTTOM_MARGIN_ROWS
  // kitty・iTerm2方式の端末では自前の描画(位置・大きさを正確に指定できる)。それ以外はink-picture
  const backend = imageBackend(terminalInfo ?? {}, process.env)

  if (!mounted) {
    return (
      <Box height={reservedRows}>
        <Text color="#666666">[画像{images.length}枚]</Text>
      </Box>
    )
  }
  return (
    <Box height={reservedRows} gap={GAP}>
      {images.map((img, i) => (
        <Box key={`${i}-${img.thumbUrl}`} width={layout.widths[i]} height={layout.rows}>
          {backend === 'kitty' ? (
            <KittyImage url={img.thumbUrl} cols={layout.widths[i]} rows={layout.rows} />
          ) : backend === 'iterm2' ? (
            <ITerm2Image url={img.thumbUrl} cols={layout.widths[i]} rows={layout.rows} />
          ) : (
            // altは枠の中に文字として描かれ、画像の余白から透けて見えるため空白にする
            <Image src={img.thumbUrl} width={layout.widths[i]} height={layout.rows} objectFit="contain" alt=" " />
          )}
        </Box>
      ))}
    </Box>
  )
}
