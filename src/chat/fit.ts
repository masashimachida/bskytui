// 下から高さを積み、画面(available行)に収まる件数を数える。
// 最下部の1件だけで画面を超える場合も、その1件は「表示中」と数え(PageUpの送り幅と最上部判定が
// 0件で詰まらないように)、tallBottomで知らせる。呼び出し側はそのとき上寄せにして名前とIDを見せる。
export function fitFromBottom(heights: number[], available: number): { count: number; tallBottom: boolean } {
  if (heights.length === 0) return { count: 0, tallBottom: false }
  const last = heights[heights.length - 1]
  if (last > available) return { count: 1, tallBottom: true }
  let used = 0
  let count = 0
  for (let i = heights.length - 1; i >= 0; i--) {
    if (used + heights[i] > available) break
    used += heights[i]
    count++
  }
  return { count, tallBottom: false }
}

// 流れの中で画像を描画してよい先頭の位置(この位置以降のエントリに画像を出す)。
// 画像の描画部品は端末へ直接書き込むため、上端で切れているエントリや画面外のエントリに出すと
// 表示が壊れる。画面に全体が収まっている下側のエントリだけに限る。
export function imagesShownFrom(heights: number[], available: number): number {
  const fit = fitFromBottom(heights, available)
  if (fit.tallBottom) return heights.length
  return heights.length - fit.count
}
