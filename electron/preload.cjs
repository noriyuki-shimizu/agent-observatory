// 画面（Web）から、「ブラウザで開く」を呼ぶための窓口。
// sandbox 下の preload は ESM にできないため、CommonJS で書く。渡せるのはパスだけ
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('observatoryDesktop', {
  openInBrowser: (path) => ipcRenderer.invoke('observatory:open-in-browser', path),
})
