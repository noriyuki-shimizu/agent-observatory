/**
 * 共有候補で「エンジニアとして有用なプロンプト」の印にする技術用語。
 * 足し引きはこの一覧だけで済む（大文字小文字は区別しない）。
 *
 * 照合の規則:
 * - 英数字だけの語（`Vue`、`k8s`）は、単語として数える。前後が英字でなければ一致する（`Vue3` や `APIの` は数えるが、`rapid` の `api` は数えない）。
 * - それ以外の語（日本語・空白や記号を含む語）は、部分一致で数える。
 * - 「型」「ログ」「use」「edge」のように、ふつうの語に混ざりやすい語や、ほぼ全セッションに出る基本操作（コミット・ブランチ）は入れない。
 *
 * 出典: 最初の部分は手書き。「追加」の部分は、MDN・Kubernetes・CNCF の用語集と Qiita の人気タグ（実際に取得）、
 * およびフロントエンド・バックエンド・インフラ・設計の各分野で作った一覧を、重複と誤検出しやすい語を除いて統合したもの。
 */
// フロントエンド
export const FRONTEND_TERMS: readonly string[] = [
  'Vue', 'Nuxt', 'React', 'Next.js', 'Svelte', 'Angular', 'TypeScript', 'JavaScript', 'SCSS', 'Sass', 'CSS', 'HTML', 'DOM', 'Vite', 'Webpack',
  'Vitest', 'Jest', 'Playwright', 'Storybook', 'Pinia', 'Vuex', 'Tailwind', 'ESLint', 'Stylelint', 'Prettier', 'SSR', 'SSG', 'SPA',
  'ハイドレーション', 'hydration', 'レンダリング', 'コンポーネント', 'リアクティブ', 'composable', 'Composition API', 'a11y', 'アクセシビリティ', 'WAI-ARIA', 'ARIA',
  'レスポンシブ', 'Web Vitals', 'LCP', 'バンドル', 'レイアウトシフト', '型定義', '型安全', 'ジェネリクス',
  'イベントループ', 'event loop', 'マイクロタスク', 'microtask', 'async/await', 'コールバック', 'クロージャ', 'スコープ', 'ホイスティング', 'プロトタイプ', 'イベントバブリング', 'イベントキャプチャ',
  'イベントデリゲーション', 'イベントリスナー', 'addEventListener', 'preventDefault', 'stopPropagation', 'querySelector', 'MutationObserver', 'IntersectionObserver',
  'ResizeObserver', 'requestAnimationFrame', 'requestIdleCallback', 'debounce', 'デバウンス', 'throttle', 'スロットル', 'fetch API', 'AbortController',
  'XMLHttpRequest', 'CSP', 'Content Security Policy', 'localStorage', 'sessionStorage', 'IndexedDB', 'SameSite', 'Blob',
  'FormData', 'URLSearchParams', 'Intl', 'Web Storage', 'History API', 'Geolocation API', 'Clipboard API', 'Notification API', 'Fullscreen API',
  'Web Share API', 'Web Workers', 'Service Worker', 'サービスワーカー', 'Web Worker', 'Server-Sent Events', 'WebRTC', 'WebAssembly', 'WebGL',
  'SVG', 'Shadow DOM', 'シャドウDOM', 'Custom Elements', 'カスタム要素', 'Web Components', 'ウェブコンポーネント', 'HTML Templates', 'スロット', 'セマンティクス', 'セマンティックHTML',
  'doctype', 'viewport', 'ビューポート', 'meta viewport', 'OGP', 'canonical', 'structured data', '構造化データ', 'JSON-LD', 'lazy loading', '遅延読み込み', '遅延ロード',
  'preload', 'prefetch', 'preconnect', 'dns-prefetch', 'critical CSS', 'クリティカルCSS', 'レンダリングブロック', 'render blocking', 'FOUC', 'FOIT', 'FOUT',
  'font-display', 'variable fonts', '可変フォント', 'srcset', 'picture要素', 'WebP', 'AVIF', 'アートディレクション', 'CLS', 'INP', 'FCP', 'TTFB', 'TBT',
  'Core Web Vitals', 'コアウェブバイタル', 'Lighthouse', 'ライトハウス', 'PageSpeed Insights', 'パフォーマンスバジェット', 'First Paint', 'Largest Contentful Paint',
  'Cumulative Layout Shift', 'Interaction to Next Paint', 'Time to Interactive', 'リフロー', 'reflow', 'リペイント', 'repaint', 'レイヤー合成', 'will-change',
  'GPUアクセラレーション', 'Flexbox', 'フレックスボックス', 'CSS Grid', 'グリッドレイアウト', 'subgrid', 'サブグリッド', 'container queries', 'コンテナクエリ', 'media query', 'メディアクエリ',
  'mobile first', 'モバイルファースト', 'CSS変数', 'CSS custom properties', 'カスタムプロパティ', ':has', ':where', 'cascade layers', 'カスケードレイヤー', 'CSS nesting', 'ネスト',
  '詳細度', 'specificity', 'カスケード', 'box-sizing', 'margin collapse', 'マージン相殺', 'z-index', 'スタッキングコンテキスト', 'stacking context', 'position sticky',
  'aspect-ratio', 'logical properties', '論理プロパティ', 'scroll snap', 'スクロールスナップ', 'BEM', 'FLOCSS', 'CSS Modules', 'CSS-in-JS', 'scoped CSS', 'スコープドCSS',
  'PostCSS', 'ポストCSS', 'Autoprefixer', 'ベンダープレフィックス', 'リセットCSS', 'reset.css', 'normalize.css', 'デザイントークン', 'design tokens', 'デザインシステム',
  'design system', 'アトミックデザイン', 'Atomic Design', 'ユーティリティファースト', 'トランジション', 'キーフレーム', 'アニメーション', 'easing', 'イージング', 'View Transitions',
  'スクロール駆動アニメーション', 'scroll-driven animations', 'prefers-reduced-motion', 'prefers-color-scheme', 'ダークモード', 'dark mode', 'Lottie', 'GSAP',
  'Framer Motion', 'PWA', 'Progressive Web App', 'プログレッシブウェブアプリ', 'Web App Manifest', 'マニフェスト', 'オフライン対応', 'Workbox', 'プッシュ通知', 'ホーム画面に追加', 'ISR',
  'Incremental Static Regeneration', 'CSR', 'クライアントサイドレンダリング', 'サーバーサイドレンダリング', 'スタティックサイトジェネレーション', 'ストリーミングSSR', 'Suspense', 'サスペンス',
  'Island Architecture', 'アイランドアーキテクチャ', 'partial hydration', 'Resumability', 'Server Components', 'サーバーコンポーネント', 'エッジ', 'Nitro', 'ニトロ',
  'middleware', 'ルーティング', 'ナビゲーションガード', '動的ルーティング', 'ファイルベースルーティング', 'useState', 'useFetch', 'useAsyncData', 'provide/inject', 'Teleport',
  'テレポート', 'KeepAlive', 'v-model', 'v-for', 'v-if', '算出プロパティ', 'ウォッチャー', 'shallowRef', 'toRefs', 'defineProps', 'defineEmits', 'defineModel',
  'Options API', 'プロップス', 'ライフサイクルフック', 'HOC', 'フック', 'カスタムフック', 'useEffect', 'useMemo', 'useCallback', 'Context API', 'Redux', 'Zustand', 'Recoil',
  'Jotai', 'MobX', 'XState', 'ステートマシン', '状態管理', 'グローバルステート', 'ローカルステート', '派生状態', 'イミュータブル', 'Immer', 'TanStack Query', 'SWR', 'キャッシュ',
  'stale-while-revalidate', '楽観的更新', 'optimistic update', '無限スクロール', '仮想スクロール', 'virtual scroll', 'Apollo', 'REST API',
  'tRPC', 'OpenAPI', 'Axios', 'ofetch', 'tree shaking', 'ツリーシェイキング', 'code splitting', 'コード分割', '動的インポート', 'dynamic import', 'チャンク', 'minify',
  'ミニファイ', 'トランスパイル', 'transpile', 'polyfill', 'ポリフィル', 'Babel', 'SWC', 'esbuild', 'Rollup', 'Rolldown', 'Turbopack', 'HMR', 'ホットリロード',
  'Hot Module Replacement', 'ソースマップ', 'source map', 'ES Modules', 'ESM', 'CommonJS', 'monorepo', 'モノレポ', 'Turborepo', 'pnpm workspace', 'npm',
  'Yarn', 'package.json', 'lockfile', 'ロックファイル', 'semver', 'セマンティックバージョニング', 'peerDependencies', 'エイリアス', 'barrel file', 'バレルファイル', '循環参照', '環境変数',
  'dotenv', 'Vercel', 'Netlify', 'Cloudflare Pages', 'Husky', 'lint-staged', 'Biome', 'Oxlint',
  'commitlint', 'Conventional Commits', 'Changesets', '単体テスト', 'ユニットテスト', '結合テスト', 'E2Eテスト', 'スナップショットテスト', 'ビジュアルリグレッションテスト', 'VRT',
  'Testing Library', 'Cypress', 'モック', 'スタブ', 'スパイ', 'coverage', 'テスト駆動開発', 'Mock Service Worker', 'MSW', 'Chromatic', 'Percy',
  'ロケーター', 'フレーキーテスト', 'Vue Test Utils', 'happy-dom', 'jsdom', 'Zod', 'Valibot', 'バリデーション', 'Vuelidate', 'VeeValidate', 'Yup', '型ガード', 'type guard',
  '型推論', 'type inference', 'ユニオン型', 'Intersection型', 'Mapped Types', 'Conditional Types', '条件型', 'Utility Types', 'as const', 'tsconfig', 'd.ts',
  '型宣言ファイル', 'DefinitelyTyped', 'Zod推論', 'discriminated union', '判別可能なユニオン', 'スクリーンリーダー', 'screen reader', 'NVDA', 'VoiceOver', 'JAWS', 'WCAG',
  'Success Criteria', '達成基準', 'フォーカス管理', 'focus trap', 'フォーカストラップ', 'フォーカスリング', 'focus-visible', 'tabindex', 'キーボード操作', 'ロービジョン', 'コントラスト比',
  '代替テキスト', 'alt属性', 'aria-label', 'aria-live', 'aria-expanded', 'aria-hidden', 'role属性', 'ランドマーク', 'スキップリンク', 'skip link', 'ライブリージョン', 'APG',
  'WAI-ARIA Authoring Practices', 'ユニバーサルデザイン', 'i18n', '国際化', 'l10n', 'ローカライズ', 'RTL', 'vue-i18n', 'Unicode', 'UTF-8', 'SEO', 'メタタグ', 'sitemap',
  'robots.txt', 'IndexNow', 'noindex', 'サーチコンソール', 'Lighthouse CI', 'Real User Monitoring', 'RUM', 'Google Analytics', 'GTM',
  'Google Tag Manager', 'dataLayer', 'A/Bテスト', 'フィーチャーフラグ', 'feature flag', 'カナリアリリース', 'memory leak', 'ガベージコレクション',
  'Chrome DevTools', 'DevTools', 'ネットワークタブ', 'Performance タブ', 'フレームグラフ', 'ウォーターフォール', 'HAR', 'HTTP/2', 'HTTP/3', 'QUIC', 'gzip', 'Brotli',
  'Cache-Control', 'ETag', '304', 'Service Worker キャッシュ', 'OIDC', 'SSO', 'Passkeys', 'WebAuthn', 'Credential Management API',
  'HttpOnly', 'Secure属性', 'HSTS', 'サニタイズ', 'sanitize', 'DOMPurify', 'Trusted Types', 'SRI', 'Subresource Integrity', 'サプライチェーン攻撃', 'npm audit',
  'Dependabot', 'Renovate', 'Can I use', 'ブラウザ互換性', 'クロスブラウザ', 'プログレッシブエンハンスメント', 'グレースフルデグラデーション', 'フィーチャー検出', 'Browserslist', 'caniuse',
  'ユーザーエージェント', 'User-Agent', 'Client Hints', 'タッチイベント', 'Pointer Events', 'ポインターイベント', 'ドラッグ&ドロップ', 'IME', 'composition event', 'contenteditable',
  'Drag and Drop API', 'File API', 'FileReader', 'Streams API', 'Web Crypto', 'Performance API', 'PerformanceObserver', 'Navigation Timing',
  'Beacon API', 'sendBeacon', 'Page Visibility API', 'BroadcastChannel', 'postMessage', 'iframe', 'sandbox属性', 'srcdoc', 'Popover API', 'dialog要素',
  'details要素', 'Declarative Shadow DOM', 'import maps', 'ImportMap', 'Speculation Rules', 'Anchor Positioning', 'Histoire', 'Playroom', 'ヘッドレスUI',
  'Headless UI', 'Radix', 'shadcn/ui', 'Vuetify', 'Element Plus', 'Nuxt UI', 'PrimeVue', 'Material Design', 'Bootstrap', 'Figma', 'Figma Variables',
  'Dev Mode', 'Zeroheight', 'Style Dictionary', 'スタイルガイド', 'コンポーネントカタログ',
]

