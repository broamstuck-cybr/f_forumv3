export type AppRoute =
  | 'landing'
  | 'home'
  | 'explore'
  | 'experience'
  | 'workspace'
  | 'community'
  | 'profile'
  | 'settings'
  | 'admin'
  | 'honor'
  | 'not-found';

export type UiMode = 'eco' | 'balanced' | 'fabulous';

export type DimensionView =
  | AppRoute
  | 'clubs'
  | 'qa'
  | 'threads'
  | 'chat'
  | 'memory'
  | 'chronicles'
  | 'coming-soon'
  | 'exam-vault'
  | 'exam-viewer';

export type AIActivityState = 'idle' | 'thinking' | 'streaming' | 'verified' | 'error';

export type AIStreamingStage = 'idle' | 'routing' | 'generating' | 'checking' | 'done' | 'error';

export type AIProtocol = 'openai-compatible' | 'anthropic' | 'gemini';

export type ThemeMode = 'dark' | 'light';

export type ThemeEffect = 'droplet' | 'rain' | 'diwali' | 'none';

export type WallpaperPreset =
  | 'auto'
  | 'dark'
  | 'light'
  | 'ember'
  | 'harbour'
  | 'aurora'
  | 'constellation'
  | 'indigo'
  | 'lilac'
  | 'lagoon'
  | 'sunset'
  | 'sage';

export type UserRole = 'user' | 'admin' | 'SUPER_ADMIN' | 'CLUB_LEADER' | 'STUDENT';

export interface User {
  id: string;
  username: string;
  name: string;
  email?: string;
  role: 'user' | 'admin';
  avatar?: string;
  bio?: string;
  createdAt: string;
  level?: number;
  xp?: number;
  scopedClubIds?: string[];
}

export interface QuotaState {
  subjectId: string;
  subjectType: 'guest' | 'user' | 'admin';
  used: number;
  limit: number | null;
  remaining: number | null;
  unlimited: boolean;
  exhausted: boolean;
  updatedAt: string;
  dailyUsed?: number;
  dailyLimit?: number | null;
  ipUsed?: number;
  ipLimit?: number | null;
  resetAt?: string;
  role?: 'user' | 'admin' | 'guest';
  sandboxEnabled?: boolean;
}

export type SourceLibraryName = 'threeui' | 'pinui' | 'motionsites' | 'lucianlabs' | 'codefronts';

export interface SourceCatalogItem {
  id: string;
  title: string;
  sourceLibrary: SourceLibraryName;
  category: string;
  subcategory: string;
  tags: string[];
  runtime: string;
  style: string;
  license: string;
  officialUrl: string;
  archivePath: string;
  description: string;
  previewHtml?: string;
  previewCss?: string;
  previewImage?: string;
  promptSpec?: string;
}

export type ResourceGroup =
  | 'AI Tools'
  | 'Prompts'
  | 'GitHub Repositories'
  | 'Skills & Rules'
  | 'UI/UX'
  | 'Documentation'
  | 'Learning'
  | 'Dev Tools';

export type VerificationStatus = 'verified_tested' | 'verified_info' | 'unverified';

export interface ResourceItem {
  id: string;
  title: string;
  group: ResourceGroup;
  category: string;
  tags: string[];
  officialUrl: string;
  license: string;
  compatibility: string;
  lastVerified: string;
  status: VerificationStatus;
  description: string;
  snippet?: string;
}

export interface AttachedContextItem {
  id: string;
  kind: 'template' | 'resource' | 'community-drop' | 'blueprint';
  title: string;
  sourceLibrary?: string;
  summary: string;
  payload?: string;
  tags?: string[];
}

export interface WorkspaceFile {
  path: string;
  content: string;
  language: 'html' | 'css' | 'javascript' | 'typescript' | 'json' | 'markdown';
  summary?: string;
  updatedAt: string;
}

export interface WorkspaceSnapshot {
  id: string;
  label: string;
  createdAt: string;
  files: WorkspaceFile[];
}

export interface DiffLine {
  type: 'context' | 'add' | 'del';
  oldLineNumber: number | null;
  newLineNumber: number | null;
  content: string;
}

export interface DiffSplitRow {
  leftLineNumber: number | null;
  leftContent: string;
  leftType: 'context' | 'del' | 'empty';
  rightLineNumber: number | null;
  rightContent: string;
  rightType: 'context' | 'add' | 'empty';
}

export interface DiffHunk {
  header: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
}

