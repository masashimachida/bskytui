import type { ImageBackend } from './iterm2.js'

// 名前の行の先頭に置くアバターの大きさ(2列×1行。文字のマスは縦長なので、ほぼ正方形になる)
export const AVATAR_COLS = 2
export const AVATAR_ROWS = 1

// 2マスに縮めて出すので、Blueskyの画像配信の小さい版を使う(元の版の数十分の一の大きさ)
export function avatarThumbUrl(url: string): string {
  return url.replace('/img/avatar/', '/img/avatar_thumbnail/')
}

// 位置と大きさを正確に指定できる自前の描画のときだけ出す。ink-pictureでは1行の中に
// 文字と並べて置くとずれるため出さず、場所も取らない
export function showsAvatar(backend: ImageBackend, inlineImages: boolean): boolean {
  return inlineImages && backend !== 'fallback'
}
