import { sanitizeText } from './sanitize.js'
import { extractLinks } from './facets.js'
import type { TextLink } from './facets.js'
import type { Author, ImageAttachment, LinkCard, NotificationItem, PostSummary, QuotedPost, TimelineItem } from './types.js'

interface RawAuthor {
  did: string
  handle: string
  displayName?: string
  avatar?: string
  // 自分がこの人をフォローしていればフォローレコードのuri
  viewer?: { following?: string }
}

interface RawStrongRef {
  uri: string
  cid: string
}

interface RawPostRecord {
  text: string
  facets?: unknown
  createdAt: string
  reply?: { root: RawStrongRef; parent: RawStrongRef }
}

interface RawImagesEmbed {
  $type: 'app.bsky.embed.images#view'
  images: Array<{ thumb: string; fullsize: string; alt: string; aspectRatio?: { width: number; height: number } }>
}

interface RawVideoEmbed {
  $type: 'app.bsky.embed.video#view'
}

interface RawExternalEmbed {
  $type: 'app.bsky.embed.external#view'
  external: { uri: string; title: string; description: string; thumb?: string }
}

interface RawViewRecord {
  $type: 'app.bsky.embed.record#viewRecord'
  author: RawAuthor
  value: { text: string; facets?: unknown; createdAt: string }
  // 引用元に付いているもの(リンクカード・画像・動画・さらに引用)
  embeds?: RawEmbed[]
}

type RawEmbedRecordResult = RawViewRecord | { $type?: string }

interface RawRecordEmbed {
  $type: 'app.bsky.embed.record#view'
  record: RawEmbedRecordResult
}

interface RawRecordWithMediaEmbed {
  $type: 'app.bsky.embed.recordWithMedia#view'
  record: { record: RawEmbedRecordResult }
  media?: RawImagesEmbed | RawVideoEmbed | RawExternalEmbed | { $type?: string }
}

type RawEmbed =
  | RawImagesEmbed
  | RawVideoEmbed
  | RawExternalEmbed
  | RawRecordEmbed
  | RawRecordWithMediaEmbed
  | { $type: string }
  | undefined

function isViewRecord(v: RawEmbedRecordResult): v is RawViewRecord {
  return v.$type === 'app.bsky.embed.record#viewRecord'
}

// リンクがあるときだけlinksを付ける
function withLinks(text: string, facets: unknown): { links?: TextLink[] } {
  const links = extractLinks(text, facets)
  return links.length > 0 ? { links } : {}
}

function extractQuotedPost(embed: RawEmbed): QuotedPost | undefined {
  const recordResult =
    embed?.$type === 'app.bsky.embed.record#view'
      ? (embed as RawRecordEmbed).record
      : embed?.$type === 'app.bsky.embed.recordWithMedia#view'
        ? (embed as RawRecordWithMediaEmbed).record.record
        : undefined
  if (!recordResult) return undefined
  if (isViewRecord(recordResult)) {
    const inner = recordResult.embeds?.[0]
    const linkCard = extractExternalEmbed(inner)
    const mediaLabel = quotedMediaLabel(inner)
    return {
      status: 'available',
      author: toAuthor(recordResult.author),
      text: sanitizeText(recordResult.value.text),
      ...withLinks(recordResult.value.text, recordResult.value.facets),
      createdAt: recordResult.value.createdAt,
      ...(linkCard && { linkCard }),
      ...(mediaLabel && { mediaLabel }),
    }
  }
  if (recordResult.$type === 'app.bsky.embed.record#viewNotFound') return { status: 'not-found' }
  if (recordResult.$type === 'app.bsky.embed.record#viewBlocked') return { status: 'blocked' }
  if (recordResult.$type === 'app.bsky.embed.record#viewDetached') return { status: 'detached' }
  return undefined
}

function isVideoEmbed(embed: RawEmbed): boolean {
  return (
    embed?.$type === 'app.bsky.embed.video#view' ||
    (embed?.$type === 'app.bsky.embed.recordWithMedia#view' &&
      (embed as RawRecordWithMediaEmbed).media?.$type === 'app.bsky.embed.video#view')
  )
}

