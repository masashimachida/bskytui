import { dedupeTimelineItems } from '../api/client.js'
import type { PostSummary, TimelineItem } from '../api/types.js'

function groupSlices(items: TimelineItem[]): TimelineItem[][] {
  const slices: TimelineItem[][] = []
  for (const item of items) {
    const last = slices[slices.length - 1]
    if (last && last[0].sliceKey === item.sliceKey) last.push(item)
    else slices.push([item])
  }
  return slices
}

// APIの新しい順ページを古い順に並べ替える。スライスの順序だけ反転し、
// スライス内(root→parent→本体)の順序は保つ。
export function toChronological(items: TimelineItem[]): TimelineItem[] {
  return groupSlices(items).reverse().flat()
}

// 初回表示・過去の追加読み込み用。従来どおりスレッド単位の重複排除をしてから時系列化する。
export function prepareOlderPage(page: TimelineItem[], seenUris: Set<string>, seenRootUris: Set<string>): TimelineItem[] {
  return toChronological(dedupeTimelineItems(page, seenUris, seenRootUris))
}

// 新着用。ページ内で最初に現れる表示済みスライス(knownSliceKeys)より上(新しい側)だけを対象にする
// (それより下は表示済みより古く、上のエントリの消失や件数の揺れで繰り上がってきたもの)。
// チャットとして会話を追えるよう、スライス本体(最後のアイテム)が未出なら既出の文脈(root/parent)も
// 剥がさずに丸ごと返し、スレッド単位の重複排除もしない。本体が既出のスライスは捨てる。
// ただしリポストは「誰が」リポストしたかが新しい情報なので、投稿が既出でもリポスト(sliceKey)単位で判定する。
export function prepareNewItems(page: TimelineItem[], seenUris: Set<string>, knownSliceKeys: Set<string>): TimelineItem[] {
  const boundary = page.findIndex((it) => knownSliceKeys.has(it.sliceKey))
  const candidates = boundary >= 0 ? page.slice(0, boundary) : page
  const result: TimelineItem[] = []
  for (const slice of groupSlices(candidates)) {
    const main = slice[slice.length - 1]
    const seenKey = main.repostedBy ? main.sliceKey : main.post.uri
    if (seenUris.has(seenKey)) continue
    seenUris.add(seenKey)
    for (const it of slice) seenUris.add(it.post.uri)
    result.push(...slice)
  }
  return toChronological(result)
}

// 送信成功直後に流れへ即時挿入する自分の投稿。seenUrisに登録し、次の新着取得で二重に出ないようにする。
export function ownPostItem(post: PostSummary, seenUris: Set<string>, replyToHandle?: string): TimelineItem {
  seenUris.add(post.uri)
  return { post, sliceKey: post.uri, rootUri: post.replyRef?.root.uri ?? post.uri, replyToHandle }
}
