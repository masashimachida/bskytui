import React from 'react'
import { Box, Text } from 'ink'
import { useTerminalSize } from '../navigation/useTerminalSize.js'

// 保存済みセッションを確認している間の起動画面。アプリ名を画面の上下左右中央に出す
// (最下行は描画のはみ出し防止に空けておく)
export function Splash() {
  const { rows, columns } = useTerminalSize()
  return (
    <Box width={columns} height={Math.max(1, rows - 1)} justifyContent="center" alignItems="center">
      <Text>
        🦋
        <Text bold color="cyan">
          bskytui
        </Text>
        🦋
      </Text>
    </Box>
  )
}
