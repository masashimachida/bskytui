import React from 'react'
import { Box } from 'ink'
import { useTerminalInfo } from 'ink-picture'
import { useConfig } from '../../config/ConfigContext.js'
import { AVATAR_COLS, AVATAR_ROWS, avatarThumbUrl, showsAvatar } from '../avatar.js'
import { imageBackend } from '../iterm2.js'
import { KittyImage } from './KittyImage.js'
import { ITerm2Image } from './ITerm2Image.js'
import { useDelayedUnmount } from './Thumbnails.js'

// 名前の行の先頭のアバター。出せる端末では、画像を出す/出さない(スクロール中など)にかかわらず
// 同じ幅を取り、名前の位置が動かないようにする。アバターの無い人も同じ幅の空白にする
export function Avatar({ url, show }: { url?: string; show: boolean }) {
  const config = useConfig()
  const terminalInfo = useTerminalInfo()
  const backend = imageBackend(terminalInfo ?? {}, process.env)
  const mounted = useDelayedUnmount(show)
  if (!showsAvatar(backend, config.display.inlineImages)) return null
  const src = url ? avatarThumbUrl(url) : undefined
  return (
    <Box width={AVATAR_COLS} height={AVATAR_ROWS} marginRight={1} flexShrink={0}>
      {mounted && src && backend === 'kitty' && <KittyImage url={src} cols={AVATAR_COLS} rows={AVATAR_ROWS} />}
      {mounted && src && backend === 'iterm2' && <ITerm2Image url={src} cols={AVATAR_COLS} rows={AVATAR_ROWS} />}
    </Box>
  )
}
