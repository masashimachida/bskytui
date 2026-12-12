import { describe, expect, it } from 'vitest'
import { kittyDeletePlacement, kittyDeleteImage, kittyPlaceAt, kittyTransmitPng, pngUrl, prefersKitty, screenTopRow } from './kitty.js'

describe('pngUrl', () => {
  it('Blueskyの画像URLの@jpegを@pngに変える(kittyはPNGしか受け付けない)', () => {
    expect(pngUrl('https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:x/bafy@jpeg')).toBe(
      'https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:x/bafy@png',
    )
  })

  it('形式の指定がなければ@pngを付ける', () => {
    expect(pngUrl('https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:x/bafy')).toBe(
      'https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:x/bafy@png',
    )
  })
})

describe('kittyTransmitPng', () => {
  it('最初の塊にだけ指定を付け、続きがある塊はm=1、最後はm=0', () => {
    const chunks = kittyTransmitPng(7, 'A'.repeat(5000))
    expect(chunks).toEqual([
      `\x1b_Gf=100,a=t,i=7,q=2,m=1;${'A'.repeat(4096)}\x1b\\`,
      `\x1b_Gm=0;${'A'.repeat(904)}\x1b\\`,
    ])
  })

  it('1つに収まるならm=0の1塊', () => {
    expect(kittyTransmitPng(7, 'AAAA')).toEqual(['\x1b_Gf=100,a=t,i=7,q=2,m=0;AAAA\x1b\\'])
  })
})

describe('kittyPlaceAt', () => {
  it('カーソルを保存して絶対位置へ移動し、列数・行数を指定して置き、カーソルを戻す', () => {
    // 0始まりの行3・列5 → 1始まりで4;6
    expect(kittyPlaceAt(7, 3, { row: 3, col: 5 }, { cols: 12, rows: 4 })).toBe(
      '\x1b7\x1b[4;6H\x1b_Ga=p,i=7,p=3,c=12,r=4,C=1,q=2\x1b\\\x1b8',
    )
  })
})

describe('kittyDelete', () => {
  it('置いた画像だけ消す(データは残す)', () => {
    expect(kittyDeletePlacement(7, 3)).toBe('\x1b_Ga=d,d=i,i=7,p=3,q=2\x1b\\')
  })
  it('画像のデータごと消す', () => {
    expect(kittyDeleteImage(7)).toBe('\x1b_Ga=d,d=I,i=7,q=2\x1b\\')
  })
})

describe('screenTopRow', () => {
  it('Inkは出力の後に改行を1つ足すので、画面いっぱいなら出力の先頭は画面の0行目', () => {
    // 端末30行、アプリ29行 + 改行 = 30行
    expect(screenTopRow(29, 30)).toBe(0)
  })

  it('出力が端末の高さ以上なら改行は足されず、はみ出した分だけ上にずれる', () => {
    expect(screenTopRow(30, 30)).toBe(0)
    expect(screenTopRow(32, 30)).toBe(-2)
  })

  it('出力が短く画面の下に寄っている場合は、その分下から始まる', () => {
    expect(screenTopRow(9, 30)).toBe(20)
  })
})

describe('prefersKitty', () => {
  it('kitty画像に対応していればkittyを使う', () => {
    expect(prefersKitty({ supportsKittyGraphics: true }, {})).toBe(true)
  })
  it('ink-pictureがkittyを避ける端末(iTerm2・Warp・WezTerm)では使わない', () => {
    expect(prefersKitty({ supportsKittyGraphics: true }, { TERM_PROGRAM: 'WezTerm' })).toBe(false)
  })
  it('対応していなければ使わない', () => {
    expect(prefersKitty({ supportsKittyGraphics: false }, {})).toBe(false)
  })
})