// バックエンド・データベース
export const BACKEND_TERMS: readonly string[] = [
  'MongoDB', 'Mongoose', 'SQLite', 'MariaDB', 'Oracle', 'Cassandra', 'Elasticsearch', 'OpenSearch', 'Memcached', 'Aurora', 'RDS', 'Firestore',
  'Supabase', 'Neo4j', 'ClickHouse', 'Kafka', 'RabbitMQ', 'SQS', 'SNS', 'Pub/Sub', 'NATS', 'Celery', 'Sidekiq', 'BullMQ',
  'Golang', 'Rust', 'Scala', 'Elixir', 'Perl', 'Deno', 'Bun', 'NestJS', 'Fastify', 'Koa', 'Hono', 'Django', 'Flask', 'Actix', 'Axum', 'Tokio',
  'Ktor', 'Micronaut', 'Quarkus', 'Symfony', 'CodeIgniter', 'Sinatra', 'ASP.NET', 'Prisma', 'TypeORM', 'Sequelize', 'Drizzle', 'SQLAlchemy',
  'Hibernate', 'JPA', 'MyBatis', 'ActiveRecord', 'GORM', 'Alembic', 'Flyway', 'Liquibase', 'Gradle', 'Maven', 'Composer', 'pnpm', 'pip', 'HTTP',
  'HTTPS', 'TCP', 'UDP', 'クッキー', 'Protobuf', 'プロトコルバッファ', 'Swagger', 'スワッガー', 'エンドポイント', 'ルーター', 'コントローラ', 'コントローラー', 'リポジトリ',
  'リポジトリパターン', 'サービス層', 'ユースケース', 'ドメイン駆動設計', 'エンティティ', '値オブジェクト', 'ドメインモデル', 'クリーンアーキテクチャ', 'ヘキサゴナルアーキテクチャ', 'オニオンアーキテクチャ', 'レイヤードアーキテクチャ',
  '依存性注入', 'DIコンテナ', 'シングルトン', 'ファクトリ', 'ミドルウェア層', 'インターセプタ', 'デコレータ', 'ステータスコード', 'ペイロード', 'シリアライズ', 'デシリアライズ', 'エスケープ', 'DTO', 'スキーマ定義', 'スキーマ設計',
  '正規化', '非正規化', 'テーブル設計', 'ER図', '外部キー', '主キー', 'ユニーク制約', '複合インデックス', 'カバリングインデックス', 'B-tree', 'ビーツリー', 'ハッシュインデックス', '実行計画', 'スロークエリ', 'クエリチューニング',
  'プリペアドステートメント', 'SQLインジェクション', 'ストアドプロシージャ', 'マテリアライズドビュー', 'パーティショニング', 'パーティション', 'シャーディング', 'シャード', 'レプリケーション', 'レプリカ', 'リードレプリカ', 'プライマリ',
  'フェイルオーバー', 'フェールオーバー', 'コネクションプール', 'コネクションプーリング', 'ACID', 'CAP定理', '結果整合性', '強整合性', '楽観ロック', '楽観的ロック', '悲観ロック', '悲観的ロック', '排他制御', 'デッドロック',
  'ロック競合', '分離レベル', 'トランザクション分離レベル', 'ダーティリード', 'ファントムリード', 'ノンリピータブルリード', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE', 'MVCC', 'WAL',
  'バキューム', 'セーブポイント', '二相コミット', '分散トランザクション', 'Saga', 'CQRS', 'イベントソーシング', 'Event Sourcing', 'イベント駆動', 'イベント駆動アーキテクチャ', 'メッセージキュー', 'メッセージブローカー',
  'パブサブ', 'Outbox', 'アウトボックスパターン', 'デッドレターキュー', 'リトライ', '指数バックオフ', 'エクスポネンシャルバックオフ', 'サーキットブレーカー', 'バルクヘッド', 'タイムアウト', 'べき等性', 'At-least-once',
  'Exactly-once', '非同期処理', '非同期', '同期処理', '並行処理', '並列処理', 'マルチスレッド', 'スレッドセーフ', 'ゴルーチン', 'コルーチン', 'プロミス', 'ワーカー', 'ジョブキュー', 'バックグラウンドジョブ', 'cron',
  'クーロン', 'スケジューラ', 'キャッシュ戦略', 'キャッシュヒット', 'キャッシュミス', 'キャッシュ無効化', 'キャッシュスタンピード', 'TTL', 'ライトスルー', 'ライトバック', 'Cache-Aside', 'レートリミット', 'レート制限',
  'スロットリング', 'トークンバケット', 'リーキーバケット', 'ロードバランサ', 'ロードバランサー', 'リバースプロキシ', 'エンジンエックス', 'API Gateway', 'APIゲートウェイ', 'BFF', 'マイクロサービス', 'モノリス',
  'モジュラーモノリス', 'サービスメッシュ', 'サイドカー', 'サービスディスカバリ', 'ヘルスチェック', 'スケールアウト', 'スケールアップ', '水平スケール', '垂直スケール', 'スケーラビリティ', '可用性', '冗長化', '耐障害性',
  'フォールトトレランス', 'ドッカー', 'コンテナ', 'オーケストレーション', 'サーバーレス', 'Serverless', 'Cloud Run', 'Fargate', 'EC2',
  '署名付きURL', 'Presigned URL', '全文検索', '転置インデックス', '形態素解析', 'Lucene', 'ベクトル検索', 'ベクトルDB', '埋め込み', 'pgvector', 'Webhook', 'ウェブフック', 'ポーリング',
  'ロングポーリング', 'SSE', 'ストリーミング', 'リアルタイム通信', 'SOAP', 'JSON-RPC', 'Thrift', 'Avro', 'Parquet', 'ETL', 'データパイプライン', 'データウェアハウス', 'データレイク',
  'Redshift', 'Snowflake', 'OLTP', 'OLAP', 'CDC', '変更データキャプチャ', 'Debezium', 'ソフトデリート', '論理削除', '物理削除', '監査ログ', '構造化ログ', 'トレーシング', '分散トレーシング',
  'OpenTelemetry', 'メトリクス', 'Prometheus', 'Grafana', 'APM', 'スタックトレース', 'プロファイリング', 'ベンチマーク', 'パフォーマンスチューニング', 'ボトルネック', 'レイテンシ', 'スループット', 'SLA',
  'SLO', 'RBAC', 'ABAC', 'ACL', 'SAML', 'OpenID Connect', 'リフレッシュトークン', 'アクセストークン', 'ベアラートークン', 'API キー', 'APIキー', 'パスワードハッシュ', 'bcrypt', 'Argon2',
  'ソルト', 'ペッパー', '暗号化', 'HMAC', '多要素認証', 'MFA', '二要素認証', '2FA', 'Passkey', 'パスキー', 'OWASP', 'ペネトレーションテスト', 'シークレット管理', 'KMS', '統合テスト',
  'フィクスチャ', 'シーダー', 'シード', 'ファクトリー', 'リファクタリング', '静的解析', 'リンター', 'フォーマッター', 'ポリモーフィズム', 'カプセル化', 'インターフェース', 'ガード節', '例外処理', 'エラーハンドリング',
  'Null安全', 'ヌルセーフティ', 'ストラテジー', 'オブザーバー', 'ブルーグリーンデプロイ', 'ローリングアップデート', 'フィーチャートグル', 'ダウンタイム', 'ゼロダウンタイム', 'PITR', 'リカバリ',
  'ディザスタリカバリ', 'スナップショット', 'ベンダーロックイン',
  'API', 'REST', 'GraphQL', 'gRPC', 'WebSocket', 'SQL', 'MySQL', 'PostgreSQL', 'DynamoDB', 'Redis', 'ORM', 'Node.js', 'Python', 'Laravel', 'PHP', 'Rails', 'Ruby', 'Java', 'Kotlin', 'Spring', 'FastAPI',
  'マイグレーション', 'トランザクション', 'インデックス', 'N+1', 'クエリ', 'バッチ', 'キュー', 'ミドルウェア', '認証', '認可', 'OAuth', 'JWT', 'セッション管理', 'ページネーション', '冪等',
]

