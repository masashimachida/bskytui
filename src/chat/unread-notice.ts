// メッセージ欄に、ほかのメッセージがないときに出す未読通知の知らせ
export function unreadNotice(count: number): string | undefined {
  return count >= 1 ? `${count}件の通知があります (/notif で表示)` : undefined
}
