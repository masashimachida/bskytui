import { describe, expect, it } from 'vitest'
import { parseInput } from './parse-input.js'

describe('parseInput', () => {
  it('空のまま(空白だけでも)Enterしたら/refreshと同じ', () => {
    expect(parseInput('')).toEqual({ type: 'command', name: 'refresh' })
    expect(parseInput('  \n')).toEqual({ type: 'command', name: 'refresh' })
  })

  it('スラッシュで始まらなければ投稿(前後の空白はtrim)', () => {
    expect(parseInput(' こんにちは \n')).toEqual({ type: 'post', text: 'こんにちは' })
  })

  it('//で始まれば先頭の/を1つ外して投稿', () => {
    expect(parseInput('//usr/bin')).toEqual({ type: 'post', text: '/usr/bin' })
  })

  it('/replyはIDと本文(改行含む残り全部)を取る', () => {
    expect(parseInput('/reply kna わかる\n本当に')).toEqual({ type: 'command', name: 'reply', id: 'kna', text: 'わかる\n本当に' })
  })

  it('/quoteも同様', () => {
    expect(parseInput('/quote kna いいね')).toEqual({ type: 'command', name: 'quote', id: 'kna', text: 'いいね' })
  })

  it('短縮形 /r /q /l /t /p は正式名のコマンドとして解釈する', () => {
    expect(parseInput('/r abc 了解')).toEqual({ type: 'command', name: 'reply', id: 'abc', text: '了解' })
    expect(parseInput('/q abc これ')).toEqual({ type: 'command', name: 'quote', id: 'abc', text: 'これ' })
    expect(parseInput('/l abc')).toEqual({ type: 'command', name: 'like', id: 'abc' })
    expect(parseInput('/t abc')).toEqual({ type: 'command', name: 'thread', id: 'abc' })
    expect(parseInput('/p alice.bsky.social')).toEqual({ type: 'command', name: 'profile', arg: 'alice.bsky.social' })
  })

  it('短縮形のエラーは正式名で案内する', () => {
    expect(parseInput('/r abc')).toEqual({ type: 'error', message: '本文がありません: /reply ID 本文' })
    expect(parseInput('/l')).toEqual({ type: 'error', message: 'IDを指定してください: /like ID' })
  })

  it('/replyに本文がなければエラー', () => {
    expect(parseInput('/reply kna')).toEqual({ type: 'error', message: '本文がありません: /reply ID 本文' })
  })

  it('ID必須のコマンドにIDがなければエラー', () => {
    expect(parseInput('/like')).toEqual({ type: 'error', message: 'IDを指定してください: /like ID' })
  })

  it('ID必須のコマンドはIDを取る', () => {
    for (const name of ['like', 'rp', 'delete', 'thread', 'open', 'web', 'img'] as const) {
      expect(parseInput(`/${name} kna`)).toEqual({ type: 'command', name, id: 'kna' })
    }
  })

  it('コマンド名は大文字小文字を区別しない', () => {
    expect(parseInput('/LIKE kna')).toEqual({ type: 'command', name: 'like', id: 'kna' })
  })

  it('/feedは残り全部を任意引数として取る', () => {
    expect(parseInput('/feed Discover Japan')).toEqual({ type: 'command', name: 'feed', arg: 'Discover Japan' })
    expect(parseInput('/feed')).toEqual({ type: 'command', name: 'feed' })
  })

  it('/profileは引数なしでもよい', () => {
    expect(parseInput('/profile')).toEqual({ type: 'command', name: 'profile' })
    expect(parseInput('/profile alice.bsky.social')).toEqual({ type: 'command', name: 'profile', arg: 'alice.bsky.social' })
  })

  it('引数なしコマンド', () => {
    for (const name of ['tl', 'notif', 'back', 'help', 'logout', 'quit', 'follow', 'mute', 'block'] as const) {
      expect(parseInput(`/${name}`)).toEqual({ type: 'command', name })
    }
  })

  it('不明なコマンドはエラー', () => {
    expect(parseInput('/foo')).toEqual({ type: 'error', message: '不明なコマンド: /foo — /help で一覧' })
  })
})
