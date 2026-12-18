import React from 'react'
import { Box, Text } from 'ink'
import { formatPostDate } from '../../api/format.js'
import { REACTION_NOTIFICATION_REASONS } from '../../api/client.js'
import { useConfig } from '../../config/ConfigContext.js'
import { StreamPost } from './StreamPost.js'
import { LinkedText } from './LinkedText.js'
import type { NotificationItem } from '../../api/types.js'
import type { TypableMap } from '../typable-map.js'
import type { ImageSize } from './Thumbnails.js'

const DIM = '#666666'

const REASON_LABEL: Record<NotificationItem['reason'], string> = {
  like: 'があなたの投稿をいいねしました',
  repost: 'があなたの投稿をリポストしました',
  'like-via-repost': 'があなたのリポストをいいねしました',
  'repost-via-repost': 'があなたのリポストをリポストしました',
  follow: 'があなたをフォローしました',
  mention: 'があなたにメンションしました',
  reply: 'が返信しました',
  quote: 'が引用しました',
  other: 'から通知',
}

// reply/mention/quote: 相手の投稿をそのまま流す(投稿にID)。
// like/repost/follow: 相手のユーザーにID(グループ化時は代表1人)。like/repostは対象の自分の投稿も
// 下に引用表示し、その投稿にもIDを振る。
export function StreamNotification({
  item,
  typableMap,
  showImages,
  imageSize,
}: {
  item: NotificationItem
  typableMap: TypableMap
  showImages?: boolean
  imageSize?: ImageSize
}) {
  const config = useConfig()
  const isPostNotification = item.reason === 'reply' || item.reason === 'mention' || item.reason === 'quote'
  const others = item.additionalAuthors?.length ?? 0

  return (
    <Box flexDirection="column" width="100%" marginBottom={item.reason === 'follow' ? 1 : 0}>
      <Box>
        {!item.isRead && <Text color="#FFA500">● </Text>}
        <Text bold color="yellow">{item.author.displayName ?? item.author.handle}</Text>
        {!isPostNotification && <Text color="cyan"> {typableMap.idFor({ kind: 'user', author: item.author })}</Text>}
        {others > 0 && <Text> および他{others}人</Text>}
        <Text bold={!item.isRead}>{REASON_LABEL[item.reason]}</Text>
        <Text color={DIM}> {formatPostDate(item.indexedAt, config.display.dateFormat)}</Text>
      </Box>
      {isPostNotification && item.subjectPost && (
        <Box>
          <StreamPost
            post={item.subjectPost}
            typableMap={typableMap}
            replyToHandle={item.reason === 'reply' ? item.replyToHandle : undefined}
            showImages={showImages}
            imageSize={imageSize}
          />
        </Box>
      )}
      {REACTION_NOTIFICATION_REASONS.includes(item.reason) && item.subjectPost && (
        <Box marginBottom={1}>
          <Box flexShrink={0} marginRight={1}>
            <Text color="cyan">{typableMap.idFor({ kind: 'post', post: item.subjectPost })}</Text>
          </Box>
          <LinkedText
            text={item.subjectPost.text.replace(/\s*\n+\s*/g, ' ').trim()}
            links={item.subjectPost.links}
            color={DIM}
            wrap="truncate-end"
          />
        </Box>
      )}
    </Box>
  )
}