export interface DiffEntry {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'unchanged';
  additions: number;
  deletions: number;
  oldContent: string;
  newContent: string;
  unifiedPatch: string;
  hunks: DiffHunk[];
  splitRows: DiffSplitRow[];
}

export type CheckCategory =
  | 'html_structure'
  | 'js_syntax'
  | 'responsive_layout'
  | 'internal_links'
  | 'secret_scan'
  | 'accessibility';

export type CheckStatus = 'pass' | 'warn' | 'fail';

export interface CheckIssue {
  file: string;
  line?: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  ruleId: string;
}

export interface CheckResult {
  id: string;
  category: CheckCategory;
  title: string;
  status: CheckStatus;
  summary: string;
  issues: CheckIssue[];
  checkedAt: string;
  durationMs: number;
}

export interface ChecksReport {
  overallStatus: CheckStatus;
  passCount: number;
  warnCount: number;
  failCount: number;
  results: CheckResult[];
  ranAt: string;
}

export type ProcessStatus = 'running' | 'completed' | 'failed';

export interface ProcessItem {
  id: string;
  name: string;
  kind: 'ai_generation' | 'static_checks' | 'diff_compute' | 'zip_export' | 'setup_bundle';
  status: ProcessStatus;
  startedAt: string;
  completedAt?: string;
  detail: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
  changedFiles?: string[];
  fallback?: boolean;
  upstreamError?: string;
  modelUsed?: string;
  protocolUsed?: AIProtocol;
}

export interface WorkspaceProject {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  activeFilePath: string;
  files: WorkspaceFile[];
  previousFiles: WorkspaceFile[];
  snapshots: WorkspaceSnapshot[];
  messages: ChatMessage[];
  attachedItems: AttachedContextItem[];
  diffs: DiffEntry[];
  checksReport: ChecksReport | null;
  processes: ProcessItem[];
  pinned?: boolean;
  archived?: boolean;
}

export type CommunityChannel = 'qa' | 'showcase' | 'drops' | 'clubs';

export interface CommunityAuthor {
  id: string;
  name: string;
  handle: string;
  avatarUrl?: string;
  role: string;
  bio?: string;
}

export interface CommunityAnswer {
  id: string;
  author: CommunityAuthor;
  createdAt: string;
  votes: number;
  content: string;
  isAccepted?: boolean;
  parentId?: string;
}

export interface CommunityShowcaseSnippet {
  html: string;
  css: string;
  js?: string;
}

export interface CommunityPostImage {
  id: string;
  url: string;
  alt: string;
}

export interface CommunityPollOption {
  id: string;
  label: string;
  votes: number;
}

export interface CommunityPoll {
  question: string;
  options: CommunityPollOption[];
  closesLabel?: string;
}

export interface ClubHandoverDossier {
  projectTitle: string;
  handoverNotes: string;
  nextMilestones: string[];
  architectureSummary?: string;
  ownerHandle?: string;
  updatedAt?: string;
}

export interface CommunityPost {
  id: string;
  channel: CommunityChannel;
  title: string;
  author: CommunityAuthor;
  category: string;
  tags: string[];
  createdAt: string;
  votes: number;
  upvotedBy?: string[];
  viewerUpvoted?: boolean;
  body?: string;
  description?: string;
  answersCount?: number;
  isAccepted?: boolean;
  acceptedAnswer?: CommunityAnswer;
  answers?: CommunityAnswer[];
  likes?: number;
  views?: number;
  demoSnippet?: CommunityShowcaseSnippet;
  images?: CommunityPostImage[];
  poll?: CommunityPoll;
  forks?: number;
  fileType?: string;
  payload?: string;
  name?: string;
  slug?: string;
  lead?: string;
  membersCount?: number;
  activeDossier?: ClubHandoverDossier;
  hidden?: boolean;
}

export interface CommunityChannelsData {
  qa: CommunityPost[];
  showcase: CommunityPost[];
  drops: CommunityPost[];
  clubs: CommunityPost[];
}

export type ModerationReportStatus = 'pending' | 'approved' | 'hidden' | 'dismissed';