// インフラ・クラウド・運用
export const INFRA_TERMS: readonly string[] = [
  'bash', 'zsh', 'シェルスクリプト', 'systemd', 'systemctl', 'journalctl', 'crontab', 'SSH', 'SCP', 'rsync', 'sudo', 'chmod', 'chown', 'iptables',
  'firewalld', 'SELinux', 'tmux', 'Ubuntu', 'Debian', 'CentOS', 'Alpine', 'Amazon Linux', 'デーモン', 'カーネル', 'inode', 'ファイルディスクリプタ', 'OOMキラー', 'スワップ',
  'ロードアベレージ', 'CPU使用率', 'tcpdump', 'strace', 'lsof', 'netstat', 'traceroute', 'curl', 'wget', 'フォワードプロキシ', 'ALB', 'NLB', 'ELB', 'Route53', 'キープアライブ',
  'CIDR', 'サブネット', 'サブネットマスク', 'ゲートウェイ', 'NAT', 'NATゲートウェイ', 'プライベートサブネット', 'パブリックサブネット', 'VPC', 'VPCピアリング', 'Transit Gateway', 'PrivateLink',
  'VPCエンドポイント', 'セキュリティグループ', 'ネットワークACL', 'ネットワーク分離', '踏み台サーバー', '踏み台', 'バスチオン', 'Direct Connect', 'IPアドレス', 'IPv6', 'ポートフォワーディング', 'ポート開放', 'プロキシ',
  'ICMP', 'mTLS', '証明書', 'SSL証明書', 'Let\'s Encrypt', 'ACM', 'CNAME', 'Aレコード', 'DNSSEC', 'ネームサーバー', 'ゾーン', 'Anycast', 'オリジンサーバー', 'キャッシュヒット率',
  'Fastly', 'Cloudflare', 'Akamai', 'WAF', 'DDoS', 'IAM', 'IAMロール', 'IAMポリシー', '最小権限', '最小権限の原則', 'AssumeRole', 'Secrets Manager', 'Parameter Store',
  'シークレット', 'HashiCorp Vault', 'GuardDuty', 'CloudTrail', 'AWS Config', 'Security Hub', '脆弱性スキャン', 'Trivy', 'SBOM', 'EBS', 'EFS',
  'ElastiCache', 'SES', 'EventBridge', 'Step Functions', 'Kinesis', 'EKS', 'ECSタスク', 'App Runner', 'Elastic Beanstalk', 'Amplify',
  'CloudFormation', 'CDK', 'Systems Manager', 'Auto Scaling', 'オートスケーリング', 'スポットインスタンス', 'リザーブドインスタンス', 'Savings Plans', 'Cost Explorer',
  'Compute Engine', 'GKE', 'Cloud Functions', 'Cloud Storage', 'Cloud SQL', 'Spanner', 'Cloud Build', 'Artifact Registry', 'Cloud Logging',
  'Cloud Monitoring', 'Cloud Armor', 'Cloud DNS', 'Azure Functions', 'AKS', 'Blob Storage', 'Cosmos DB', 'Azure DevOps', 'Entra ID',
  'Active Directory', 'Docker Compose', 'Dockerfile', 'docker-compose', 'コンテナイメージ', 'コンテナレジストリ', 'マルチステージビルド', 'Pod', 'ポッド', 'Deployment',
  'StatefulSet', 'DaemonSet', 'ConfigMap', 'Ingress', 'kubectl', 'Helm', 'Kustomize', 'CRD', 'HPA', 'VPA', 'Karpenter', 'Cluster Autoscaler',
  'kubelet', 'etcd', 'CoreDNS', 'containerd', 'Podman', 'OCI', 'Kubernetes Probe', 'liveness probe', 'readiness probe', 'Terraform Cloud', 'tfstate',
  'terraform plan', 'terraform apply', 'Terragrunt', 'OpenTofu', 'Pulumi', 'Ansible', 'Packer', 'Vagrant', 'IaC', 'Infrastructure as Code',
  'インフラストラクチャ・アズ・コード', 'GitOps', 'Argo CD', 'ArgoCD', 'Argo Rollouts', 'Jenkins', 'GitLab CI', 'Tekton', 'Spinnaker', 'パイプライン', 'アーティファクト',
  'ブルーグリーンデプロイメント', 'カナリアデプロイ', 'ローリングデプロイ', 'ダークローンチ', 'ゼロダウンタイムデプロイ', 'メンテナンスウィンドウ', 'ホットフィックス', 'ロールフォワード', 'Istio', 'Linkerd', 'Envoy',
  'API ゲートウェイ', 'バックオフ', '冪等性', 'ステートレス', 'ステートフル', '水平スケーリング', '垂直スケーリング', 'スケールイン', '高可用性', 'フェイルバック', 'マルチAZ', 'マルチリージョン', 'RPO', 'RTO', '災害対策',
  'BCP', 'SLI', 'エラーバジェット', 'バーンレート', 'トイル', 'SRE', 'オンコール', 'PagerDuty', 'Opsgenie', 'インシデント', 'インシデント対応', '障害対応', '障害復旧', '初動対応', 'エスカレーション',
  'ポストモーテム', 'ふりかえり', '振り返り', '根本原因分析', 'RCA', '再発防止', 'Runbook', 'ランブック', '手順書', 'MTTR', 'MTBF', 'MTTD', 'カオスエンジニアリング', 'Chaos Monkey', '負荷試験',
  '負荷テスト', 'JMeter', 'レイテンシー', 'パーセンタイル', 'p99', 'キャパシティプランニング', 'Loki', 'Mimir', 'Alertmanager', 'PromQL', 'node_exporter', 'OTel', 'Jaeger',
  'Zipkin', 'X-Ray', 'トレース', 'スパン', 'ゴールデンシグナル', 'ログ集約', 'ログ基盤', 'ログ収集', 'ログローテーション', 'Fluentd', 'Fluent Bit', 'Logstash', 'Kibana', 'ELK', 'Splunk',
  'New Relic', 'Elastic APM', 'Zabbix', 'Nagios', '死活監視', '外形監視', 'アラート疲れ', 'アノマリー検知', 'ステータスページ', 'Statuspage', 'Cloudflare Workers', 'Heroku',
  'Fly.io', 'Backstage', 'プラットフォームエンジニアリング', 'DevOps', 'DevSecOps', 'DORA', 'デプロイ頻度', 'リードタイム', '変更失敗率',
  'Docker', 'Kubernetes', 'k8s', 'Terraform', 'AWS', 'GCP', 'Azure', 'CloudFront', 'CloudWatch', 'ECS', 'ECR', 'Lambda', 'S3', 'BigQuery', 'nginx', 'CDN', 'DNS', 'TLS', 'SSL', 'VPN',
  'CI/CD', 'CircleCI', 'GitHub Actions', 'デプロイ', 'インフラ', 'ロールバック', 'モニタリング', 'オブザーバビリティ', 'Datadog', 'Sentry', 'スケーリング', 'メモリリーク',
]

