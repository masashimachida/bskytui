import type { TextLink } from './facets.js'

export interface Author {
  did: string
  handle: string
  displayName?: string
  avatarUrl?: string
}

export interface ImageAttachment {
  thumbUrl: string
  fullsizeUrl: string
  alt: string
  aspectRatio?: { width: number; height: number }
}

export type QuotedPost =
  | {
      status: 'available'
      author: Author
      text: string
      createdAt: string
      // 本文中のリンク(画面の文字とリンク先の組)
      links?: TextLink[]
      // 引用元に付いているリンクカード
      linkCard?: LinkCard
      // 引用元に付いている画像・動画・引用の印(例: "[画像2枚]" "[動画] [引用]")
      mediaLabel?: string
    }
  | { status: 'not-found' }
  | { status: 'blocked' }
  | { status: 'detached' }

export interface LinkCard {
  uri: string
  title: string
  description: string
}

export interface PostSummary {
  uri: string
  cid: string
  author: Author
  text: string
  // 本文中のリンク(画面の文字とリンク先の組)。マウスでクリックしたときに開く
  links?: TextLink[]
  createdAt: string
  images: ImageAttachment[]
  hasVideo: boolean
  replyCount: number
  repostCount: number
  likeCount: number
  viewerLikeUri?: string
  viewerRepostUri?: string
  quotedPost?: QuotedPost
  linkCard?: LinkCard
  // 返信投稿ならrecord.replyのroot/parent参照。/replyでrootを正しく引き継ぐために使う。
  replyRef?: { root: { uri: string; cid: string }; parent: { uri: string; cid: string } }
}

export interface ProfileSummary {
  author: Author
  description?: string
  followersCount: number
  followsCount: number
  postsCount: number
  followingUri?: string
  muted: boolean
  blockingUri?: string
}

export interface TimelineItem {
  post: PostSummary
  repostedBy?: Author
  replyToHandle?: string
  connectsToNext?: boolean
  isThreadRoot?: boolean
  // このスライス内で最も古い投稿(root、またはroot===parentの場合はparent自身)であることを示す。
  // スレッドの起点そのものは「誰かへの返信」ではないため、インデント判定から除外するために使う。
  // isThreadRootはroot!==parentの場合のroot複製にのみ立つが、isSliceRootはroot===parentの場合の
  // parent複製にも立つ点が異なる(そのケースではparent自身がスレッドの起点でもあるため)。
  isSliceRoot?: boolean
  // 同一feedエントリ(root?→parent?→本体)由来のアイテムをグルーピングするための識別子。
  // 本体のuriを使う。dedupeTimelineItemsがスライス単位で重複解決するために必要。
  sliceKey: string
  // このアイテムが属するスレッドの起点(reply.root、無ければ自分自身)のuri。
  // 同じスレッドから複数のフィードエントリが流れてきた場合、最初の1件だけを残すために使う。
  rootUri: string
}

export interface FeedInfo {
  uri: string
  displayName: string
  description?: string
  pinned: boolean
  creatorHandle: string
  creatorDisplayName?: string
}

export interface NotificationItem {
  uri: string
  author: Author
  reason: 'like' | 'repost' | 'like-via-repost' | 'repost-via-repost' | 'follow' | 'mention' | 'reply' | 'quote' | 'other'
  reasonSubjectUri?: string
  // 通知元レコード(like/repost)のsubject.uri。like-via-repost/repost-via-repostでは
  // reasonSubjectが「自分のリポストレコード」を指すため、元投稿はこちらから辿る。
  recordSubjectUri?: string
  isRead: boolean
  indexedAt: string
  subjectPost?: PostSummary
  replyToHandle?: string
  // 同一対象への同種の通知(like/repost/follow)をグルーピングした際の、代表(最新)以外の著者。
  additionalAuthors?: Author[]
}