export interface ModerationReport {
  id: string;
  targetId: string;
  targetChannel: CommunityChannel;
  targetTitle: string;
  reason: string;
  reporterId: string;
  reporterName: string;
  status: ModerationReportStatus;
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export type AdminGatewayProfileId = 'openrouter' | 'gemini' | 'custom';

export type AdminDedicatedGatewayPreset = 'openrouter' | 'gemini' | 'opencode' | 'freebuff' | 'custom';

export interface AdminDedicatedGatewayConfig {
  enabled: boolean;
  preset: AdminDedicatedGatewayPreset;
  protocol: AIProtocol;
  baseUrl: string;
  model: string;
  chatModel?: string;
  buildModel?: string;
  maxOutputTokens?: number;
  apiKey?: string;
  hasApiKey?: boolean;
  maskedKey?: string;
  reuseOpenRouterKey?: boolean;
  backupTunnels?: string;
  updatedAt?: string;
}

export interface AdminGatewayProfileConfig {
  protocol: AIProtocol;
  baseUrl: string;
  model: string;
  chatModel?: string;
  buildModel?: string;
  apiKey?: string;
  hasApiKey?: boolean;
  maskedKey?: string;
}

export interface AdminGatewayOverride {
  enabled: boolean;
  activeProfile?: AdminGatewayProfileId;
  protocol: AIProtocol;
  baseUrl: string;
  model: string;
  chatModel?: string;
  buildModel?: string;
  maxOutputTokens?: number;
  apiKey?: string;
  hasCustomApiKey?: boolean;
  maskedKey?: string;
  profiles?: {
    openrouter?: AdminGatewayProfileConfig;
    gemini?: AdminGatewayProfileConfig;
  };
  adminGateway?: AdminDedicatedGatewayConfig;
  systemPromptSuffix?: string;
  standardTurnLimit?: number;
  dailyUserLimit?: number;
  dailyIpLimit?: number;
  guestSandboxEnabled?: boolean;
  strictVaultOnly?: boolean;
  backupTunnels?: string;
  updatedAt: string;
}

export interface AdminUserQuotaRecord {
  subjectId: string;
  subjectType: 'guest' | 'user' | 'admin';
  kind?: 'user' | 'ip' | 'guest';
  username: string;
  email?: string;
  role: 'user' | 'admin';
  used: number;
  limit: number | null;
  dailyUsed?: number;
  dailyLimit?: number | null;
  blocked?: boolean;
  tokensTotal?: number;
  unlimited: boolean;
  updatedAt: string;
}

export interface AdminTelemetrySnapshot {
  totalAiRequests: number;
  successfulAiRequests: number;
  fallbackAiRequests: number;
  quotaBlockedRequests: number;
  activeSessionsCount: number;
  registeredUsersCount: number;
  communityPostsCount: number;
  pendingModerationCount: number;
  uptimeSeconds: number;
  lastRequestAt: string | null;
  gatewayTokens?: AdminTokenTotals;
  estimatedCostUsd?: number;
}

export interface AdminAuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
}

export interface AdminChangelogEntry {
  id: string;
  version: string;
  title: string;
  notes: string;
  publishedAt: string;
  author: string;
}

export interface AdminTokenTotals {
  prompt: number;
  completion: number;
  total: number;
}

export interface AdminKeyPoolKeyStatus {
  id: string;
  mask: string;
  status: 'active' | 'cooldown' | 'exhausted' | 'disabled' | 'error';
  cooldownUntil: string | null;
  requests: number;
  failovers: number;
  lastError: string | null;
  tokens: AdminTokenTotals;
}

export interface AdminSharedAccountQuota {
  dailyLimit: number;
  dailyUsed: number;
  rpmLimit: number;
  rpmUsed: number;
  remaining: number;
  dateKey?: string;
}

export interface AdminKeyPoolStatus {
  provider: string;
  model: string;
  parentAccountLabel: string;
  sharedAccountQuota: AdminSharedAccountQuota;
  keys: AdminKeyPoolKeyStatus[];
  totalTokens: AdminTokenTotals;
}

export interface AdminSecurityEvent {
  id: string;
  timestamp: string;
  type?: string;
  event?: string;
  status: number;
  route?: string;
  path?: string;
  actor?: string;
  ipHash?: string;
  detail: string;
}

export interface AdminKeyPoolTestResult {
  ok: boolean;
  mode: 'pool' | 'key1' | 'key2' | 'failover_sim' | 'gateway';
  target?: 'public' | 'admin';
  keyId: string;
  keyMask: string;
  mask?: string | null;
  attemptedKeys?: string[];
  usedKeyMask?: string | null;
  model: string;
  protocol?: AIProtocol;
  failoverTriggered?: boolean;
  latencyMs: number;
  tokens: AdminTokenTotals;
  replyPreview?: string;
  preview?: string;
  error?: string;
  state?: AdminState;
}