// 設計・品質・セキュリティ・AI・データ
export const DESIGN_TERMS: readonly string[] = [
  'Hexagonal Architecture', 'ポートアンドアダプター', 'Clean Architecture', 'ドメインイベント', 'Domain Event', 'Value Object', 'Repository Pattern', 'ユビキタス言語',
  '境界づけられたコンテキスト', 'Bounded Context', '腐敗防止層', 'Anti-Corruption Layer', 'ドメインサービス', 'ストラテジパターン', 'Strategy Pattern', 'オブザーバーパターン',
  'Observer Pattern', 'アダプタパターン', 'ファサード', 'ビルダーパターン', 'ファクトリメソッド', 'テンプレートメソッド', 'GoF', 'Dependency Injection', '制御の反転', 'Inversion of Control',
  '単一責任の原則', '開放閉鎖の原則', 'リスコフの置換原則', 'インターフェース分離の原則', '依存関係逆転の原則', '凝集度', '結合度', '疎結合', '高凝集', 'コンポジション', 'デメテルの法則', '関心の分離',
  'Separation of Concerns', 'DRY原則', 'KISS原則', 'YAGNI', 'サーガパターン', 'Circuit Breaker', 'べき等', 'Idempotency', 'Eventual Consistency', '競合状態',
  'Race Condition', 'バックプレッシャー', 'Exponential Backoff', 'N+1問題', 'RESTful', '技術的負債', 'Technical Debt', 'コードスメル',
  'Code Smell', '循環的複雑度', 'Cyclomatic Complexity', '認知的複雑度', 'Static Analysis', 'Linter', 'フォーマッタ', '保守性', '信頼性', '拡張性', '可観測性',
  'Observability', 'デッドコード', '重複コード', 'マジックナンバー', 'God Class', 'スパゲッティコード', 'ボーイスカウトルール', 'ISO 25010', 'ペアプログラミング', 'モブプログラミング', 'コードレビュー', 'レビュー観点',
  'システムテスト', '受け入れテスト', '回帰テスト', 'リグレッションテスト', 'スモークテスト', 'サニティテスト', 'フェイク', 'テストダブル', 'テストピラミッド', 'ブラックボックステスト', 'ホワイトボックステスト', '同値分割', '境界値分析',
  'デシジョンテーブル', '状態遷移テスト', '分岐網羅', '命令網羅', '条件網羅', 'ミューテーションテスト', 'ミューテーションテスティング', 'Mutation Testing', 'プロパティベーステスト', 'Property-based Testing',
  'ファジング', 'Fuzzing', 'ストレステスト', '探索的テスト', 'フレイキーテスト', 'Flaky Test', 'BDD', 'ATDD', 'Given-When-Then', '契約テスト', 'コントラクトテスト', 'ISTQB', '脅威モデリング',
  'Threat Modeling', 'STRIDE', 'SAST', 'DAST', 'IAST', 'ゼロトラスト', '多層防御', '脆弱性診断', 'CVE', 'CVSS', 'CWE', 'ASVS', 'コマンドインジェクション', 'ディレクトリトラバーサル',
  'SSRF', 'オープンリダイレクト', 'セッション固定', 'セッションハイジャック', 'クリックジャッキング', 'シークレットスキャン', 'ゼロデイ', 'セキュアコーディング', 'セキュリティバイデザイン', 'シフトレフト', 'エスケープ処理', '入力検証',
  'レッドチーム', 'バグバウンティ', 'SLSA', 'Sigstore', 'タイポスクワッティング', 'Dependency Confusion', 'プロンプトインジェクション', 'アジャイル', 'スクラム', 'カンバン', 'スプリント', 'バックログ',
  'ユーザーストーリー', '受け入れ基準', 'ストーリーポイント', 'ベロシティ', 'レトロスペクティブ', 'MVP', 'PoC', 'スパイク', 'V字モデル', '要件定義', '非機能要件', '機能要件', 'トレーサビリティ', 'Definition of Done',
  '継続的インテグレーション', '継続的デリバリー', '後方互換性', '破壊的変更', 'RFC', 'バージョン管理', 'リベース', 'チェリーピック', 'cherry-pick', 'スカッシュ', 'squash merge', 'スタッシュ', 'git bisect',
  'reflog', 'worktree', 'サブモジュール', 'トランクベース開発', 'Git Flow', 'GitHub Flow', 'フィーチャーブランチ', 'CODEOWNERS', 'ブランチ保護', 'ドラフトPR', 'LLM', '大規模言語モデル', 'RAG',
  '検索拡張生成', 'プロンプトエンジニアリング', 'Prompt Engineering', 'コンテキストエンジニアリング', 'Context Engineering', 'エンベディング', 'Embedding', 'ベクトルデータベース', 'ファインチューニング',
  'Fine-tuning', '事前学習', '転移学習', 'RLHF', '量子化', 'ハルシネーション', 'Hallucination', 'コンテキストウィンドウ', 'Few-shot', 'Zero-shot', 'Chain of Thought', '思考の連鎖',
  'システムプロンプト', 'Function Calling', 'ツール呼び出し', 'Model Context Protocol', 'AIエージェント', 'サブエージェント', 'マルチエージェント', 'ガードレール', 'Evals', 'LLM-as-a-Judge',
  'プロンプトキャッシュ', '構造化出力', 'ジェイルブレイク', '過学習', 'Overfitting', '交差検証', '機械学習', '深層学習', 'ディープラーニング', 'ニューラルネットワーク', 'Transformer', '教師あり学習', '教師なし学習',
  '強化学習', '特徴量エンジニアリング', 'MLOps', 'LLMOps', 'データドリフト', '再現率', '適合率', '混同行列', 'データマート', 'ELT', 'データリネージ', 'データカタログ', 'データガバナンス', 'マスタデータ',
  'データクレンジング', '名寄せ', 'スタースキーマ', 'ストリーム処理', 'バッチ処理', 'データ契約', '匿名化', '仮名化', 'PII',
  'アーキテクチャ', 'リファクタ', 'テスト', 'パフォーマンス', 'セキュリティ', '脆弱性', 'XSS', 'CSRF', 'CORS', 'ADR', 'DDD', 'SOLID', 'デザインパターン', '依存関係', 'カバレッジ', 'E2E', 'TDD',
]

