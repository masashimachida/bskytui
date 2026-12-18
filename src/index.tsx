#!/usr/bin/env node
import React from 'react'
import { render } from 'ink'
import { App } from './App.js'
import { loadConfig } from './config/load-config.js'
import { resolveConfigPath } from './config/config-path.js'
import { DISABLE_MOUSE, ENABLE_MOUSE } from './chat/mouse.js'
import { attachScreenMirror } from './chat/screen-mirror.js'
import { scheduleITerm2Repaint } from './chat/components/ITerm2Image.js'

const { config, warnings } = loadConfig(resolveConfigPath(process.env))
for (const warning of warnings) {
  console.error(`[bskytui] ${warning}`)
}

// マウスレポーティングは端末の通常のドラッグ選択を妨げるため、設定でオンにしたときだけ有効にする。
// そのぶん選択・コピーとリンクのクリックはアプリ側で行うので、画面の中身を写し取っておく
if (config.behavior.mouseScroll) {
  attachScreenMirror(process.stdout)
  process.stdout.write(ENABLE_MOUSE)
  process.on('exit', () => process.stdout.write(DISABLE_MOUSE))
}

// Inkの既定のCtrl+C終了は生の\x03しか見ないため、kittyキーボード形式で届くCtrl+Cでは終了しない。
// 既定の処理は切り、App側でCtrl+C(どちらの形式でもkey.ctrl && 'c'になる)を受けて終了する。
// iTerm2方式の画像はInkが書き直すたびに消えるので、書き出しのたびに置き直す
render(<App config={config} />, { kittyKeyboard: { mode: 'auto' }, exitOnCtrlC: false, onRender: scheduleITerm2Repaint })
