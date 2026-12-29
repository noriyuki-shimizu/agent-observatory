import type { TermCategory } from '~~/shared/types'
import { BACKEND_TERMS, DESIGN_TERMS, FRONTEND_TERMS, GLOSSARY_TERMS, INFRA_TERMS, PROVISIONING_TERMS, QIITA_TERMS, FRONTEND_PATTERN_TERMS, BACKEND_PATTERN_TERMS, INFRA_PATTERN_TERMS, UI_PATTERN_TERMS, TEST_PATTERN_TERMS, DATA_PATTERN_TERMS, SECURITY_PATTERN_TERMS } from './tech-terms'

// 技術用語の分野。まず辞書のまとまりで決め、そのまとまりと違う分野の語だけを、下の一覧で上書きする
const words = (s: string) => s.split('|')

const SECURITY = words(
  'CSP|Content Security Policy|SameSite|HttpOnly|Secure属性|HSTS|サニタイズ|sanitize|DOMPurify|Trusted Types|OIDC|SSO|Passkey|パスキー|OWASP|ペネトレーションテスト|シークレット管理|KMS|RBAC|ABAC|ACL|SAML|OpenID Connect|OAuth|JWT|認証|認可|リフレッシュトークン|アクセストークン|ベアラートークン|API キー|APIキー|パスワードハッシュ|bcrypt|Argon2|ソルト|ペッパー|暗号化|HMAC|多要素認証|MFA|二要素認証|2FA|SQLインジェクション|WAF|DDoS|mTLS|証明書|SSL証明書|シークレット|HashiCorp Vault|GuardDuty|' +
  'Threat Modeling|脅威モデリング|STRIDE|SAST|DAST|IAST|ゼロトラスト|多層防御|脆弱性診断|CVE|CVSS|CWE|ASVS|コマンドインジェクション|ディレクトリトラバーサル|SSRF|オープンリダイレクト|セッション固定|セッションハイジャック|クリックジャッキング|シークレットスキャン|ゼロデイ|セキュアコーディング|セキュリティバイデザイン|エスケープ処理|入力検証|レッドチーム|バグバウンティ|SLSA|Sigstore|タイポスクワッティング|Dependency Confusion|セキュリティ|脆弱性|XSS|CSRF|CORS|' +
  'certificate authority|cipher suite|cross-site scripting|denial of service|digital signature|DNS over HTTPS|man-in-the-middle|MITM|nonce|principle of least privilege|public-key cryptography|replay attack|same-origin policy|session hijacking|social engineering|SQL injection|sanitization|security context|mutual TLS|role-based access control|security chaos engineering|zero trust|OpenSSL|cognito',
)

const AI_DATA = words(
  'プロンプトインジェクション|LLM|大規模言語モデル|RAG|検索拡張生成|プロンプトエンジニアリング|Prompt Engineering|コンテキストエンジニアリング|Context Engineering|エンベディング|Embedding|ベクトルデータベース|ファインチューニング|Fine-tuning|事前学習|転移学習|RLHF|量子化|ハルシネーション|Hallucination|コンテキストウィンドウ|Few-shot|Zero-shot|Chain of Thought|思考の連鎖|システムプロンプト|Function Calling|ツール呼び出し|Model Context Protocol|AIエージェント|サブエージェント|マルチエージェント|ガードレール|Evals|LLM-as-a-Judge|プロンプトキャッシュ|構造化出力|ジェイルブレイク|過学習|Overfitting|交差検証|機械学習|深層学習|ディープラーニング|ニューラルネットワーク|Transformer|教師あり学習|教師なし学習|強化学習|特徴量エンジニアリング|MLOps|LLMOps|データドリフト|再現率|適合率|混同行列|データマート|ELT|データリネージ|データカタログ|データガバナンス|マスタデータ|データクレンジング|名寄せ|スタースキーマ|ストリーム処理|データ契約|匿名化|仮名化|PII|' +
  '生成AI|DeepLearning|Databricks|OpenCV|Gemini|TensorFlow|OpenAI|pandas|MachineLearning|データサイエンス|自然言語処理|PyTorch|画像処理|matplotlib|numpy|Jupyter|Keras|bedrock|Anthropic|scikit-learn|GitHubCopilot|LangChain|NLP|画像認識|CUDA|ローカルLLM|ollama|Streamlit|mecab|Dify|JupyterNotebook',
)

