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
export function decideOnExpired(stored: StoredSession | null, failedRefreshJwt: string | undefined): 'recover' | 'logout' {
  if (stored && stored.session.refreshJwt !== failedRefreshJwt) return 'recover'
  return 'logout'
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
      if (stored && decideOnExpired(stored, current?.refreshJwt) === 'recover') {
        // 乗り換え先でも失敗したら、次はstoredとcurrentが同じになりログアウトに進む(無限に繰り返さない)
        current = stored.session
        credential.resumeSession(stored.session).catch(() => {})
        return
      }
      store.clear()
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