// 出典から取得（MDN・Kubernetes・CNCF の用語集）
export const GLOSSARY_TERMS: readonly string[] = [
  'accessibility tree', 'accessible name', 'ajax', 'bfcache', 'call stack', 'certificate authority', 'cipher suite', 'cross-site scripting', 'crud',
  'denial of service', 'digital signature', 'DNS over HTTPS', 'first contentful paint', 'first input delay', 'garbage collection',
  'graceful degradation', 'hash function', 'head-of-line blocking', 'hoisting', 'idempotent', 'jank', 'just-in-time compilation', 'lazy load',
  'lossless compression', 'main thread', 'man-in-the-middle', 'MITM', 'MIME type', 'nonce', 'preflight request', 'principle of least privilege',
  'progressive enhancement', 'progressive web apps', 'proxy server', 'pseudo-class', 'pseudo-element', 'public-key cryptography',
  'regular expression', 'replay attack', 'responsive web design', 'round-trip time', 'same-origin policy', 'session hijacking', 'shadow tree',
  'smoke test', 'social engineering', 'speed index', 'SQL injection', 'state machine', 'time to first byte', 'type coercion', 'vendor prefix',
  'visual viewport', 'web performance', 'camel case', 'kebab case', 'snake case', 'deep copy', 'shallow copy', 'minification', 'serialization',
  'sanitization', 'admission controller', 'control plane', 'container runtime', 'helm chart', 'horizontal pod autoscaler', 'init container',
  'kube-apiserver', 'kube-proxy', 'kube-scheduler', 'kubeadm', 'minikube', 'network policy', 'persistent volume', 'pod disruption budget',
  'replica set', 'resource quota', 'service account', 'sidecar container', 'static pod', 'storage class', 'taint', 'toleration',
  'ephemeral container', 'finalizer', 'CustomResourceDefinition', 'operator pattern', 'security context', 'feature gates', 'auto-scaling',
  'blue-green deployment', 'canary deployment', 'chaos engineering', 'container image', 'container orchestration', 'containerization',
  'continuous delivery', 'continuous deployment', 'continuous integration', 'eBPF', 'edge computing', 'event-driven architecture', 'event streaming',
  'function as a service', 'horizontal scaling', 'hypervisor', 'idempotence', 'immutable infrastructure', 'load balancer',
  'microservices architecture', 'multitenancy', 'mutual TLS', 'platform engineering', 'policy as code', 'role-based access control', 'scalability',
  'security chaos engineering', 'self-healing', 'service discovery', 'service mesh', 'shift left', 'site reliability engineering', 'stateful apps',
  'stateless apps', 'vertical scaling', 'virtual machine', 'virtualization', 'zero trust', 'version control',
]

