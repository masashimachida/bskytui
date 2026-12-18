import React from 'react'
import { Box, Text } from 'ink'
import { formatPostDate } from '../../api/format.js'
import { useConfig } from '../../config/ConfigContext.js'
import { imageLabel } from '../stream-entry.js'
import { DEFAULT_IMAGE_SIZE, Thumbnails } from './Thumbnails.js'
import { Avatar } from './Avatar.js'
import { LINK_COLOR, LinkedText } from './LinkedText.js'
import type { ImageSize } from './Thumbnails.js'
import type { PostSummary } from '../../api/types.js'
import type { TypableMap } from '../typable-map.js'

const DIM = '#666666'

export function StreamPost({
  post,
  typableMap,
  repostedByHandle,
  replyToHandle,
  isContext,
  showImages,
  imageSize = DEFAULT_IMAGE_SIZE,
}: {
  post: PostSummary
  typableMap: TypableMap
  repostedByHandle?: string
  replyToHandle?: string
  // 返信スライスの文脈として添えられたroot/parent。本体より控えめに表示する
  isContext?: boolean
  // 画像を描画してよいか(画面に全体が収まっていて、スクロールが落ち着いているとき)
  showImages?: boolean
  imageSize?: ImageSize
}) {
  const config = useConfig()
  const id = typableMap.idFor({ kind: 'post', post })
  const label = imageLabel(post)
  return (
    <Box flexDirection="column" width="100%" marginBottom={isContext ? 0 : 1}>
      {repostedByHandle && <Text color={DIM}>↻ @{repostedByHandle} がリポスト</Text>}
      {replyToHandle && <Text color={DIM}>↳ @{replyToHandle} への返信</Text>}
      <Box>
        <Avatar url={post.author.avatarUrl} show={!!showImages} />
        <Text bold color={isContext ? undefined : 'yellow'} dimColor={isContext}>
          {post.author.displayName ?? post.author.handle}
        </Text>
        <Text color={DIM}> @{post.author.handle} </Text>
        <Text color="cyan">{id}</Text>
        <Text color={DIM}> {formatPostDate(post.createdAt, config.display.dateFormat)}</Text>
        <Text color={post.viewerLikeUri ? 'magenta' : DIM}>  {post.viewerLikeUri ? '♥' : '♡'}{post.likeCount}</Text>
        <Text color={post.viewerRepostUri ? 'green' : DIM}> ↻{post.repostCount}</Text>
        <Text color={DIM}> ↩{post.replyCount}</Text>
      </Box>
      <Box flexDirection="column">
        {post.text !== '' && <LinkedText text={post.text} links={post.links} dimColor={isContext} />}
        {config.display.inlineImages && post.images.length > 0 ? (
          <Thumbnails images={post.images} show={!!showImages} size={imageSize} />
        ) : (
          label && <Text color={DIM}>{label}</Text>
        )}
        {post.quotedPost?.status === 'available' && (
          <Box borderStyle="round" borderColor={DIM} paddingX={1} flexDirection="column">
            <Box>
              <Text bold>{post.quotedPost.author.displayName ?? post.quotedPost.author.handle}</Text>
              <Text color={DIM}> @{post.quotedPost.author.handle}</Text>
              <Text color={DIM}> · {formatPostDate(post.quotedPost.createdAt, config.display.dateFormat)}</Text>
            </Box>
            {post.quotedPost.text !== '' && <LinkedText text={post.quotedPost.text} links={post.quotedPost.links} />}
            {post.quotedPost.mediaLabel && <Text color={DIM}>{post.quotedPost.mediaLabel}</Text>}
            {post.quotedPost.linkCard && (
              <>
                <Text bold>{post.quotedPost.linkCard.title}</Text>
                {post.quotedPost.linkCard.description && <Text color={DIM}>{post.quotedPost.linkCard.description}</Text>}
                <Text color={LINK_COLOR}>{post.quotedPost.linkCard.uri}</Text>
              </>
            )}
          </Box>
        )}
        {post.quotedPost?.status === 'not-found' && <Text color={DIM}>(引用元の投稿は削除されています)</Text>}
        {post.quotedPost?.status === 'blocked' && <Text color={DIM}>(引用元はブロックにより表示できません)</Text>}
        {post.quotedPost?.status === 'detached' && <Text color={DIM}>(投稿者がこの引用を削除しました)</Text>}
        {post.linkCard && (
          <Box borderStyle="round" borderColor={DIM} paddingX={1} flexDirection="column">
            <Text bold>{post.linkCard.title}</Text>
            {post.linkCard.description && <Text color={DIM}>{post.linkCard.description}</Text>}
            <Text color={LINK_COLOR}>{post.linkCard.uri}</Text>
          </Box>
        )}
      </Box>
    </Box>
  )
}
