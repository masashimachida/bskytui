import { toPostSummary } from './format.js'
import type { PostSummary } from './types.js'

interface ThreadNode {
  post?: unknown
  parent?: unknown
  replies?: unknown[]
}

function isThreadViewPost(node: unknown): node is Required<Pick<ThreadNode, 'post'>> & ThreadNode {
  return !!node && typeof node === 'object' && 'post' in (node as object)
}

function collectReplies(nodes: unknown[]): PostSummary[] {
  const result: PostSummary[] = []
  for (const node of nodes.filter(isThreadViewPost)) {
    result.push(toPostSummary(node.post as never))
    result.push(...collectReplies(node.replies ?? []))
  }
  return result
}

// getPostThreadの結果を「親の連鎖(古い順)→本体→返信(深さ優先)」の1列に平坦化する。
// currentIndexは本体(取得対象の投稿)の位置。
export function flattenThread(thread: unknown): { posts: PostSummary[]; currentIndex: number } {
  if (!isThreadViewPost(thread)) return { posts: [], currentIndex: 0 }

  const parentChain: PostSummary[] = []
  let node: unknown = thread.parent
  while (isThreadViewPost(node)) {
    parentChain.unshift(toPostSummary(node.post as never))
    node = node.parent
  }

  const current = toPostSummary(thread.post as never)
  const replies = collectReplies(thread.replies ?? [])

  return { posts: [...parentChain, current, ...replies], currentIndex: parentChain.length }
}
