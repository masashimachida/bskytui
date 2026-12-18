import { describe, expect, it } from 'vitest'
import { avatarThumbUrl, showsAvatar } from './avatar.js'

describe('avatarThumbUrl', () => {
  it('アバターのURLを小さい版(avatar_thumbnail)に置き換える', () => {
    expect(avatarThumbUrl('https://cdn.bsky.app/img/avatar/plain/did:plc:abc/bafk@jpeg')).toBe(
      'https://cdn.bsky.app/img/avatar_thumbnail/plain/did:plc:abc/bafk@jpeg',
    )
  })

  it('形の違うURLはそのまま使う', () => {
    expect(avatarThumbUrl('https://example.com/a.jpg')).toBe('https://example.com/a.jpg')
  })
})

describe('showsAvatar', () => {
  it('自前の描画(kitty・iTerm2)ができ、画像を出す設定なら出す', () => {
    expect(showsAvatar('kitty', true)).toBe(true)
    expect(showsAvatar('iterm2', true)).toBe(true)
  })

  it('画像を出さない設定なら出さない', () => {
    expect(showsAvatar('kitty', false)).toBe(false)
  })

  it('自前の描画ができない端末では出さない(場所も取らない)', () => {
    expect(showsAvatar('fallback', true)).toBe(false)
  })
})