export interface AdminState {
  gateway: AdminGatewayOverride;
  moderationQueue: ModerationReport[];
  usersAndQuotas: AdminUserQuotaRecord[];
  telemetry: AdminTelemetrySnapshot;
  auditLogs: AdminAuditLogEntry[];
  changelog: AdminChangelogEntry[];
  keyPool?: AdminKeyPoolStatus;
  totalTokens?: AdminTokenTotals;
  securityEvents?: AdminSecurityEvent[];
}

export interface BYOKConfig {
  enabled: boolean;
  protocol: AIProtocol;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface SettingsState {
  theme: ThemeMode;
  themePreference?: ThemePreference;
  uiMode?: UiMode;
  ambientVideo?: boolean;
  wallpaperPreset?: WallpaperPreset;
  autoRunChecks?: boolean;
  defaultViewport?: 1440 | 768 | 390;
  themeEffect?: ThemeEffect;
  reducedMotion: boolean;
  compactDensity: boolean;
  defaultExportTarget: 'antigravity' | 'cursor';
  byok: BYOKConfig;
}

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message?: string;
  createdAt: number;
}

export type ProjectSetupTarget = 'antigravity' | 'cursor';

export interface ProjectSetupBundle {
  target: ProjectSetupTarget;
  files: Array<{
    path: string;
    content: string;
  }>;
}

export interface SecretFinding {
  file: string;
  line: number;
  ruleId: string;
  description: string;
  snippetRedacted: string;
}

export interface SecretScanResult {
  clean: boolean;
  findings: SecretFinding[];
  scannedFilesCount: number;
}

export interface PublicAiModelOption {
  id: string;
  label: string;
  tier: 'auto' | 'free' | 'budget' | 'balanced';
}

export interface PublicAiRuntimeInfo {
  activeProfile: AdminGatewayProfileId;
  protocol: AIProtocol;
  defaultModel: string;
  availableModels: PublicAiModelOption[];
  isAdminDedicated?: boolean;
}

export interface VaultSlotBrief {
  slotId: string;
  id: string;
  title: string;
  library: string;
  summary: string;
}

export interface FilePatchOp {
  path: string;
  find: string;
  replace: string;
}

export interface SuggestedVaultItem {
  id: string;
  title: string;
  library: string;
  category?: string;
  reason?: string;
}

export interface WorkspaceAssemblyPlan {
  siteTitle?: string;
  eyebrow?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  primaryCta?: string;
  secondaryCta?: string;
  themeMode?: 'dark' | 'light';
  accentKey?: string;
  vaultSectionTitle?: string;
  vaultSectionLead?: string;
  selectedSlotIds?: string[];
  slotNotes?: Record<string, string>;
  stats?: Array<{ value: string; label: string }>;
  cards?: Array<{ tag: string; title: string; description: string }>;
  timeline?: Array<{ time: string; title: string; detail: string }>;
  flashcards?: Array<{ tag: string; front: string; back: string }>;
  quiz?: Array<{ question: string; options: string[]; correctIndex: number; explanation: string }>;
  registerHeading?: string;
  registerLead?: string;
  registerCta?: string;
  footerNote?: string;
  customCss?: string;
  customJs?: string;
}

export interface AIChatRequest {
  projectId: string;
  prompt: string;
  model?: string;
  agentMode?: string;
  intent?: 'auto' | 'assistant' | 'assemble' | 'patch';
  stream?: boolean;
  systemPrompt?: string;
  temperature?: number;
  files: Array<{ path: string; content: string }>;
  attachedItems?: AttachedContextItem[];
  vaultSlots?: VaultSlotBrief[];
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface AIChatResponse {
  message: string;
  mode?: 'assistant' | 'assemble' | 'patch' | 'files';
  files: Array<{
    path: string;
    content: string;
    summary: string;
  }>;
  assemblyPlan?: WorkspaceAssemblyPlan;
  patches?: FilePatchOp[];
  suggestedResources?: SuggestedVaultItem[];
  checksHint: string[];
  quota: QuotaState;
  fallback: boolean;
  upstreamError?: string;
  modelUsed: string;
  protocolUsed: AIProtocol;
  tokens?: AdminTokenTotals;
  estimatedCostUsd?: number;
}

export interface AIStreamStageEvent {
  stage: 'routing' | 'generating' | 'checking';
  model: string;
  protocol: AIProtocol;
  detail?: string;
}

export interface AIStreamDeltaEvent {
  text: string;
}

export interface AIStreamCallbacks {
  onStage?: (event: AIStreamStageEvent) => void;
  onDelta?: (event: AIStreamDeltaEvent) => void;
  onResult?: (result: AIChatResponse) => void;
  onError?: (error: { message: string; status?: number }) => void;
  signal?: AbortSignal;
}
