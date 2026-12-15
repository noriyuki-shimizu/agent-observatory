// デスクトップアプリ（Electron）の preload が、画面に渡す窓口。ブラウザで開いているときは存在しない
interface ObservatoryDesktop {
  /** いま表示しているページのパスを、既定のブラウザで開く。開けたら true */
  openInBrowser: (path: string) => Promise<boolean>
}

interface Window {
  observatoryDesktop?: ObservatoryDesktop
}
