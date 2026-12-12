import React, { useEffect, useRef, useState } from 'react'
import { Box, useStdout } from 'ink'
import type { DOMElement } from 'ink'
import { iterm2PlaceAt } from '../iterm2.js'
import { screenTopRow } from '../kitty.js'
import { layoutPosition } from './KittyImage.js'

// iTerm2方式の画像は文字の下(セル)に置かれ、Inkが画面を書き直すたびに消える。
// そのためInkが1画面を書き出すたびに、見えている画像を置き直す。
const painters = new Set<() => void>()
let scheduled = false

// Inkの描画後に呼ぶ(render()のonRender)。onRenderは書き出しの直前に呼ばれるので、書き出しの後まで遅らせる
export function scheduleITerm2Repaint(): void {
  if (scheduled || painters.size === 0) return
  scheduled = true
  setImmediate(() => {
    scheduled = false
    for (const paint of painters) paint()
  })
}

// 画像データはURLごとに1回だけ取る。毎回送り直すので、PNGより1桁小さいJPEGのまま使う
interface ImageData {
  base64: string
  size: number
}
const MAX_IMAGES = 100
const cache = new Map<string, Promise<ImageData>>()

export function loadITerm2Image(url: string): Promise<ImageData> {
  const hit = cache.get(url)
  if (hit) return hit
  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.arrayBuffer()
    })
    .then((buf) => ({ base64: Buffer.from(buf).toString('base64'), size: buf.byteLength }))
  promise.catch(() => cache.delete(url))
  cache.set(url, promise)
  if (cache.size > MAX_IMAGES) cache.delete(cache.keys().next().value!)
  return promise
}

// iTerm2方式の画像。画面上の絶対位置に、cols列×rows行ぴったりの大きさで置く
export function ITerm2Image({ url, cols, rows }: { url: string; cols: number; rows: number }) {
  const ref = useRef<DOMElement>(null)
  const { stdout } = useStdout()
  const [data, setData] = useState<ImageData>()
  const sizeRef = useRef({ cols, rows })
  sizeRef.current = { cols, rows }

  useEffect(() => {
    let cancelled = false
    // 差し替え(サムネイル→元画像など)の間は前の画像を出したままにする
    loadITerm2Image(url)
      .then((d) => {
        if (!cancelled) setData(d)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [url])

  useEffect(() => {
    if (!data) return
    const paint = () => {
      if (!ref.current) return
      const pos = layoutPosition(ref.current)
      const top = screenTopRow(pos.appHeight, stdout.rows || 24)
      stdout.write(iterm2PlaceAt({ row: top + pos.row, col: pos.col }, sizeRef.current, data))
    }
    painters.add(paint)
    paint()
    return () => {
      painters.delete(paint)
    }
  }, [data, stdout])

  return <Box ref={ref} width={cols} height={rows} />
}