// 引用元に付いている画像・動画・引用を、中身の代わりに印で示す
function quotedMediaLabel(embed: RawEmbed): string | undefined {
  const labels: string[] = []
  const images = extractImagesEmbed(embed)
  if (images) labels.push(`[画像${images.images.length}枚]`)
  if (isVideoEmbed(embed)) labels.push('[動画]')
  if (embed?.$type === 'app.bsky.embed.record#view' || embed?.$type === 'app.bsky.embed.recordWithMedia#view') labels.push('[引用]')
  return labels.length > 0 ? labels.join(' ') : undefined
}

function extractImagesEmbed(embed: RawEmbed): RawImagesEmbed | undefined {
  if (embed?.$type === 'app.bsky.embed.images#view') return embed as RawImagesEmbed
  if (embed?.$type === 'app.bsky.embed.recordWithMedia#view') {
    const media = (embed as RawRecordWithMediaEmbed).media
    if (media?.$type === 'app.bsky.embed.images#view') return media as RawImagesEmbed
  }
  return undefined
}

const LINK_CARD_DESCRIPTION_MAX_LENGTH = 100

function truncateDescription(description: string): string {
  if (description.length <= LINK_CARD_DESCRIPTION_MAX_LENGTH) return description
  return description.slice(0, LINK_CARD_DESCRIPTION_MAX_LENGTH) + '...'
}

function extractExternalEmbed(embed: RawEmbed): LinkCard | undefined {
  const external =
    embed?.$type === 'app.bsky.embed.external#view'
      ? (embed as RawExternalEmbed).external
      : embed?.$type === 'app.bsky.embed.recordWithMedia#view' &&
          (embed as RawRecordWithMediaEmbed).media?.$type === 'app.bsky.embed.external#view'
        ? ((embed as RawRecordWithMediaEmbed).media as RawExternalEmbed).external
        : undefined
  if (!external) return undefined
  return {
    uri: sanitizeText(external.uri),
    title: sanitizeText(external.title),
    description: sanitizeText(truncateDescription(external.description)),
  }
}

interface RawPostView {
  uri: string
  cid: string
  author: RawAuthor
  record: RawPostRecord
  embed?: RawEmbed
  replyCount?: number
  repostCount?: number
  likeCount?: number
  viewer?: { like?: string; repost?: string }
}

interface RawReasonRepost {
  $type: 'app.bsky.feed.defs#reasonRepost'
  by: RawAuthor
}

interface RawNotFoundOrBlockedPost {
  $type?: string
  uri?: string
  author?: RawAuthor
}

type RawReplyPostRef = RawPostView | RawNotFoundOrBlockedPost

function isRawPostView(v: RawReplyPostRef): v is RawPostView {
  return 'record' in v
}

interface RawReplyRef {
  root: RawReplyPostRef
  parent: RawReplyPostRef
  // 返信先の返信先の投稿者
  grandparentAuthor?: RawAuthor
}

interface RawFeedViewPost {
  post: RawPostView
  reason?: RawReasonRepost | { $type: string }
  reply?: RawReplyRef
}

interface RawNotification {
  uri: string
  author: RawAuthor
  reason: string
  reasonSubject?: string
  record?: unknown
  isRead: boolean
  indexedAt: string
}

const KNOWN_NOTIFICATION_REASONS = [
  'like',
  'repost',
  'like-via-repost',
  'repost-via-repost',
  'follow',
  'mention',
  'reply',
  'quote',
] as const

function recordSubjectUriOf(record: unknown): string | undefined {
  if (typeof record !== 'object' || record === null) return undefined
  const subject = (record as { subject?: unknown }).subject
  if (typeof subject !== 'object' || subject === null) return undefined
  const uri = (subject as { uri?: unknown }).uri
  return typeof uri === 'string' ? uri : undefined
}

