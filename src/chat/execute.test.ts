import { describe, expect, it, vi } from 'vitest'
import { deleteById, execute } from './execute.js'
import { createTypableMap } from './typable-map.js'
import { parseInput } from './parse-input.js'
import type { ExecuteContext } from './execute.js'
import type { AtpClient } from '../api/atp-client.js'
import type { Author, PostSummary } from '../api/types.js'

const me: Author = { did: 'did:plc:me', handle: 'me.bsky.social' }
const bob: Author = { did: 'did:plc:bob', handle: 'bob.bsky.social' }

function post(uri: string, extra: Partial<PostSummary> = {}): PostSummary {
  return {
    uri,
    cid: `cid-${uri}`,
    author: bob,
    text: 'text',
    createdAt: '2026-08-01T00:00:00.000Z',
    images: [],
    hasVideo: false,
    replyCount: 0,
    repostCount: 0,
    likeCount: 0,
    ...extra,
  }
}

function fakeClient(overrides: Partial<AtpClient> = {}): AtpClient {
  return {
    post: vi.fn(async () => ({ uri: 'at://new/1', cid: 'cnew' })),
    like: vi.fn(async () => ({ uri: 'at://like/1' })),
    deleteLike: vi.fn(async () => undefined),
    repost: vi.fn(async () => ({ uri: 'at://repost/1' })),
    deleteRepost: vi.fn(async () => undefined),
    deletePost: vi.fn(async () => undefined),
    follow: vi.fn(async () => ({ uri: 'at://follow/1', cid: 'c' })),
    deleteFollow: vi.fn(async () => undefined),
    getPreferences: vi.fn(async () => ({ savedFeeds: [] })),
    updateSeenNotifications: vi.fn(async () => undefined),
    ...overrides,
  } as unknown as AtpClient
}

function ctx(overrides: Partial<ExecuteContext> = {}): ExecuteContext {
  return {
    client: fakeClient(),
    typableMap: createTypableMap(),
    view: { name: 'timeline' },
    me,
    confirmDelete: true,
    now: () => 1_000_000,
    openUrl: vi.fn(async () => {}),
    refresh: vi.fn(async () => 0),
    ...overrides,
  }
}

const run = (input: string, c: ExecuteContext) => execute(parseInput(input), c)