// 出典から取得（Qiita の人気タグ）
export const QIITA_TERMS: readonly string[] = [
  'iOS', 'Android', 'Vue.js', '生成AI', 'GoogleCloud',
  'Flutter', 'DeepLearning', 'WordPress', 'Firebase', 'jQuery', 'SpringBoot', 'PowerShell',
  'ShellScript', 'アルゴリズム', 'フロントエンド', 'IoT', 'GitHubActions', 'Databricks', 'OpenCV', 'Gemini', 'TensorFlow', 'OpenAI', 'pandas',
  'Objective-C', 'Markdown', 'MachineLearning', 'SwiftUI', 'Apache', '.NET', 'Dart', '環境構築', 'データサイエンス', 'VirtualBox', 'Blockchain',
  '自然言語処理', 'PyTorch', 'RSpec', 'reactnative', 'homebrew', 'Selenium', '画像処理', 'オブジェクト指向', 'matplotlib', 'スクレイピング', 'CLI', 'GitLab', 'Haskell',
  'numpy', 'aws-cli', 'oraclecloud', 'Jupyter', 'Ethereum', 'Keras', 'RPA', '正規表現', 'SQLServer', 'APIGateway',
  'bedrock', 'CICD', 'Anthropic', 'node-red', 'GPU', 'vmware', '開発環境', 'scikit-learn', 'tailwindcss', 'GitHubCopilot', 'REST-API',
  'Webアプリケーション', 'CakePHP', 'Electron', 'LangChain', 'NLP', 'ffmpeg', 'chrome-extension', 'solidity',
  '画像認識', 'devise', 'CUDA', 'WebAPI', 'three.js', 'OracleDatabase', 'ローカルLLM', 'JetpackCompose', 'cloud9',
  'ollama', 'Lua', 'gulp', 'WindowsServer', 'openshift', 'pyenv', 'GoogleAnalytics', 'FreeBSD', 'Streamlit', 'mecab', 'Dify',
  'OpenSSL', 'JupyterNotebook', 'SaaS', 'ASP.NET_Core', 'cognito', 'GithubPages', 'NewRelic', 'Bitcoin', 'CoffeeScript', 'archLinux', 'stripe',
  'expo', 'proxmox', 'mqtt', 'GoogleMapsAPI', 'PHPUnit',
]

