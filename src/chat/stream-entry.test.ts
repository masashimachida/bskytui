import { describe, expect, it } from 'vitest'
import { imageLabel } from './stream-entry.js'
import type { PostSummary } from '../api/types.js'

const base: PostSummary = {
  uri: 'at://p/a',
  cid: 'c',
  author: { did: 'did:plc:a', handle: 'a' },
  text: '',
  createdAt: '2026-08-01T00:00:00.000Z',
  images: [],
  hasVideo: false,
  replyCount: 0,
  repostCount: 0,
  likeCount: 0,
}
const img = { thumbUrl: 't', fullsizeUrl: 'f', alt: '' }

describe('imageLabel', () => {
  it('画像も動画もなければundefined', () => {
    expect(imageLabel(base)).toBeUndefined()
  })
  it('画像N枚', () => {
    expect(imageLabel({ ...base, images: [img, img] })).toBe('[画像2枚]')
  })
  it('動画', () => {
    expect(imageLabel({ ...base, hasVideo: true })).toBe('[動画]')
  })
})