describe('execute', () => {
  it('未知のIDはエラーで入力保持', async () => {
    const result = await run('/like zzz', ctx())
    expect(result).toEqual({ ok: false, status: 'IDが見つかりません: zzz', effects: [] })
  })

  it('ユーザーIDに/likeはエラー', async () => {
    const c = ctx()
    const id = c.typableMap.idFor({ kind: 'user', author: bob })
    const result = await run(`/like ${id}`, c)
    expect(result).toEqual({ ok: false, status: `このIDは投稿ではありません: ${id}`, effects: [] })
  })

  it('/likeはいいねして数を反映し、もう一度で取り消す', async () => {
    const c = ctx()
    const id = c.typableMap.idFor({ kind: 'post', post: post('at://p/a') })
    const r1 = await run(`/like ${id}`, c)
    expect(r1.ok).toBe(true)
    expect(r1.status).toBe(`いいねしました: ${id}`)
    expect(r1.effects).toEqual([{ type: 'update-post', post: expect.objectContaining({ uri: 'at://p/a', likeCount: 1, viewerLikeUri: 'at://like/1' }) }])
    const r2 = await run(`/like ${id}`, c)
    expect(r2.status).toBe(`いいねを取り消しました: ${id}`)
  })

  it('/rpはリポストする', async () => {
    const c = ctx()
    const id = c.typableMap.idFor({ kind: 'post', post: post('at://p/a') })
    const r = await run(`/rp ${id}`, c)
    expect(r.status).toBe(`リポストしました: ${id}`)
  })

  it('返信への返信ではrootを返信先のrootから引き継ぐ', async () => {
    const c = ctx()
    const target = post('at://p/reply', { replyRef: { root: { uri: 'at://p/root', cid: 'cid-root' }, parent: { uri: 'at://p/x', cid: 'c' } } })
    const id = c.typableMap.idFor({ kind: 'post', post: target })
    const r = await run(`/reply ${id} わかる`, c)
    expect(c.client.post).toHaveBeenCalledWith(
      expect.objectContaining({
        text: 'わかる',
        reply: { root: { uri: 'at://p/root', cid: 'cid-root' }, parent: { uri: 'at://p/reply', cid: 'cid-at://p/reply' } },
      }),
    )
    expect(r.status).toBe('返信しました')
    expect(r.effects).toEqual([
      { type: 'own-post', post: expect.objectContaining({ uri: 'at://new/1', text: 'わかる', author: me }), replyToHandle: 'bob.bsky.social' },
    ])
  })

  it('返信でない投稿への返信ではroot=parent=対象', async () => {
    const c = ctx()
    const id = c.typableMap.idFor({ kind: 'post', post: post('at://p/a') })
    await run(`/reply ${id} hi`, c)
    expect(c.client.post).toHaveBeenCalledWith(
      expect.objectContaining({ reply: { root: { uri: 'at://p/a', cid: 'cid-at://p/a' }, parent: { uri: 'at://p/a', cid: 'cid-at://p/a' } } }),
    )
  })

  it('新規投稿は成功でown-post、失敗で入力保持', async () => {
    const ok = await run('こんにちは', ctx())
    expect(ok).toMatchObject({ ok: true, status: '投稿しました', effects: [{ type: 'own-post' }] })
    const ng = await run('こんにちは', ctx({ client: fakeClient({ post: vi.fn(async () => Promise.reject(new Error('x'))) }) }))
    expect(ng).toEqual({ ok: false, status: '投稿に失敗しました — 入力内容は保持されています', effects: [] })
  })

  it('/quoteは引用付きで投稿する', async () => {
    const c = ctx()
    const id = c.typableMap.idFor({ kind: 'post', post: post('at://p/a') })
    const r = await run(`/quote ${id} すごい`, c)
    expect(c.client.post).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'すごい', embed: { $type: 'app.bsky.embed.record', record: { uri: 'at://p/a', cid: 'cid-at://p/a' } } }),
    )
    expect(r.status).toBe('引用しました')
  })

  describe('/delete', () => {
    it('confirmDeleteなら、y/nの確認を求めるだけで削除しない', async () => {
      const c = ctx()
      const id = c.typableMap.idFor({ kind: 'post', post: post('at://p/mine', { author: me }) })
      const r = await run(`/delete ${id}`, c)
      expect(r).toEqual({ ok: true, effects: [{ type: 'ask-delete', id }] })
      expect(c.client.deletePost).not.toHaveBeenCalled()
    })

    it('確認でyを押したら(deleteById)削除する', async () => {
      const c = ctx()
      const id = c.typableMap.idFor({ kind: 'post', post: post('at://p/mine', { author: me }) })
      const r = await deleteById(id, c)
      expect(c.client.deletePost).toHaveBeenCalledWith('at://p/mine')
      expect(r).toEqual({ ok: true, status: '削除しました', effects: [{ type: 'remove-post', uri: 'at://p/mine' }] })
    })

    it('confirmDelete:falseなら1回目で削除', async () => {
      const c = ctx({ confirmDelete: false })
      const id = c.typableMap.idFor({ kind: 'post', post: post('at://p/mine', { author: me }) })
      await run(`/delete ${id}`, c)
      expect(c.client.deletePost).toHaveBeenCalledWith('at://p/mine')
    })

    it('他人の投稿は削除できない', async () => {
      const c = ctx()
      const id = c.typableMap.idFor({ kind: 'post', post: post('at://p/bobs') })
      expect(await run(`/delete ${id}`, c)).toEqual({ ok: false, status: '自分の投稿のみ削除できます', effects: [] })
    })
  })

  it('/followはプロフィール表示中のみ', async () => {
    expect(await run('/follow', ctx())).toEqual({ ok: false, status: 'プロフィール表示中のみ使えます', effects: [] })
  })

  it('/followはプロフィールのユーザーをフォローする', async () => {
    const profile = { author: bob, followersCount: 0, followsCount: 0, postsCount: 0, muted: false }
    const c = ctx({ view: { name: 'profile', actor: bob.did }, profile })
    const r = await run('/follow', c)
    expect(c.client.follow).toHaveBeenCalledWith(bob.did)
    expect(r).toMatchObject({ ok: true, status: 'フォローしました', effects: [{ type: 'update-profile', profile: { followingUri: 'at://follow/1' } }] })
  })

  it('/imgは画像がなければエラー、あれば画像表示', async () => {
    const c = ctx()
    const noImg = c.typableMap.idFor({ kind: 'post', post: post('at://p/a') })
    expect(await run(`/img ${noImg}`, c)).toEqual({ ok: false, status: `画像がありません: ${noImg}`, effects: [] })
    const images = [{ thumbUrl: 't', fullsizeUrl: 'f', alt: '' }]
    const withImg = c.typableMap.idFor({ kind: 'post', post: post('at://p/b', { images }) })
    expect(await run(`/img ${withImg}`, c)).toEqual({ ok: true, effects: [{ type: 'open-images', images }] })
  })

  it('/openはリンクカードがなければエラー、あれば開く', async () => {
    const c = ctx()
    const noLink = c.typableMap.idFor({ kind: 'post', post: post('at://p/a') })
    expect(await run(`/open ${noLink}`, c)).toEqual({ ok: false, status: `リンクがありません: ${noLink}`, effects: [] })
    const withLink = c.typableMap.idFor({
      kind: 'post',
      post: post('at://p/b', { linkCard: { uri: 'https://example.com', title: 't', description: '' } }),
    })
    expect((await run(`/open ${withLink}`, c)).ok).toBe(true)
    expect(c.openUrl).toHaveBeenCalledWith('https://example.com')
  })

  it('表示切替コマンド', async () => {
    expect(await run('/tl', ctx())).toEqual({ ok: true, effects: [{ type: 'navigate', mode: 'reset', view: { name: 'timeline' } }] })
    expect(await run('/notif', ctx())).toEqual({ ok: true, effects: [{ type: 'navigate', mode: 'reset', view: { name: 'notifications' } }] })
    expect(await run('/back', ctx())).toEqual({ ok: true, effects: [{ type: 'back' }] })
    const c = ctx()
    const id = c.typableMap.idFor({ kind: 'post', post: post('at://p/a') })
    expect(await run(`/thread ${id}`, c)).toEqual({ ok: true, effects: [{ type: 'navigate', mode: 'push', view: { name: 'thread', uri: 'at://p/a' } }] })
  })

  it('/profileは引数なしで自分、投稿IDで著者、それ以外はハンドル', async () => {
    const c = ctx()
    const id = c.typableMap.idFor({ kind: 'post', post: post('at://p/a') })
    expect((await run('/profile', c)).effects).toEqual([{ type: 'navigate', mode: 'push', view: { name: 'profile', actor: me.did } }])
    expect((await run(`/profile ${id}`, c)).effects).toEqual([{ type: 'navigate', mode: 'push', view: { name: 'profile', actor: bob.did } }])
    expect((await run('/profile @carol.bsky.social', c)).effects).toEqual([
      { type: 'navigate', mode: 'push', view: { name: 'profile', actor: 'carol.bsky.social' } },
    ])
  })

  it('/feed 名前は保存済みフィードの表示名で解決する', async () => {
    const client = fakeClient({
      getPreferences: vi.fn(async () => ({ savedFeeds: [{ type: 'feed', value: 'at://f/1', pinned: true }] })) as never,
      app: { bsky: { feed: { getFeedGenerators: vi.fn(async () => ({ data: { feeds: [{ uri: 'at://f/1', displayName: 'Discover', creator: { handle: 'bsky.app' } }] } })) } } } as never,
    })
    const r = await run('/feed disc', ctx({ client }))
    expect(r.effects).toEqual([{ type: 'navigate', mode: 'push', view: { name: 'feed', uri: 'at://f/1', displayName: 'Discover' } }])
  })

  it('/notifは通知を既読にする(I1)', async () => {
    const c = ctx()
    await run('/notif', c)
    expect(c.client.updateSeenNotifications).toHaveBeenCalled()
  })

  it('/notifは既読化に失敗しても表示は切り替える', async () => {
    const c = ctx({ client: fakeClient({ updateSeenNotifications: vi.fn(async () => Promise.reject(new Error('x'))) }) })
    expect((await run('/notif', c)).effects).toEqual([{ type: 'navigate', mode: 'reset', view: { name: 'notifications' } }])
  })

  it('/helpはコマンド一覧を重ねて表示する', async () => {
    const r = await run('/help', ctx())
    expect(r.ok).toBe(true)
    expect(r.effects).toEqual([{ type: 'show-overlay', title: 'ヘルプ', lines: expect.arrayContaining([expect.stringContaining('/reply (/r) ID 本文')]) }])
  })

  it('/feed(引数なし)は保存済みフィード一覧を重ねて表示する', async () => {
    const client = fakeClient({
      getPreferences: vi.fn(async () => ({ savedFeeds: [{ type: 'feed', value: 'at://f/1', pinned: true }] })) as never,
      app: { bsky: { feed: { getFeedGenerators: vi.fn(async () => ({ data: { feeds: [{ uri: 'at://f/1', displayName: 'Discover', creator: { handle: 'bsky.app' } }] } })) } } } as never,
    })
    const r = await run('/feed', ctx({ client }))
    expect(r.effects).toEqual([{ type: 'show-overlay', title: '保存済みフィード', lines: [expect.stringMatching(/^[a-z]{3,4}  Discover  — @bsky\.app$/), '', '/feed 名前 または /feed ID で表示'] }])
  })

  describe('/refresh', () => {
    it('新着が足されたら件数を出す', async () => {
      const refresh = vi.fn(async () => 3)
      expect(await run('/refresh', ctx({ refresh }))).toEqual({ ok: true, status: '新着3件', effects: [] })
      expect(refresh).toHaveBeenCalled()
    })

    it('新着がなければそう出す', async () => {
      expect((await run('/refresh', ctx({ refresh: vi.fn(async () => 0) }))).status).toBe('新着はありません')
    })

    it('取り直す表示(スレッド・プロフィール)では更新しましたと出す', async () => {
      expect((await run('/refresh', ctx({ refresh: vi.fn(async () => undefined) }))).status).toBe('更新しました')
    })

    it('失敗したらエラー', async () => {
      const refresh = vi.fn(async () => {
        throw new Error('x')
      })
      expect(await run('/refresh', ctx({ refresh }))).toEqual({ ok: false, status: '更新に失敗しました', effects: [] })
    })
  })

  it('/exitで終了する', async () => {
    expect(await run('/exit', ctx())).toEqual({ ok: true, effects: [{ type: 'quit' }] })
  })

  it('パースエラーはそのままステータスに出す', async () => {
    expect(await run('/foo', ctx())).toEqual({ ok: false, status: '不明なコマンド: /foo — /help で一覧', effects: [] })
  })
})
