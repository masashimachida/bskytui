import { dedupeTimelineItems } from '../api/client.js'
import { prepareNewItems, toChronological } from './stream-merge.js'
import type { Page } from '../api/client.js'
import type { TimelineItem } from '../api/types.js'

// useTimelineSourceがページをまたいで持つ可変の状態。
// knownSliceKeys: これまでに受け取った全スライスのキー(スレッド単位の重複排除で捨てたものも含む)。
// 新着の境界判定に使い、捨てたスライスが後で「新着」として下に出てこないようにする。
export interface TimelineState {
  seenUris: Set<string>
  seenRootUris: Set<string>
  knownSliceKeys: Set<string>
  cursor?: string
  exhausted: boolean
  loadedOnce: boolean
}

export function createTimelineState(): TimelineState {
  return { seenUris: new Set(), seenRootUris: new Set(), knownSliceKeys: new Set(), exhausted: false, loadedOnce: false }
}

// 過去のページを先頭に足す。空ページ・カーソルが進まない・カーソルなしは終端とみなす
// (終端でも空ページとカーソルを返し続けるフィードで、自動読み込みが止まらなくなるのを防ぐ)。
export function mergeOlderPage(
  state: TimelineState,
  items: TimelineItem[],
  page: Page<TimelineItem>,
  dedupeThreads: boolean,
): { items: TimelineItem[] } {
  for (const it of page.items) state.knownSliceKeys.add(it.sliceKey)
  const deduped = dedupeTimelineItems(page.items, state.seenUris, dedupeThreads ? state.seenRootUris : undefined)
  if (page.items.length === 0 || !page.cursor || (state.loadedOnce && page.cursor === state.cursor)) state.exhausted = true
  state.cursor = page.cursor
  state.loadedOnce = true
  if (deduped.length === 0) return { items }
  return { items: [...toChronological(deduped), ...items] }
}

// ポーリングで取った最新ページから、下に足す新着(古い順)を返す
export function mergePolledPage(state: TimelineState, items: TimelineItem[], page: Page<TimelineItem>): TimelineItem[] {
  const known = new Set(state.knownSliceKeys)
  for (const it of items) known.add(it.sliceKey)
  const fresh = prepareNewItems(page.items, state.seenUris, known)
  for (const it of page.items) state.knownSliceKeys.add(it.sliceKey)
  return fresh
}