// スクラム・アジャイル
export const SCRUM_TERMS: readonly string[] = [
  'Scrum', 'スプリントプランニング', 'スプリントレビュー', 'スプリントゴール', 'スプリントバックログ', 'デイリースクラム',
  'デイリースタンドアップ', '振り返り会', 'プロダクトバックログ', 'バックログリファインメント', 'リファインメント', 'インクリメント',
  'プロダクトオーナー', 'スクラムマスター', 'スクラムチーム', '完成の定義', '受け入れ条件', 'Definition of Ready',
  'プランニングポーカー', 'バーンダウンチャート', 'バーンアップチャート', 'エピック', 'タイムボックス', 'WIP制限',
  'エクストリームプログラミング', 'リーン開発', 'MoSCoW',
  'OKR',
]

// アーキテクチャ
export const ARCHITECTURE_TERMS: readonly string[] = [
  'ポートアンドアダプタ', 'コンテキストマップ', '集約ルート', 'ユースケース層', 'ドメイン層', 'インフラ層',
  'プレゼンテーション層', 'アプリケーション層', 'Sagaパターン', '依存性逆転', '依存方向', 'SOLID原則',
  '密結合', '単一障害点', 'ストラングラーフィグ', 'C4モデル', 'アンチパターン', 'トレードオフ',
]

// プロビジョニング・構成管理
export const PROVISIONING_TERMS: readonly string[] = [
  'プロビジョニング', 'プロビジョナー', 'デプロビジョニング', 'AWS CDK', 'Puppet', 'SaltStack',
  'cloud-init', 'ドリフト検知', '構成ドリフト', '構成管理', 'ゴールデンイメージ', 'ブートストラップ',
  'コンテナオーケストレーション', 'イミュータブルインフラ', '宣言的構成', 'FluxCD', 'オートスケール', '踏み台サーバ',
  // リリース手法
  'staggered release', 'staged rollout', 'phased rollout', '段階的リリース',
]

// デザインパターン: フロントエンド
export const FRONTEND_PATTERN_TERMS: readonly string[] = [
  'Container/Presentational', 'Presentational Component', 'Container Component', 'Compound Components', 'Render Props', 'Higher-Order Component',
  'レンダーレスコンポーネント', 'Provider パターン', 'MVC', 'MVP パターン', 'MVVM', 'Flux',
  '単方向データフロー', 'Islands Architecture', 'Micro Frontends', 'マイクロフロントエンド', 'PRPL', 'Optimistic UI',
  'Feature-Sliced Design',
]

