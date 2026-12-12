import React, { useEffect, useRef, useState } from 'react'
import { Box, useStdout } from 'ink'
import type { DOMElement } from 'ink'
import { kittyDeleteImage, kittyDeletePlacement, kittyPlaceAt, kittyTransmitPng, pngUrl, screenTopRow } from '../kitty.js'

// 端末へ送った画像。URLごとに1回だけ送り(PNGは1枚1MB近いことがある)、表示する場所ごとにplacementを分ける
const MAX_IMAGES = 100
const transmitted = new Map<string, Promise<number>>()
let nextImageId = 100000 + Math.floor(Math.random() * 100000)
let nextPlacement = 1

function transmit(url: string, write: (s: string) => void): Promise<number> {
  const hit = transmitted.get(url)
  if (hit) return hit
  const promise = fetch(pngUrl(url))
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.arrayBuffer()
    })
    .then((buf) => {
      const id = nextImageId++
      for (const chunk of kittyTransmitPng(id, Buffer.from(buf).toString('base64'))) write(chunk)
      return id
    })
  promise.catch(() => transmitted.delete(url))
  transmitted.set(url, promise)
  // 古いものから端末側のデータごと消す(表示中のものは次に出すとき送り直される)
  if (transmitted.size > MAX_IMAGES) {
    const [oldUrl, oldId] = transmitted.entries().next().value!
    transmitted.delete(oldUrl)
    oldId.then((id) => write(kittyDeleteImage(id))).catch(() => {})
  }
  return promise
}

// 表示する前に端末へ送っておく(送り終えたら解決する)
export function preloadKittyImage(url: string, write: (s: string) => void): Promise<number> {
  return transmit(url, write)
}

// Inkの描画ツリー上での位置(0始まりの行・列)と、アプリ全体の高さ
export function layoutPosition(node: DOMElement): { row: number; col: number; appHeight: number } {
  let row = 0
  let col = 0
  let appHeight = 0
  let current: DOMElement | undefined = node
  while (current) {
    if (current.yogaNode) {
      row += current.yogaNode.getComputedTop()
      col += current.yogaNode.getComputedLeft()
      appHeight = current.yogaNode.getComputedHeight()
    }
    current = current.parentNode
  }
  return { row, col, appHeight }
}

// kitty対応端末用の画像。画面上の絶対位置に、cols列×rows行ぴったりの大きさで置く
// (カーソル位置にも、端末が申告するセルのピクセル数にも左右されない)。
export function KittyImage({ url, cols, rows }: { url: string; cols: number; rows: number }) {
  const ref = useRef<DOMElement>(null)
  const { stdout } = useStdout()
  const [placement] = useState(() => nextPlacement++)
  const [id, setId] = useState<number>()

  useEffect(() => {
    let cancelled = false
    transmit(url, (s) => stdout.write(s))
      .then((newId) => {
        if (!cancelled) setId(newId)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [url, stdout])

  // 外すとき(スクロールで画面外へ出る・表示を切り替える等)は、この場所の配置だけ消す
  useEffect(() => {
    if (id === undefined) return
    return () => {
      stdout.write(kittyDeletePlacement(id, placement))
    }
  }, [id, placement, stdout])

  // 描画のたびに今の位置へ置き直す(同じid・placementで置くと前の配置は置き換わる)
  useEffect(() => {
    if (id === undefined || !ref.current) return
    const pos = layoutPosition(ref.current)
    const top = screenTopRow(pos.appHeight, stdout.rows || 24)
    stdout.write(kittyPlaceAt(id, placement, { row: top + pos.row, col: pos.col }, { cols, rows }))
  })

  return <Box ref={ref} width={cols} height={rows} />
}