const FRONTEND = words(
  'accessibility tree|accessible name|ajax|bfcache|first contentful paint|first input delay|graceful degradation|hoisting|jank|lazy load|main thread|MIME type|preflight request|progressive enhancement|progressive web apps|pseudo-class|pseudo-element|responsive web design|shadow tree|speed index|type coercion|vendor prefix|visual viewport|web performance|' +
  'iOS|Android|Vue.js|Flutter|WordPress|jQuery|フロントエンド|SwiftUI|reactnative|tailwindcss|chrome-extension|three.js|JetpackCompose|gulp|GoogleAnalytics|CoffeeScript|expo|GoogleMapsAPI|Electron|Objective-C|Dart',
)

const BACKEND = words(
  'crud|hash function|idempotent|proxy server|serialization|state machine|event-driven architecture|event streaming|SpringBoot|Firebase|RSpec|SQLServer|REST-API|CakePHP|devise|WebAPI|OracleDatabase|WebアプリケーションASP.NET_Core|Webアプリケーション|ASP.NET_Core|.NET|PHPUnit|solidity|Ethereum|Bitcoin|Blockchain|stripe|mqtt|Lua|Haskell|スクレイピング',
)

const INFRA = words('カナリアリリース|フィーチャーフラグ|feature flag|フィーチャートグル|ブルーグリーンデプロイ|ローリングアップデート|GoogleCloud|PowerShell|ShellScript|GitHubActions|IoT|Apache|環境構築|VirtualBox|homebrew|GitLab|oraclecloud|aws-cli|APIGateway|CICD|node-red|GPU|vmware|開発環境|cloud9|WindowsServer|openshift|pyenv|FreeBSD|GithubPages|NewRelic|archLinux|proxmox')

const DESIGN = words('A/Bテスト|smoke test|camel case|kebab case|snake case|deep copy|shallow copy|minification|version control|shift left|アルゴリズム|Markdown|Selenium|オブジェクト指向|正規表現|regular expression|RPA|SaaS|CLI|ffmpeg|garbage collection|call stack|just-in-time compilation|lossless compression')

const map = new Map<string, TermCategory>()
const assign = (terms: readonly string[], category: TermCategory) => {
  for (const t of terms) map.set(t, category)
}
assign(FRONTEND_TERMS, 'frontend')
assign(BACKEND_TERMS, 'backend')
assign(INFRA_TERMS, 'infra')
assign(DESIGN_TERMS, 'design')
// 用語集は、Kubernetes・CNCF の語がほとんどなのでインフラを基本にする
assign(GLOSSARY_TERMS, 'infra')
assign(QIITA_TERMS, 'design')
assign(PROVISIONING_TERMS, 'infra')
// 職能ごとのデザインパターン
assign(FRONTEND_PATTERN_TERMS, 'frontend')
assign(BACKEND_PATTERN_TERMS, 'backend')
assign(INFRA_PATTERN_TERMS, 'infra')
assign(UI_PATTERN_TERMS, 'design')
assign(TEST_PATTERN_TERMS, 'design')
assign(DATA_PATTERN_TERMS, 'ai')
assign(SECURITY_PATTERN_TERMS, 'security')
assign(FRONTEND, 'frontend')
assign(BACKEND, 'backend')
assign(INFRA, 'infra')
assign(DESIGN, 'design')
assign(SECURITY, 'security')
assign(AI_DATA, 'ai')

export const categoryOf = (term: string): TermCategory => map.get(term) ?? 'design'
