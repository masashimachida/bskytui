// kittyグラフィックスプロトコルで画像を描くための部品(制御文字列の組み立てなど)。
// ink-pictureは「今のカーソル位置から何行上」で画像を置くが、Inkは描画のたびにカーソルを入力欄へ動かすため
// 画像が上にずれる。また大きさをピクセル数まかせにするため、端末が申告するセルの大きさと実際がずれると
// 画像が小さく/大きくなる。ここでは画面上の絶対位置に、列数・行数を指定して置く。

const CHUNK_SIZE = 4096

// kittyはPNGしか直接受け付けない。Blueskyの画像配信は末尾の@jpeg等で形式を選べるので@pngにする
export function pngUrl(url: string): string {
  if (/@(jpeg|png|webp)$/.test(url)) return url.replace(/@(jpeg|png|webp)$/, '@png')
  return `${url}@png`
}

// PNG(base64)を送る。表示はしない(a=t)。大きいので4096文字ずつに分ける
export function kittyTransmitPng(id: number, base64: string): string[] {
  const chunks: string[] = []
  for (let i = 0; i < base64.length; i += CHUNK_SIZE) chunks.push(base64.slice(i, i + CHUNK_SIZE))
  if (chunks.length === 0) chunks.push('')
  return chunks.map((chunk, i) => {
    const more = i < chunks.length - 1 ? 1 : 0
    return i === 0 ? `\x1b_Gf=100,a=t,i=${id},q=2,m=${more};${chunk}\x1b\\` : `\x1b_Gm=${more};${chunk}\x1b\\`
  })
}

// 送った画像(id)を、画面上の絶対位置(0始まり)に、cols列×rows行の大きさで置く。
// 同じ画像を複数の場所に出せるよう、置く場所ごとにplacement番号を分ける。同じid・placementで置き直すと
// 前の配置は置き換わる。カーソルは保存・復元し、Inkの描画位置を乱さない
export function kittyPlaceAt(
  id: number,
  placement: number,
  at: { row: number; col: number },
  size: { cols: number; rows: number },
): string {
  return `\x1b7\x1b[${at.row + 1};${at.col + 1}H\x1b_Ga=p,i=${id},p=${placement},c=${size.cols},r=${size.rows},C=1,q=2\x1b\\\x1b8`
}

export function kittyDeletePlacement(id: number, placement: number): string {
  return `\x1b_Ga=d,d=i,i=${id},p=${placement},q=2\x1b\\`
}

export function kittyDeleteImage(id: number): string {
  return `\x1b_Ga=d,d=I,i=${id},q=2\x1b\\`
}

// Inkの出力の先頭が画面の何行目にあるか(0始まり)。Inkは出力の後に改行を1つ足す(出力が端末の高さ以上なら足さない)。
// 出力は画面の下に詰まっている前提(このアプリは画面いっぱいに描くので常にそうなる)
export function screenTopRow(appHeight: number, terminalRows: number): number {
  const lines = appHeight >= terminalRows ? appHeight : appHeight + 1
  return terminalRows - lines
}

// ink-pictureの判定に合わせ、kitty対応でも iTerm2・Warp・WezTerm では使わない
export function prefersKitty(info: { supportsKittyGraphics?: boolean }, env: { TERM_PROGRAM?: string }): boolean {
  if (!info.supportsKittyGraphics) return false
  return !['iTerm.app', 'WarpTerminal', 'WezTerm'].includes(env.TERM_PROGRAM ?? '')
}
