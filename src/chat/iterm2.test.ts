import { describe, expect, it } from 'vitest'
import { imageBackend, iterm2PlaceAt } from './iterm2.js'

describe('iterm2PlaceAt', () => {
  it('カーソルを保存して絶対位置へ移り、列数×行数ぴったり(縦横比は保たない)で画像を置き、カーソルを戻す', () => {
    expect(iterm2PlaceAt({ row: 4, col: 2 }, { cols: 10, rows: 3 }, { base64: 'QUJD', size: 3 })).toBe(
      '\x1b7\x1b[5;3H\x1b]1337;File=inline=1;size=3;width=10;height=3;preserveAspectRatio=0:QUJD\x07\x1b8',
    )
  })
})

describe('imageBackend', () => {
  it('kitty対応ならkitty(Rexなど)', () => {
    expect(imageBackend({ supportsKittyGraphics: true, supportsITerm2Graphics: true }, { TERM_PROGRAM: 'rex' })).toBe('kitty')
  })

  it('WezTerm・iTerm2・Warpは、kitty対応でもiTerm2方式(画像が文字の下に置かれ、kittyだと描き直しで消えるため)', () => {
    for (const TERM_PROGRAM of ['WezTerm', 'iTerm.app', 'WarpTerminal']) {
      expect(imageBackend({ supportsKittyGraphics: true, supportsITerm2Graphics: true }, { TERM_PROGRAM })).toBe('iterm2')
    }
  })

  it('iTerm2方式だけ対応ならiTerm2方式', () => {
    expect(imageBackend({ supportsITerm2Graphics: true }, {})).toBe('iterm2')
  })

  it('どちらにも対応していなければink-pictureに任せる', () => {
    expect(imageBackend({}, {})).toBe('fallback')
  })
})
