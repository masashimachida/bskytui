// 「ここから新着」の区切り線。表示(viewKey)ごとに、最後に送信してから自動更新で足された件数を持つ。
// 線は末尾からその件数ぶん手前に引く(過去の読み込みは先頭側に足されるので位置がずれない)。
export type NewMarks = Record<string, number>

export function addNew(marks: NewMarks, key: string, n: number): NewMarks {
  return { ...marks, [key]: (marks[key] ?? 0) + n }
}

export function clearMark(marks: NewMarks, key: string): NewMarks {
  if (!(key in marks)) return marks
  const { [key]: _removed, ...rest } = marks
  return rest
}

// 区切り線を引くエントリの位置(このエントリの手前に引く)。新着がなければundefined
export function dividerIndex(total: number, newCount: number | undefined): number | undefined {
  if (!newCount || newCount <= 0) return undefined
  return Math.max(0, total - newCount)
}