// デザインパターン: バックエンド
export const BACKEND_PATTERN_TERMS: readonly string[] = [
  'Singleton', 'ファクトリーメソッド', 'Abstract Factory', 'プロトタイプパターン', 'アダプターパターン', 'デコレーターパターン',
  'Facade', 'プロキシパターン', 'コンポジットパターン', 'ストラテジーパターン', 'コマンドパターン', 'ステートパターン',
  'Chain of Responsibility', 'メディエーター', 'DAO', 'Active Record', 'Data Mapper', 'Unit of Work',
  'トランザクションスクリプト', 'Outboxパターン', 'N層アーキテクチャ',
]

// デザインパターン: インフラ・SRE
export const INFRA_PATTERN_TERMS: readonly string[] = [
  'サイドカーパターン', 'アンバサダーパターン', 'Ambassador pattern', 'Bulkhead', 'リトライパターン', 'リーダー選出',
  'アクティブ・スタンバイ', 'アクティブ・アクティブ', 'ハブアンドスポーク', 'ファンアウト',
]

// デザインパターン: UI/UX デザイン
export const UI_PATTERN_TERMS: readonly string[] = [
  'UIパターン', 'インタラクションパターン', 'モーダルダイアログ', 'ハンバーガーメニュー', 'ブレッドクラム', 'パンくずリスト',
  'スケルトンスクリーン', 'プログレッシブディスクロージャー', 'マスター・ディテール', 'ウィザード形式', 'Fパターン', 'Zパターン',
  'ダークパターン', 'ヒューリスティック評価', 'ペルソナ', 'カスタマージャーニーマップ', 'ワイヤーフレーム', 'プロトタイピング',
  'ユーザビリティテスト', '情報アーキテクチャ',
]

// デザインパターン: QA・テスト
export const TEST_PATTERN_TERMS: readonly string[] = [
  'Page Object', 'ページオブジェクトモデル', 'Arrange-Act-Assert', 'Testing Trophy', 'Object Mother', 'Test Data Builder',
  'パラメタライズドテスト',
]

// デザインパターン: データ・AI
export const DATA_PATTERN_TERMS: readonly string[] = [
  'メダリオンアーキテクチャ', 'Lambdaアーキテクチャ', 'Kappaアーキテクチャ', 'データメッシュ', 'データレイクハウス', 'ディメンショナルモデリング',
  'スノーフレークスキーマ', 'ReActパターン', 'Reflectionパターン', 'オーケストレーターワーカー',
]

// デザインパターン: セキュリティ
export const SECURITY_PATTERN_TERMS: readonly string[] = [
  'Valet Key', 'Gatekeeper パターン', 'Federated Identity', 'フェデレーション認証', 'Token Relay', 'PKCE',
  'Secure by Default', 'セキュアバイデフォルト', 'トラストバウンダリ', '信頼境界',
]

export const TECH_TERMS: readonly string[] = [...FRONTEND_TERMS, ...BACKEND_TERMS, ...INFRA_TERMS, ...DESIGN_TERMS, ...GLOSSARY_TERMS, ...QIITA_TERMS, ...SCRUM_TERMS, ...ARCHITECTURE_TERMS, ...PROVISIONING_TERMS, ...FRONTEND_PATTERN_TERMS, ...BACKEND_PATTERN_TERMS, ...INFRA_PATTERN_TERMS, ...UI_PATTERN_TERMS, ...TEST_PATTERN_TERMS, ...DATA_PATTERN_TERMS, ...SECURITY_PATTERN_TERMS]

const PLAIN = /^[A-Za-z][A-Za-z0-9]*$/
const ASCII_ONLY = /^[\x20-\x7e]+$/
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

const plain = new Map<string, string>()
const others: { term: string; re: RegExp }[] = []
for (const term of TECH_TERMS) {
  if (PLAIN.test(term)) {
    if (!plain.has(term.toLowerCase())) plain.set(term.toLowerCase(), term)
  } else {
    others.push({ term, re: ASCII_ONLY.test(term) ? new RegExp(`(?<![A-Za-z])${escape(term)}(?![A-Za-z])`, 'i') : new RegExp(escape(term), 'i') })
  }
}
const WORD = /[A-Za-z][A-Za-z0-9]*/g

/** テキストに出てくる技術用語（重複なし。単語として拾った語、そのほかの語の順） */
export function findTechTerms(text: string): string[] {
  const found = new Set<string>()
  for (const m of text.matchAll(WORD)) {
    const w = m[0].toLowerCase()
    // `Vue3` のように語の末尾に数字が付く場合も、数字を除いた語として数える
    const hit = plain.get(w) ?? plain.get(w.replace(/[0-9]+$/, ''))
    if (hit) found.add(hit)
  }
  for (const o of others) if (o.re.test(text)) found.add(o.term)
  return [...found]
}

/** 長い語から順に照合する（`Shadow DOM` を数えたら、その中の `DOM` は数えない） */
const byLength = [...others].sort((a, b) => b.term.length - a.term.length).map((o) => ({ term: o.term, re: o.re, all: new RegExp(o.re.source, 'gi') }))

/** テキストに出てくる技術用語と、その回数。重なる語は、長いほうだけを数える */
export function countTechTerms(text: string): Map<string, number> {
  const counts = new Map<string, number>()
  const bump = (term: string, n: number) => counts.set(term, (counts.get(term) ?? 0) + n)
  let rest = text
  for (const o of byLength) {
    if (!o.re.test(rest)) continue
    rest = rest.replace(o.all, () => {
      bump(o.term, 1)
      return ' '
    })
  }
  for (const m of rest.matchAll(WORD)) {
    const w = m[0].toLowerCase()
    const hit = plain.get(w) ?? plain.get(w.replace(/[0-9]+$/, ''))
    if (hit) bump(hit, 1)
  }
  return counts
}
