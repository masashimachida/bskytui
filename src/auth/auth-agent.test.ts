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
  const SERVICE = 'https://bsky.social'
  const stored = (refreshJwt: string, did = 'did:plc:me', serviceUrl = SERVICE) => ({
    serviceUrl,
    session: { refreshJwt, did } as never,
  })
  const current = { refreshJwt: 'old', did: 'did:plc:me' }

  it('キーチェーンに同じアカウントの別の(他のプロセスが延長した)セッションがあれば、それで復帰する', () => {
    expect(decideOnExpired(stored('new'), current, SERVICE)).toBe('recover')
  })

  it('キーチェーンのセッションが失敗したものと同じなら、本当に切れたのでログアウトしてキーチェーンも消す', () => {
    expect(decideOnExpired(stored('old'), current, SERVICE)).toBe('logout')
  })

  it('キーチェーンが空ならログアウト', () => {
    expect(decideOnExpired(null, current, SERVICE)).toBe('logout')
  })

  it('別のアカウントのセッションには乗り換えない(別アカウントで投稿してしまう・トークンを別サーバーへ送るのを防ぐ)。キーチェーンはそのアカウントのものなので消さない', () => {
    expect(decideOnExpired(stored('new', 'did:plc:other'), current, SERVICE)).toBe('logout-keep-store')
  })

  it('同じアカウントでも接続先のサーバーが違うセッションには乗り換えない', () => {
    expect(decideOnExpired(stored('new', 'did:plc:me', 'https://pds.example.com'), current, SERVICE)).toBe('logout-keep-store')
  })

  it('今のセッションがまだ分からない(起動直後に保存済みセッションの延長が拒否された)なら、それが切れたのでログアウト', () => {
    expect(decideOnExpired(stored('new'), undefined, SERVICE)).toBe('logout')
  })
})
