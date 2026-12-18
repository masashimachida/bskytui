// 「投稿しました」「いいねしました」などの一時的なメッセージを消すまでの時間
export const STATUS_CLEAR_MS = 10_000

// メッセージを自動で消すまでの時間(ミリ秒)。エラーは読んで対処できるよう、Escで消すまで残す
export function statusClearDelay(status: { text: string; error: boolean } | null): number | undefined {
  return status && !status.error ? STATUS_CLEAR_MS : undefined
}