// Bluesky CDN（cdn.bsky.app）の画像URLは拡張子サフィックス（@jpeg等）を付けずにリクエストすると
// WebP形式で返ってくる。依存ライブラリink-pictureが使うJimpはデフォルトでWebPデコードに対応していないため、
// サフィックスを付与してJPEG形式で取得させる。既にサフィックスが付いているURLには二重付与しない。
function withJpegSuffix(url: string): string {
  return url.includes('@') ? url : `${url}@jpeg`
}

export function formatRelativeTime(createdAt: string, now: Date = new Date()): string {
  const created = new Date(createdAt)
  const diffMs = now.getTime() - created.getTime()
  const diffSec = Math.floor(diffMs / 1000)
  if (diffSec < 60) return 'たった今'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}分前`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour}時間前`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 7) return `${diffDay}日前`
  const y = created.getFullYear()
  const m = String(created.getMonth() + 1).padStart(2, '0')
  const d = String(created.getDate()).padStart(2, '0')
  return `${y}/${m}/${d}`
}

export function formatAbsoluteTime(createdAt: string): string {
  const created = new Date(createdAt)
  const y = created.getFullYear()
  const m = String(created.getMonth() + 1).padStart(2, '0')
  const d = String(created.getDate()).padStart(2, '0')
  const hh = String(created.getHours()).padStart(2, '0')
  const mm = String(created.getMinutes()).padStart(2, '0')
  return `${y}/${m}/${d} ${hh}:${mm}`
}

export function formatPostDate(createdAt: string, dateFormat: 'relative' | 'absolute', now?: Date): string {
  return dateFormat === 'absolute' ? formatAbsoluteTime(createdAt) : formatRelativeTime(createdAt, now)
}

export function toAuthor(raw: RawAuthor): Author {
  return {
    did: raw.did,
    handle: raw.handle,
    displayName: raw.displayName ? sanitizeText(raw.displayName) : undefined,
    avatarUrl: raw.avatar ? withJpegSuffix(raw.avatar) : undefined,
  }
}

export function toPostSummary(post: RawPostView): PostSummary {
  const imagesEmbed = extractImagesEmbed(post.embed)
  const images: ImageAttachment[] = imagesEmbed
    ? imagesEmbed.images.map((img) => ({
        thumbUrl: withJpegSuffix(img.thumb),
        fullsizeUrl: withJpegSuffix(img.fullsize),
        alt: sanitizeText(img.alt),
        aspectRatio: img.aspectRatio,
      }))
    : []

  return {
    uri: post.uri,
    cid: post.cid,
    author: toAuthor(post.author),
    text: sanitizeText(post.record.text),
    ...withLinks(post.record.text, post.record.facets),
    createdAt: post.record.createdAt,
    images,
    hasVideo: isVideoEmbed(post.embed),
    replyCount: post.replyCount ?? 0,
    repostCount: post.repostCount ?? 0,
    likeCount: post.likeCount ?? 0,
    viewerLikeUri: post.viewer?.like,
    viewerRepostUri: post.viewer?.repost,
    quotedPost: extractQuotedPost(post.embed),
    linkCard: extractExternalEmbed(post.embed),
    replyRef: post.record.reply
      ? {
          root: { uri: post.record.reply.root.uri, cid: post.record.reply.root.cid },
          parent: { uri: post.record.reply.parent.uri, cid: post.record.reply.parent.cid },
        }
      : undefined,
  }
}

function isSelfOrFollowing(author: RawAuthor | undefined, userDid: string): boolean {
  return !!author && (author.did === userDid || !!author.viewer?.following)
}

