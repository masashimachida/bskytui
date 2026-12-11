import {
  createPost,
  deletePost,
  fetchSavedFeeds,
  toggleBlock,
  toggleFollow,
  toggleLike,
  toggleMute,
  toggleRepost,
} from '../api/client.js'
import { postWebUrl } from '../api/format.js'
import { isSafeExternalUrl } from '../api/sanitize.js'
import type { AtpClient } from '../api/atp-client.js'
import type { Author, FeedInfo, ImageAttachment, PostSummary, ProfileSummary } from '../api/types.js'
import type { ParsedInput } from './parse-input.js'
import type { TypableMap } from './typable-map.js'
import type { ViewId } from './view.js'

export const DELETE_CONFIRM_WINDOW_MS = 10000

export interface ExecuteContext {
  client: AtpClient
  typableMap: TypableMap
  view: ViewId
  me: Author
  profile?: ProfileSummary
  confirmDelete: boolean
  pendingDelete?: { id: string; at: number }
  now: () => number
  openUrl: (url: string) => Promise<void>
}

export type ExecuteEffect =
  | { type: 'navigate'; mode: 'push' | 'reset'; view: ViewId }
  | { type: 'back' }
  | { type: 'own-post'; post: PostSummary; replyToHandle?: string }
  | { type: 'update-post'; post: PostSummary }
  | { type: 'remove-post'; uri: string }
  | { type: 'update-profile'; profile: ProfileSummary }
  | { type: 'append-info'; lines: string[] }
  | { type: 'open-images'; images: ImageAttachment[] }
  | { type: 'set-pending-delete'; pending?: { id: string; at: number } }
  | { type: 'logout' }
  | { type: 'quit' }

// ok=falseなら呼び出し側は入力欄の内容を保持する
export interface ExecuteResult {
  ok: boolean
  status?: string
  effects: ExecuteEffect[]
}

export const HELP_LINES = [
  'コマンド一覧 (ID は名前の横の英字)',
  '  文字列            新規投稿 (/ で始まる文を投稿するときは // で始める)',
  '  /reply ID 本文    返信            /quote ID 本文   引用',
  '  /like ID          いいね(切替)    /rp ID           リポスト(切替)',
  '  /delete ID        自分の投稿を削除',
  '  /thread ID        スレッド表示    /profile [ID|ハンドル]  プロフィール表示',
  '  /follow /mute /block   表示中プロフィールのユーザーに対して切替',
  '  /open ID          リンクを開く    /web ID          投稿をブラウザで開く',
  '  /img ID           画像を表示',
  '  /tl /notif        タイムライン/通知  /feed [名前|ID]  フィード一覧/表示',
  '  /back             前の表示へ      /help /logout /quit',
  '  PageUp/PageDown   過去へ/最新へスクロール',
]

const fail = (status: string): ExecuteResult => ({ ok: false, status, effects: [] })

function resolvePost(ctx: ExecuteContext, id: string): PostSummary | ExecuteResult {
  const target = ctx.typableMap.resolve(id)
  if (!target) return fail(`IDが見つかりません: ${id}`)
  if (target.kind !== 'post') return fail(`このIDは投稿ではありません: ${id}`)
  return target.post
}

function isResult(v: unknown): v is ExecuteResult {
  return !!v && typeof v === 'object' && 'effects' in v
}

function localPost(ctx: ExecuteContext, ref: { uri: string; cid: string }, text: string, extra: Partial<PostSummary>): PostSummary {
  return {
    uri: ref.uri,
    cid: ref.cid,
    author: ctx.me,
    text,
    createdAt: new Date(ctx.now()).toISOString(),
    images: [],
    hasVideo: false,
    replyCount: 0,
    repostCount: 0,
    likeCount: 0,
    ...extra,
  }
}

