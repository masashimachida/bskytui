import { describe, expect, it } from 'vitest'
import { flattenThread } from './thread.js'

const rawPost = {
  uri: 'at://p/x',
  cid: 'cid',
  author: { did: 'did:plc:a', handle: 'a.bsky.social' },
  record: { text: 'hello', createdAt: '2026-08-01T00:00:00.000Z' },
}
const node = (uri: string, extra: object = {}) => ({ post: { ...rawPost, uri }, ...extra })

describe('flattenThread', () => {
  it('親の連鎖→本体→返信(深さ優先)の順に並べ、currentIndexは本体の位置', () => {
    const thread = node('at://p/cur', {
      parent: node('at://p/parent', { parent: node('at://p/root') }),
      replies: [node('at://p/r1', { replies: [node('at://p/r1-1')] }), node('at://p/r2')],
    })
    const { posts, currentIndex } = flattenThread(thread)
    expect(posts.map((p) => p.uri)).toEqual(['at://p/root', 'at://p/parent', 'at://p/cur', 'at://p/r1', 'at://p/r1-1', 'at://p/r2'])
    expect(currentIndex).toBe(2)
  })

  it('notFound等のpostを持たないノードは除外する', () => {
    const thread = node('at://p/cur', { parent: { notFound: true }, replies: [{ blocked: true }, node('at://p/r1')] })
    const { posts, currentIndex } = flattenThread(thread)
    expect(posts.map((p) => p.uri)).toEqual(['at://p/cur', 'at://p/r1'])
    expect(currentIndex).toBe(0)
  })

  it('スレッド自体がpostを持たなければ空', () => {
    expect(flattenThread({ notFound: true })).toEqual({ posts: [], currentIndex: 0 })
  })
})
