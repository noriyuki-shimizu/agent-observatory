/**
 * 共有候補で「エンジニアとして有用なプロンプト」の印にする技術用語。
 * 足し引きはこの一覧だけで済む。英字だけの語は前後が英字でないときに（`Vue3` や `APIの` は数える）、日本語を含む語は部分一致で数える（大文字小文字は区別しない）。
 * 「型」「ログ」のように、ふつうの語に混ざりやすい 1〜2 文字の語は入れない。
 */
export const TECH_TERMS: readonly string[] = [
  // フロントエンド
  'Vue', 'Nuxt', 'React', 'Next.js', 'Svelte', 'Angular', 'TypeScript', 'JavaScript', 'SCSS', 'Sass', 'CSS', 'HTML', 'DOM', 'Vite', 'Webpack',
  'Vitest', 'Jest', 'Playwright', 'Storybook', 'Pinia', 'Vuex', 'Tailwind', 'ESLint', 'Stylelint', 'Prettier', 'SSR', 'SSG', 'SPA',
  'ハイドレーション', 'hydration', 'レンダリング', 'コンポーネント', 'リアクティブ', 'composable', 'Composition API', 'a11y', 'アクセシビリティ', 'WAI-ARIA', 'ARIA',
  'レスポンシブ', 'Web Vitals', 'LCP', 'バンドル', 'レイアウトシフト', '型定義', '型安全', 'ジェネリクス',
  // バックエンド
  'API', 'REST', 'GraphQL', 'gRPC', 'WebSocket', 'SQL', 'MySQL', 'PostgreSQL', 'DynamoDB', 'Redis', 'ORM', 'Node.js', 'Python', 'Laravel', 'PHP', 'Rails', 'Ruby', 'Java', 'Kotlin', 'Spring', 'FastAPI',
  'マイグレーション', 'トランザクション', 'インデックス', 'N+1', 'クエリ', 'バッチ', 'キュー', 'ミドルウェア', '認証', '認可', 'OAuth', 'JWT', 'セッション管理', 'ページネーション', '冪等',
  // インフラ・運用
  'Docker', 'Kubernetes', 'k8s', 'Terraform', 'AWS', 'GCP', 'Azure', 'CloudFront', 'CloudWatch', 'ECS', 'ECR', 'Lambda', 'S3', 'BigQuery', 'nginx', 'CDN', 'DNS', 'TLS', 'SSL', 'VPN',
  'CI/CD', 'CircleCI', 'GitHub Actions', 'デプロイ', 'インフラ', 'ロールバック', 'モニタリング', 'オブザーバビリティ', 'Datadog', 'Sentry', 'スケーリング', 'メモリリーク',
  // 設計・品質・セキュリティ
  'アーキテクチャ', 'リファクタ', 'テスト', 'パフォーマンス', 'セキュリティ', '脆弱性', 'XSS', 'CSRF', 'CORS', 'ADR', 'DDD', 'SOLID', 'デザインパターン', '依存関係', 'カバレッジ', 'E2E', 'TDD',
]

const ASCII_ONLY = /^[\x20-\x7e]+$/
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

const matchers = TECH_TERMS.map((term) => ({
  term,
  re: ASCII_ONLY.test(term) ? new RegExp(`(?<![A-Za-z])${escape(term)}(?![A-Za-z])`, 'i') : new RegExp(escape(term), 'i'),
}))

/** テキストに出てくる技術用語（重複なし、一覧の順） */
export function findTechTerms(text: string): string[] {
  return matchers.filter((m) => m.re.test(text)).map((m) => m.term)
}