async function findFeed(ctx: ExecuteContext, arg: string): Promise<FeedInfo | ExecuteResult> {
  const target = ctx.typableMap.resolve(arg)
  if (target?.kind === 'feed') return target.feed
  let feeds: FeedInfo[]
  try {
    feeds = await fetchSavedFeeds(ctx.client)
  } catch {
    return fail('フィード一覧を取得できませんでした')
  }
  const lower = arg.toLowerCase()
  const found =
    feeds.find((f) => f.displayName.toLowerCase() === lower) ?? feeds.find((f) => f.displayName.toLowerCase().startsWith(lower))
  return found ?? fail(`フィードが見つかりません: ${arg} — /feed で一覧`)
}

export async function execute(parsed: ParsedInput, ctx: ExecuteContext): Promise<ExecuteResult> {
  if (parsed.type === 'empty') return { ok: true, effects: [] }
  if (parsed.type === 'error') return fail(parsed.message)

  if (parsed.type === 'post') {
    try {
      const ref = await createPost(ctx.client, parsed.text)
      return { ok: true, status: '投稿しました', effects: [{ type: 'own-post', post: localPost(ctx, ref, parsed.text, {}) }] }
    } catch {
      return fail('投稿に失敗しました — 入力内容は保持されています')
    }
  }

  const { name, id = '', text = '', arg } = parsed
  switch (name) {
    case 'reply':
    case 'quote': {
      const target = resolvePost(ctx, id)
      if (isResult(target)) return target
      const self = { uri: target.uri, cid: target.cid }
      try {
        if (name === 'reply') {
          const reply = { root: target.replyRef?.root ?? self, parent: self }
          const ref = await createPost(ctx.client, text, reply)
          const post = localPost(ctx, ref, text, { replyRef: reply })
          return { ok: true, status: '返信しました', effects: [{ type: 'own-post', post, replyToHandle: target.author.handle }] }
        }
        const ref = await createPost(ctx.client, text, undefined, self)
        const post = localPost(ctx, ref, text, {
          quotedPost: { status: 'available', author: target.author, text: target.text, createdAt: target.createdAt },
        })
        return { ok: true, status: '引用しました', effects: [{ type: 'own-post', post }] }
      } catch {
        return fail('投稿に失敗しました — 入力内容は保持されています')
      }
    }
    case 'like': {
      const target = resolvePost(ctx, id)
      if (isResult(target)) return target
      try {
        const r = await toggleLike(ctx.client, target)
        const post = { ...target, ...r }
        ctx.typableMap.idFor({ kind: 'post', post })
        return { ok: true, status: r.viewerLikeUri ? `いいねしました: ${id}` : `いいねを取り消しました: ${id}`, effects: [{ type: 'update-post', post }] }
      } catch {
        return fail('いいねに失敗しました')
      }
    }
    case 'rp': {
      const target = resolvePost(ctx, id)
      if (isResult(target)) return target
      try {
        const r = await toggleRepost(ctx.client, target)
        const post = { ...target, ...r }
        ctx.typableMap.idFor({ kind: 'post', post })
        return { ok: true, status: r.viewerRepostUri ? `リポストしました: ${id}` : `リポストを取り消しました: ${id}`, effects: [{ type: 'update-post', post }] }
      } catch {
        return fail('リポストに失敗しました')
      }
    }
    case 'delete': {
      const target = resolvePost(ctx, id)
      if (isResult(target)) return target
      if (target.author.did !== ctx.me.did) return fail('自分の投稿のみ削除できます')
      const now = ctx.now()
      const confirmed =
        !ctx.confirmDelete ||
        (ctx.pendingDelete?.id.toLowerCase() === id.toLowerCase() && now - ctx.pendingDelete.at <= DELETE_CONFIRM_WINDOW_MS)
      if (!confirmed) {
        return { ok: true, status: `もう一度 /delete ${id} で削除`, effects: [{ type: 'set-pending-delete', pending: { id, at: now } }] }
      }
      try {
        await deletePost(ctx.client, target)
        return { ok: true, status: '削除しました', effects: [{ type: 'remove-post', uri: target.uri }, { type: 'set-pending-delete', pending: undefined }] }
      } catch {
        return fail('削除に失敗しました')
      }
    }
    case 'thread': {
      const target = resolvePost(ctx, id)
      if (isResult(target)) return target
      return { ok: true, effects: [{ type: 'navigate', mode: 'push', view: { name: 'thread', uri: target.uri } }] }
    }
    case 'profile': {
      let actor = ctx.me.did
      if (arg) {
        const target = ctx.typableMap.resolve(arg)
        if (target?.kind === 'post') actor = target.post.author.did
        else if (target?.kind === 'user') actor = target.author.did
        else actor = arg.replace(/^@/, '')
      }
      return { ok: true, effects: [{ type: 'navigate', mode: 'push', view: { name: 'profile', actor } }] }
    }
    case 'follow':
    case 'mute':
    case 'block': {
      const profile = ctx.profile
      if (ctx.view.name !== 'profile' || !profile) return fail('プロフィール表示中のみ使えます')
      const did = profile.author.did
      try {
        if (name === 'follow') {
          const r = await toggleFollow(ctx.client, did, profile.followingUri)
          return {
            ok: true,
            status: r.followingUri ? 'フォローしました' : 'フォローを解除しました',
            effects: [{ type: 'update-profile', profile: { ...profile, followingUri: r.followingUri } }],
          }
        }
        if (name === 'mute') {
          const r = await toggleMute(ctx.client, did, profile.muted)
          return {
            ok: true,
            status: r.muted ? 'ミュートしました' : 'ミュートを解除しました',
            effects: [{ type: 'update-profile', profile: { ...profile, muted: r.muted } }],
          }
        }
        const r = await toggleBlock(ctx.client, did, profile.blockingUri)
        return {
          ok: true,
          status: r.blockingUri ? 'ブロックしました' : 'ブロックを解除しました',
          effects: [{ type: 'update-profile', profile: { ...profile, blockingUri: r.blockingUri } }],
        }
      } catch {
        return fail('操作に失敗しました')
      }
    }
    case 'open': {
      const target = resolvePost(ctx, id)
      if (isResult(target)) return target
      const url = target.linkCard?.uri
      if (!url || !isSafeExternalUrl(url)) return fail(`リンクがありません: ${id}`)
      await ctx.openUrl(url).catch(() => {})
      return { ok: true, effects: [] }
    }
    case 'web': {
      const target = resolvePost(ctx, id)
      if (isResult(target)) return target
      await ctx.openUrl(postWebUrl(target)).catch(() => {})
      return { ok: true, effects: [] }
    }
    case 'img': {
      const target = resolvePost(ctx, id)
      if (isResult(target)) return target
      if (target.images.length === 0) return fail(`画像がありません: ${id}`)
      return { ok: true, effects: [{ type: 'open-images', images: target.images }] }
    }
    case 'tl':
      return { ok: true, effects: [{ type: 'navigate', mode: 'reset', view: { name: 'timeline' } }] }
    case 'notif':
      return { ok: true, effects: [{ type: 'navigate', mode: 'reset', view: { name: 'notifications' } }] }
    case 'feed': {
      if (!arg) {
        let feeds: FeedInfo[]
        try {
          feeds = await fetchSavedFeeds(ctx.client)
        } catch {
          return fail('フィード一覧を取得できませんでした')
        }
        if (feeds.length === 0) return { ok: true, effects: [{ type: 'append-info', lines: ['保存済みのフィードはありません'] }] }
        const lines = [
          '保存済みフィード (/feed 名前 または /feed ID で表示)',
          ...feeds.map((feed) => `  ${ctx.typableMap.idFor({ kind: 'feed', feed })}  ${feed.displayName}  — @${feed.creatorHandle}`),
        ]
        return { ok: true, effects: [{ type: 'append-info', lines }] }
      }
      const feed = await findFeed(ctx, arg)
      if (isResult(feed)) return feed
      return { ok: true, effects: [{ type: 'navigate', mode: 'push', view: { name: 'feed', uri: feed.uri, displayName: feed.displayName } }] }
    }
    case 'back':
      return { ok: true, effects: [{ type: 'back' }] }
    case 'help':
      return { ok: true, effects: [{ type: 'append-info', lines: HELP_LINES }] }
    case 'logout':
      return { ok: true, effects: [{ type: 'logout' }] }
    case 'quit':
      return { ok: true, effects: [{ type: 'quit' }] }
  }
}
