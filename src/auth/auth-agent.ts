import { Agent, CredentialSession, type AtpSessionData } from '@atproto/api'
import type { SessionStore, StoredSession } from './session-store.js'

export const DEFAULT_SERVICE_URL = 'https://bsky.social'

type SessionEvent = 'create' | 'create-failed' | 'update' | 'expired' | 'network-error'

type StoreAction = { action: 'save'; session: AtpSessionData } | { action: 'clear' } | { action: 'noop' }

export function sessionEventToStoreAction(event: SessionEvent, session: AtpSessionData | undefined): StoreAction {
  if ((event === 'create' || event === 'update') && session) {
    return { action: 'save', session }
  }
  if (event === 'expired') {
    return { action: 'clear' }
  }
  return { action: 'noop' }
}

// 延長(リフレッシュ)が拒否されたときの判断。同じログイン情報で複数のbskytuiを同時に動かすと、
// 他方が先に延長して延長用トークンが入れ替わり、こちらの手元の古いトークンは拒否される。
// その場合キーチェーンには他方が保存した新しいセッションがあるので、それに乗り換える。
// ただし乗り換えるのは同じアカウント・同じ接続先のものだけ。キーチェーンは1つしかないので、
// 他方が別のアカウントでログインし直していることがある。それに乗り換えると、表示は元のアカウントのまま
// 別のアカウントとして投稿してしまい、別のサーバーのトークンを今の接続先へ送ることにもなる。
//   recover: 乗り換える / logout: ログアウトしてキーチェーンも消す /
//   logout-keep-store: ログアウトするが、キーチェーンは他方のアカウントのものなので残す
export function decideOnExpired(
  stored: StoredSession | null,
  current: { refreshJwt: string; did: string } | undefined,
  serviceUrl: string,
): 'recover' | 'logout' | 'logout-keep-store' {
  // 起動直後で今のセッションがまだない: キーチェーンのものを使って延長し、それが拒否された
  if (!stored || !current) return 'logout'
  if (stored.serviceUrl !== serviceUrl || stored.session.did !== current.did) return 'logout-keep-store'
  return stored.session.refreshJwt !== current.refreshJwt ? 'recover' : 'logout'
}

export function createAuthSession(serviceUrl: string, store: SessionStore, onExpired?: () => void): CredentialSession {
  // このプロセスが今使っているセッション(延長に失敗したときに、どのトークンが拒否されたかを知るため)
  let current: AtpSessionData | undefined
  const credential: CredentialSession = new CredentialSession(new URL(serviceUrl), globalThis.fetch, (event, session) => {
    const result = sessionEventToStoreAction(event, session)
    if (result.action === 'save') {
      current = result.session
      store.save({ session: result.session, serviceUrl })
    }
    if (result.action === 'clear') {
      const stored = store.load()
      const decision = decideOnExpired(stored, current, serviceUrl)
      if (stored && decision === 'recover') {
        // 乗り換え先でも失敗したら、次はstoredとcurrentが同じになりログアウトに進む(無限に繰り返さない)
        current = stored.session
        credential.resumeSession(stored.session).catch(() => {})
        return
      }
      if (decision === 'logout') store.clear()
      onExpired?.()
    }
  })
  return credential
}

export async function loginWithAppPassword(
  session: CredentialSession,
  identifier: string,
  password: string,
): Promise<Agent> {
  await session.login({ identifier, password })
  return new Agent(session)
}

export async function resumeAgent(session: CredentialSession, saved: AtpSessionData): Promise<Agent> {
  await session.resumeSession(saved)
  return new Agent(session)
}
