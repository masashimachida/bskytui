import React, { useEffect, useMemo, useState } from 'react'
import { Box, useApp, useInput } from 'ink'
import { InkPictureProvider } from 'ink-picture'
import { createKeychainSessionStore } from './auth/session-store.js'
import { createAuthSession, loginWithAppPassword, resumeAgent } from './auth/auth-agent.js'
import { LoginScreen } from './screens/LoginScreen.js'
import { ChatApp } from './chat/ChatApp.js'
import { ConfigProvider } from './config/ConfigContext.js'
import type { Config } from './config/types.js'
import type { AtpClient } from './api/atp-client.js'
import { Splash } from './components/Splash.js'

export function App({ config }: { config: Config }) {
  const [client, setClient] = useState<AtpClient | null>(null)
  const [loginError, setLoginError] = useState<string>()
  const [loggingIn, setLoggingIn] = useState(false)
  // 保存済みセッションの有無/有効性を確認するまでは、ログイン画面が一瞬表示されてしまう。
  // 判定完了までは起動中表示に留める。
  const [sessionChecked, setSessionChecked] = useState(false)

  const store = useMemo(() => createKeychainSessionStore(), [])
  const { exit } = useApp()

  // Ctrl+Cはどの画面でも終了(index.tsxでInk既定の処理を切っているため、ここで受ける)
  useInput((input, key) => {
    if (key.ctrl && input === 'c') exit()
  })

  function createSession(serviceUrl: string) {
    return createAuthSession(serviceUrl, store, () => setClient(null))
  }

  useEffect(() => {
    const saved = store.load()
    if (!saved) {
      setSessionChecked(true)
      return
    }
    try {
      const authSession = createSession(saved.serviceUrl)
      resumeAgent(authSession, saved.session)
        .then((agent) => setClient(agent as unknown as AtpClient))
        .catch(() => {})
        .finally(() => setSessionChecked(true))
    } catch {
      setSessionChecked(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleLoginSubmit(identifier: string, password: string, serviceUrl: string) {
    setLoggingIn(true)
    setLoginError(undefined)
    try {
      const authSession = createSession(serviceUrl)
      const agent = await loginWithAppPassword(authSession, identifier, password)
      setClient(agent as unknown as AtpClient)
    } catch {
      setLoginError('ログインに失敗しました — Handle / App Passwordを確認')
    } finally {
      setLoggingIn(false)
    }
  }

  function handleLogout() {
    store.clear()
    setClient(null)
  }

  return (
    <ConfigProvider config={config}>
      <InkPictureProvider config={{ pollIntervalMs: 3600000, cacheSize: 50 }}>
        <Box flexDirection="column">
          {!sessionChecked && <Splash />}
          {sessionChecked && !client && (
            <LoginScreen onSubmit={handleLoginSubmit} onCancel={() => exit()} error={loginError} submitting={loggingIn} />
          )}
          {sessionChecked && client && <ChatApp client={client} onLogout={handleLogout} />}
        </Box>
      </InkPictureProvider>
    </ConfigProvider>
  )
}
