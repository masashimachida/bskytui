import React from 'react'
import { Box, Text } from 'ink'

// 未読通知の件数は、メッセージ欄に「n件の通知があります」として出す
export function HeaderBar({ label }: { label: string }) {
  return (
    <Box backgroundColor="#1185FE" paddingX={1}>
      <Text color="#FFFFFF">{label}</Text>
    </Box>
  )
}
