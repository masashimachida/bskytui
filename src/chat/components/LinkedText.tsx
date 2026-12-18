import React from 'react'
import { Text } from 'ink'
import { linkSegments } from '../link-segments.js'

// クリックできる箇所(リンク)の色
export const LINK_COLOR = 'blue'

// 本文のうち、リンクの部分だけ青で出す。それ以外の色・折り返しは外側のTextと同じ
export function LinkedText({
  text,
  links,
  color,
  dimColor,
  wrap,
}: {
  text: string
  links?: { text: string }[]
  color?: string
  dimColor?: boolean
  wrap?: 'wrap' | 'truncate-end'
}) {
  return (
    <Text color={color} dimColor={dimColor} wrap={wrap}>
      {linkSegments(text, links).map((s, i) =>
        s.link ? (
          <Text key={i} color={LINK_COLOR}>
            {s.text}
          </Text>
        ) : (
          s.text
        ),
      )}
    </Text>
  )
}