// フォロー中タイムラインに出すか。公式アプリ(bluesky-social/social-app の src/lib/api/feed-manip.ts、
// FeedTuner.removeOrphans と followedRepliesOnly)と同じ判定にする:
// - 返信先が見えない返信(削除・ブロック等)は出さない(リポストは除く)
// - 返信は、返信した人が自分かフォロー中で、かつ自分のスレッドの続きであるか、
//   返信先・その返信先・スレッドの起点の誰かが(本人以外で)自分かフォロー中のときだけ出す(リポストは除く)
export function showInFollowingFeed(feedViewPost: RawFeedViewPost, userDid: string): boolean {
  const { post, reply, reason } = feedViewPost
  const isRepost = reason?.$type === 'app.bsky.feed.defs#reasonRepost'
  const isReply = !!post.record.reply
  if (!reply) return !isReply
  if (!isRepost && !isRawPostView(reply.parent)) return false
  if (!isReply || isRepost) return true

  const author = post.author
  const parentAuthor = isRawPostView(reply.parent) ? reply.parent.author : undefined
  const rootAuthor = isRawPostView(reply.root) ? reply.root.author : undefined
  const grandparentAuthor = reply.grandparentAuthor
  if (!isSelfOrFollowing(author, userDid)) return false
  const others = [parentAuthor, grandparentAuthor, rootAuthor].filter((a): a is RawAuthor => !!a && a.did !== author.did)
  // 自分のスレッドの続き(返信先もその返信先も起点も本人)
  if (others.length === 0) return true
  return others.some((a) => isSelfOrFollowing(a, userDid))
}

export function toTimelineItems(feedViewPost: RawFeedViewPost): TimelineItem[] {
  const reason = feedViewPost.reason
  const repostedBy =
    reason?.$type === 'app.bsky.feed.defs#reasonRepost' ? toAuthor((reason as RawReasonRepost).by) : undefined

  // sliceKeyは通常post自身のuriだが、リポストの場合は投稿者の異なる複数人が同じ投稿を
  // リポストしうるため、リポストした人のdidも含めて別スライスとして扱う必要がある。
  // これをpost.uriだけにすると、複数人のリポストが1つのスライス内に同一uriのアイテムとして
  // 積み重なり、dedupeTimelineItemsの先頭からの重複除去ロジックが機能せず全件表示されてしまう。
  const sliceKey = repostedBy ? `${feedViewPost.post.uri}#repost-${repostedBy.did}` : feedViewPost.post.uri
  const root = feedViewPost.reply?.root
  const rootUri = root && isRawPostView(root) ? root.uri : feedViewPost.post.uri
  const items: TimelineItem[] = []
  const parent = feedViewPost.reply?.parent
  let replyToHandle: string | undefined

  if (parent) {
    if (!repostedBy) {
      let hasSeparateRoot = false
      if (root && isRawPostView(root) && root.uri !== parent.uri) {
        hasSeparateRoot = true
        items.push({ post: toPostSummary(root), connectsToNext: true, isThreadRoot: true, isSliceRoot: true, sliceKey, rootUri })
      }
      if (isRawPostView(parent)) {
        // parent複製自体は「誰への返信か」の↳マーカーを付けない。root自身への直接返信の
        // 場合は判定できるが、それ以外(grandparent以上への返信)は判定できず表示が不揃いに
        // なるため、一律付けない方針にした。文脈表示であることはindent(呼び出し元)で示す。
        items.push({ post: toPostSummary(parent), connectsToNext: true, isSliceRoot: !hasSeparateRoot, sliceKey, rootUri })
      }
    }
    replyToHandle = isRawPostView(parent) ? parent.author.handle : parent.author?.handle
  }

  items.push({
    post: toPostSummary(feedViewPost.post),
    repostedBy,
    replyToHandle,
    sliceKey,
    rootUri,
  })
  return items
}

export function toNotificationItem(n: RawNotification): NotificationItem {
  const isKnown = (KNOWN_NOTIFICATION_REASONS as readonly string[]).includes(n.reason)
  return {
    uri: n.uri,
    author: toAuthor(n.author),
    reason: isKnown ? (n.reason as NotificationItem['reason']) : 'other',
    reasonSubjectUri: n.reasonSubject,
    recordSubjectUri: recordSubjectUriOf(n.record),
    isRead: n.isRead,
    indexedAt: n.indexedAt,
  }
}

export function postWebUrl(post: PostSummary): string {
  const rkey = post.uri.split('/').pop()
  const identifier = post.author.handle === 'handle.invalid' ? post.author.did : post.author.handle
  return `https://bsky.app/profile/${identifier}/post/${rkey}`
}
