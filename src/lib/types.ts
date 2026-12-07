export type MaterialCategory =
  | 'nut_body'
  | 'fruit_body'
  | 'yarn_hair'
  | 'fabric_outfit'
  | 'marine_charm'
  | 'hardware_charm'
  | 'dried_botanical';

export type ImageModelTier = 'fast' | 'hd';
export type ProviderMode = 'mock' | 'cloud';

export interface SessionInfo {
  sessionId: string;
  isDemo: boolean;
  expiresAt: string;
}

export interface PersonaPublic {
  id: string;
  name: string;
  mbti: string;
  mbtiGroup?: 'NF' | 'NT' | 'SJ' | 'SP' | string;
  cognitiveAxis?: string;
  tagline: string;
  materialHint: string;
  speechStyle?: string;
  visualTrait?: string;
  recommendedMaterials?: string[];
  openingLine: string;
  imageUrl?: string;
  featured?: boolean;
}

export type MaterialSize =
  | { kind: 'length' | 'width' | 'height' | 'diameter'; cm: number }
  | { kind: 'rectangle'; lengthCm: number; widthCm: number };

export interface MaterialAmount {
  quantity: number;
  unit: string;
  action: 'pick' | 'cut';
  part?: string;
  size?: MaterialSize;
}

export interface AccessoryOption {
  id: string;
  label: string;
  category?: MaterialCategory;
  categoryLabel?: string;
  material: string;
  visualHint?: string;
  referenceImageUrl?: string;
  inStock?: boolean;
  amounts?: MaterialAmount[];
}

