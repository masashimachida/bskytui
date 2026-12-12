const MIN_COLS = 3
const DEFAULT_MAX_COLS = 30
const FALLBACK_COLS = 10
const GAP = 1

type AspectRatio = { width: number; height: number } | undefined

// 指定した行数の高さに、画像の縦横比のままぴったり収まる列数。
// 枠を画像の形に合わせると、縦横比を保って縮めたときの余白(中央寄せ・下に描かれる文字の透け)が出ない。
// 端末の文字セルは正方形ではないため、セルの物理サイズで補正する(不明なら高さ:幅=2:1)。
export function thumbWidth(
  rows: number,
  aspectRatio: AspectRatio,
  cellWidth: number,
  cellHeight: number,
  maxCols: number = DEFAULT_MAX_COLS,
): number {
  if (!aspectRatio || aspectRatio.width <= 0 || aspectRatio.height <= 0) return Math.min(maxCols, FALLBACK_COLS)
  const cellRatio = cellWidth > 0 && cellHeight > 0 ? cellHeight / cellWidth : 2
  const cols = Math.round((rows * cellRatio * aspectRatio.width) / aspectRatio.height)
  return Math.min(maxCols, Math.max(MIN_COLS, cols))
}

// 1投稿の画像を横に並べるときの行数と各画像の列数。最大行数から始め、合計の幅(間隔込み)が
// 画面に収まるまで全部そろえて行数を減らす。行数は画像の縦横比と画面幅だけで決まり、
// 画像を出す/出さないでは変わらないので、投稿の高さが揺れない。
export function thumbLayout(
  aspectRatios: AspectRatio[],
  opts: { maxRows: number; maxCols: number; availableCols: number; cellWidth: number; cellHeight: number },
): { rows: number; widths: number[] } {
  // 上限で切り詰める前の列数。これが上限を超えるのに幅だけ切り詰めると、横長の画像が押しつぶされる
  const rawWidthsFor = (rows: number) => aspectRatios.map((ar) => thumbWidth(rows, ar, opts.cellWidth, opts.cellHeight, Infinity))
  const total = (widths: number[]) => widths.reduce((a, b) => a + b, 0) + GAP * Math.max(0, widths.length - 1)
  const fits = (widths: number[]) => total(widths) <= opts.availableCols && widths.every((w) => w <= opts.maxCols)
  let rows = Math.max(1, opts.maxRows)
  let widths = rawWidthsFor(rows)
  while (rows > 1 && !fits(widths)) {
    rows--
    widths = rawWidthsFor(rows)
  }
  // 1行まで減らしても収まらない極端な横長だけは、上限で切り詰める
  return { rows, widths: widths.map((w) => Math.min(w, opts.maxCols)) }
}
