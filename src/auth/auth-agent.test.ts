import { describe, expect, it } from 'vitest'
import { decideOnExpired, sessionEventToStoreAction } from './auth-agent.js'

const session = { accessJwt: 'a', refreshJwt: 'b', handle: 'x.bsky.social', did: 'did:plc:1', active: true } as never

describe('sessionEventToStoreAction', () => {
  it.each(['create', 'update'] as const)('%sイベントはsaveになる', (event) => {
    expect(sessionEventToStoreAction(event, session)).toEqual({ action: 'save', session })
  })

  it('expiredイベントはclearになる', () => {
    expect(sessionEventToStoreAction('expired', undefined)).toEqual({ action: 'clear' })
  })

  it.each(['create-failed', 'network-error'] as const)('%sイベントはnoopになる', (event) => {
    expect(sessionEventToStoreAction(event, undefined)).toEqual({ action: 'noop' })
  })
})

describe('decideOnExpired', () => {
  const stored = (refreshJwt: string) => ({ serviceUrl: 'https://bsky.social', session: { refreshJwt } as never })

  it('キーチェーンに別の(他のプロセスが延長した)セッションがあれば、それで復帰する', () => {
    expect(decideOnExpired(stored('new'), 'old')).toBe('recover')
  })

  it('キーチェーンのセッションが失敗したものと同じなら、本当に切れたのでログアウト', () => {
    expect(decideOnExpired(stored('old'), 'old')).toBe('logout')
  })

  it('キーチェーンが空ならログアウト', () => {
    expect(decideOnExpired(null, 'old')).toBe('logout')
  })
})