export interface MaterialRecord {
  id: string;
  label: string;
  category: MaterialCategory;
  material: string;
  visualHint: string;
  referenceImageUrl?: string;
  amounts?: MaterialAmount[];
  inStock: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface MbtiQuizAnswers {
  energy?: 'E' | 'I';
  perception?: 'S' | 'N';
  judgment?: 'T' | 'F';
  lifestyle?: 'J' | 'P';
}

export interface MbtiRecommendation {
  primaryMbti: string;
  primaryPersonaId: string;
  alternateMbtis: string[];
  keywords: string[];
  reason: string;
  suggestedMaterialIds: string[];
  materialPlan?: AccessoryOption[];
  photoStyle?: string;
  photoFabricId?: string;
  photoFabricVariant?: string;
  photoAccentIds?: string[];
  photoFaceId?: string;
  dollDesign?: string;
  source: 'cloud_vision' | 'quiz_rule';
}

export interface WorkshopChatTurn {
  user: string;
  reply: string;
}

export interface WorkshopChatInput {
  personaId: string;
  mode: 'draft' | 'trial';
  materialIds?: string[];
  history: WorkshopChatTurn[];
  text: string;
}

export type MbtiAxis = 'EI' | 'SN' | 'TF' | 'JP';
export type MbtiScenarioChoice = 'a' | 'lean-a' | 'both' | 'lean-b' | 'b';

export interface MbtiScenarioQuestion {
  id: string;
  prompt: string;
  a: string;
  b: string;
}

export interface MbtiScenarioAnswer {
  questionId: string;
  choice: MbtiScenarioChoice;
}

export interface MbtiGuideReport {
  primaryPersonaId?: string;
  axes: Array<{ axis: MbtiAxis; score: number; balanced: boolean }>;
  candidates: Array<{ personaId: string; mbti: string; name: string; suggestedMaterialIds: string[] }>;
}

export type MbtiGuideTurnResponse = { answered: number; total: number; baseTotal: number } & (
  | { status: 'questioning'; nextQuestion: MbtiScenarioQuestion }
  | { status: 'completed'; report: MbtiGuideReport }
);

export interface FallbackTemplate {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  recommendedMbti: string[];
}

export type NfcWriteScope = 'production' | 'test' | 'unavailable';

export interface DollSummary {
  id: string;
  kind: 'demo' | 'personal';
  name: string;
  avatarUrl: string;
  cardId: string | null;
  cardVersionId: string | null;
  dollUrl: string;
  nfcUrl?: string;
  nfcAlias?: string | null;
  nfcWriteScope?: NfcWriteScope;
  createdAt: string;
  persona: PersonaPublic;
}

export interface DollDetail extends DollSummary {
  qrData: string;
  qrSvg: string;
  isOwner: boolean;
  cardUrl: string | null;
}

export interface CompanionContinuation {
  memoryId: string;
  text: string;
}

export interface DollCompanionship {
  totalDays: number;
  visitedToday: boolean;
  continuation?: CompanionContinuation;
}

export interface ChatMessage {
  id: string;
  clientMessageId: string;
  replyAttempt: number;
  role: 'user' | 'assistant';
  content: string;
  status: 'pending' | 'streaming' | 'completed' | 'failed' | 'incomplete';
  provider: string | null;
  firstTokenMs: number | null;
  totalMs: number | null;
  errorCode: string | null;
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  type: 'user_nickname' | 'doll_name' | 'persona' | 'accessories' | 'fact' | string;
  value: string;
  source: string;
  createdAt: string;
  updatedAt?: string;
  status?: 'history';
  dueOn?: string;
  evidence?: { messageId: string; excerpt: string };
}

export interface CardVersion {
  id: string;
  cardId: string;
  versionNumber: number;
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
  provider: string;
  providerRequestId: string | null;
  resultKind: 'generated' | 'template' | 'mock';
  resultUrl: string | null;
  suggestedName: string | null;
  keywords: string[];
  errorCode: string | null;
  errorMessage: string | null;
  latencyMs: number | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

export interface CardSummary {
  id: string;
  userNickname: string;
  personaId: string;
  personaName: string;
  personaMbti: string;
  accessoryIds: string[];
  activeVersionId: string | null;
  boundDollId: string | null;
  generationAttempts: number;
  maxAttempts: number;
  remainingAttempts: number;
  cardUrl: string;
  dollUrl: string | null;
  createdAt: string;
  versions: CardVersion[];
}

export interface CardDetail {
  id: string;
  userNickname: string;
  personaId: string;
  persona: PersonaPublic;
  accessoryIds: string[];
  accessoryLabels: string[];
  materialPlan?: AccessoryOption[];
  fabricChoice?: { id: string; variant: string } | null;
  activeVersionId: string | null;
  boundDollId: string | null;
  boundDoll: {
    id: string;
    name: string;
    avatarUrl: string;
    cardVersionId: string;
    dollUrl: string;
    nfcAlias?: string | null;
    nfcUrl?: string | null;
    qrSvg: string | null;
    createdAt: string;
  } | null;
  generationAttempts: number;
  maxAttempts: number;
  remainingAttempts: number;
  photoAvailable: boolean;
  photoUrl: string | null;
  photoExpiresAt: string;
  cardUrl: string;
  dollUrl: string | null;
  createdAt: string;
  versions: CardVersion[];
}

export interface OutputJob {
  jobId: string;
  cardId: string;
  cardVersionId: string;
  paperSize: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed';
  mode: string;
  physicalExecuted: boolean;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export type PickupOrderStatus = 'pending' | 'accepted' | 'manual_fallback' | 'ready' | 'picked_up';

export interface PickupManualItem {
  id: string;
  label: string;
  part: string;
  amountText: string;
  badge?: string;
}

export interface PickupOrder {
  id: string;
  ticketSeq: number;
  ticketCode: string;
  cardId: string | null;
  customerName: string;
  personaId: string;
  personaMbti: string;
  personaName: string;
  hairColorLabel: string;
  fabricChoiceLabel: string;
  robotShellId: string;
  robotShellLabel: string;
  robotShellQty: string;
  manualItems: PickupManualItem[];
  status: PickupOrderStatus;
  fallbackReason: string | null;
  createdAt: string;
  acceptedAt: string | null;
  fallbackAt: string | null;
  readyAt: string | null;
  pickedUpAt: string | null;
  updatedAt: string;
}

export interface PickupOrderCounts {
  pending: number;
  inProgress: number;
  ready: number;
  pickedUp: number;
  total: number;
}

export interface RuntimeSettings {
  nfcPublicBaseUrl: string;
  nfcWriteScope: NfcWriteScope;
  nfcBaseUrlEditable: boolean;
  imageGenerationEnabled: boolean;
  imageVendor: 'openai';
  effectiveBaseUrl: string;
  imageModelTier: ImageModelTier;
  imageModelTierLabel: string;
  imageModel: string;
  chatProviderMode: ProviderMode;
  imageProviderMode: ProviderMode;
  strictMaterialConstraint: boolean;
  availableImageModels?: Record<ImageModelTier, string>;
}

export interface NfcTagItem {
  alias: string;
  dollId: string;
  label: string;
  dollName: string;
  dollKind: string;
  personaMbti: string;
  personaName: string;
  nfcUrl: string;
  directUrl: string;
  lastWrittenAt: string | null;
  createdAt: string;
}

export interface DemoStatusPayload {
  settings: RuntimeSettings;
  providers: {
    chat: {
      mode: ProviderMode;
      model: string;
      configured: boolean;
      cloudKeyAvailable?: boolean;
      viaOpenAICompatible: boolean;
      firstTokenTimeoutMs: number;
      firstTokenTargetMs: number;
      contextMaxMessages: number;
    };
    image: {
      mode: ProviderMode;
      model: string;
      tier?: ImageModelTier;
      tierLabel?: string;
      configured: boolean;
      cloudKeyAvailable?: boolean;
      viaOpenAICompatible: boolean;
      timeoutMs: number;
      performanceTargetMs: number;
      maxRegenerations: number;
      strictMaterialConstraint?: boolean;
    };
    output: {
      mode: string;
      physicalExecutedSupported: boolean;
    };
  };
  counts: {
    demoDolls: number;
    personalDolls: number;
    cards: number;
    personas: number;
    materialsTotal?: number;
    materialsInStock?: number;
  };
  nfcTags: NfcTagItem[];
  dollsForNfc: Array<{
    id: string;
    name: string;
    kind: string;
    personaMbti: string;
    personaName: string;
    directUrl: string;
  }>;
  metrics: {
    chat: Array<{
      provider: string;
      status: string;
      cnt: number;
      avg_ttft_ms: number | null;
      avg_total_ms: number | null;
    }>;
    image: Array<{
      provider: string;
      result_kind: string;
      status: string;
      cnt: number;
      avg_ms: number | null;
    }>;
    output: Array<{
      mode: string;
      status: string;
      cnt: number;
      physical_count: number | null;
    }>;
  };
  activeSessions: Array<{
    id: string;
    is_demo: number;
    created_at: string;
    expires_at: string;
    card_count: number;
    personal_doll_count: number;
    message_count: number;
    running_versions: number;
    running_jobs: number;
  }>;
  recentErrors: Array<{
    id: string;
    kind: string;
    provider: string;
    result_kind: string | null;
    error_code: string | null;
    detail: string | null;
    request_id: string | null;
    created_at: string;
  }>;
  recentRuns: Array<{
    id: string;
    kind: string;
    provider: string;
    result_kind: string | null;
    status: string;
    first_token_ms: number | null;
    total_ms: number | null;
    error_code: string | null;
    detail: string | null;
    created_at: string;
  }>;
}
