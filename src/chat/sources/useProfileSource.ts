import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchAuthorFeed, fetchProfile } from '../../api/client.js'
import { useTimelineSource } from './useTimelineSource.js'
import type { AtpClient } from '../../api/atp-client.js'
import type { ProfileSummary } from '../../api/types.js'
import type { StreamEntry } from '../stream-entry.js'
import type { TypableMap } from '../typable-map.js'
import type { StreamSource } from './types.js'

export function profileHeaderLines(profile: ProfileSummary, id: string): string[] {
  const states = [
    profile.followingUri ? 'フォロー中' : undefined,
    profile.muted ? 'ミュート中' : undefined,
    profile.blockingUri ? 'ブロック中' : undefined,
  ].filter((s): s is string => !!s)
  return [
    `${profile.author.displayName ?? profile.author.handle} @${profile.author.handle}  ${id}`,
    ...(profile.description ? profile.description.split('\n') : []),
    `フォロー ${profile.followsCount}  フォロワー ${profile.followersCount}  投稿 ${profile.postsCount}${states.length ? '  [' + states.join(' / ') + ']' : ''}`,
    '/follow /mute /block で切り替え',
  ]
}

// プロフィール表示。著者フィード(スレッド単位の重複排除はしない)の最下部に見出し(info)を置き、
// 表示を切り替えた直後に見出しが目に入るようにする。
export function useProfileSource(
  client: AtpClient,
  actor: string,
  typableMap: TypableMap,
): StreamSource & { profile?: ProfileSummary; setProfile(p: ProfileSummary): void } {
  const [profile, setProfile] = useState<ProfileSummary>()
  const [profileError, setProfileError] = useState<string>()
  const fetchPage = useCallback((cursor?: string) => fetchAuthorFeed(client, actor, cursor), [client, actor])
  const feed = useTimelineSource(fetchPage, { poll: false, dedupeThreads: false, onAppended: () => {} })

  useEffect(() => {
    let cancelled = false
    fetchProfile(client, actor)
      .then((p) => {
        if (!cancelled) setProfile(p)
      })
      .catch(() => {
        if (!cancelled) setProfileError('プロフィールを読み込めませんでした — /back で戻る')
      })
    return () => {
      cancelled = true
    }
  }, [client, actor])

  // /refresh。見出し(フォロー数など)を取り直し、新しい投稿を下に足す
  const feedRefresh = feed.refresh
  const refresh = useCallback(async () => {
    const [p] = await Promise.all([fetchProfile(client, actor), feedRefresh()])
    setProfile(p)
    setProfileError(undefined)
    return undefined
  }, [client, actor, feedRefresh])

  const entries = useMemo<StreamEntry[]>(() => {
    if (!profile) return feed.entries
    const id = typableMap.idFor({ kind: 'user', author: profile.author })
    return [...feed.entries, { kind: 'info', key: `profile:${profile.author.did}`, lines: profileHeaderLines(profile, id) }]
  }, [profile, feed.entries, typableMap])

  return { ...feed, entries, error: profileError ?? feed.error, profile, setProfile, refresh }
}
