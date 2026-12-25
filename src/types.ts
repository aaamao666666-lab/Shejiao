export type AppPage = 'home' | 'discover' | 'travel' | 'cinema' | 'lounge' | 'messages' | 'booking';
export type EntertainmentTab = 'ktv' | 'farm';

export type ShareOrderCategory =
  | 'flight'
  | 'hotel'
  | 'restaurant'
  | 'beauty'
  | 'sight'
  | 'flower'
  | 'gift';
export type ShareOrderMode = 'split' | 'gift' | 'full' | 'share';
export type ShareOrderStatus =
  | 'pending'
  | 'verification_required'
  | 'accepted_split'
  | 'accepted_full'
  | 'confirmed'
  | 'paid';

export interface SharedOrderCardData {
  orderId: string;
  orderNo: string;
  category: ShareOrderCategory;
  mode: ShareOrderMode;
  initiatedBy: 'user' | 'companion';
  status: ShareOrderStatus;
  titleEn: string;
  titleZh: string;
  subtitleEn: string;
  subtitleZh: string;
  city: string;
  dateLabel: string;
  originalPrice: number;
  discountedPrice: number;
  splitBill: boolean;
  perPersonPrice: number;
  provider?: string;
  image?: string;
  note?: string;
  telegramHandle: string;
}

export interface BackendOrderRecord extends SharedOrderCardData {
  profileId: string;
  profileName: string;
  userTelegram?: string;
  userWhatsapp?: string;
  userId?: string;
  source?: 'chat' | 'travel_cart' | 'booking';
  itemCount?: number;
  itemsSummary?: string;
  createdAt: number;
  updatedAt: number;
}

export type VerificationStatus = 'unverified' | 'pending_review' | 'approved' | 'rejected';

export type CustomerQuality = 'high' | 'normal' | 'useless';

export interface AdminUserRecord {
  userId: string;
  name: string;
  verifiedRealName?: string;
  email?: string;
  telegramHandle?: string;
  whatsapp?: string;
  loginProvider?: 'google' | 'telegram' | 'email';
  avatarUrl?: string;
  verificationPhotoUrl?: string;
  verificationStatus?: VerificationStatus;
  verificationNote?: string;
  verificationSubmittedAt?: number;
  verificationReviewedAt?: number;
  telegramMessagedSupport?: boolean;
  telegramSupportMessage?: string;
  telegramVerifiedByAdmin?: boolean;
  telegramSubmittedAt?: number;
  city?: string;
  lang?: string;
  lastIp?: string;
  geoCountry?: string;
  geoCountryCode?: string;
  geoRegion?: string;
  geoCity?: string;
  geoLocation?: string;
  timeZone?: string;
  deviceLabel?: string;
  deviceModel?: string;
  chattedProfiles?: string[];
  lastChatAt?: number;
  isPhotoVerified: boolean;
  isCertifiedMember: boolean;
  messagesSent: number;
  ordersCount: number;
  totalSpent: number;
  pageViews: number;
  lastActiveAt: number;
  createdAt: number;
  isValidUser: boolean;
  customerQuality?: CustomerQuality;
  maxChatCompanions?: number;
  vipUnlimited?: boolean;
  unlockedCompanionIds?: string[];
  isBlocked?: boolean;
  blockedAt?: number;
  blockedReason?: string;
  blockIp?: boolean;
  notes?: string;
}

export interface TelegramSubmissionRecord {
  submissionId: string;
  userId: string;
  telegramHandle: string;
  whatsapp?: string;
  supportMessage: string;
  hasMessagedSupport: boolean;
  canLogin: boolean;
  verifiedByAdmin: boolean;
  targetProfileId?: string;
  targetProfileName?: string;
  source: 'login' | 'application' | 'chat';
  createdAt: number;
  updatedAt: number;
}

export type SupportEntryKey = 'default' | 'chat' | 'travel' | 'verify' | 'matchmaker';

export interface TelegramSupportLinkItem {
  id: string;
  label: string;
  telegramHandle: string;
  note?: string;
  enabled: boolean;
}

export interface SiteSupportConfig {
  telegramHandle: string;
  whatsapp?: string;
  displayName?: string;
  telegramLinks?: TelegramSupportLinkItem[];
  entryHandles?: Partial<Record<SupportEntryKey, string>>;
  updatedAt: number;
}

export interface CompanionDailyStat {
  profileId: string;
  todayChatUsers: number;
  todayOpenedOnlyUsers?: number;
  todayCertifiedUsers: number;
  todayMessages: number;
  totalChatUsers: number;
  totalCertifiedUsers: number;
  totalMessages: number;
  lastActiveAt: number;
}

export interface CompanionChatSession {
  sessionKey: string;
  profileId: string;
  userId: string;
  messages: ChatMessage[];
  userCount: number;
  firstMessageAt: number;
  updatedAt: number;
  lastUserMessageAt?: number;
  userMeta?: ThreadUserMeta;
}

export interface AdminAnalyticsSummary {
  totalUsers: number;
  validUsers: number;
  activeTodayUsers: number;
  todayUniqueVisitors?: number;
  onlineUsers?: number;
  totalPageViews?: number;
  todayPageViews?: number;
  todayNewUsers?: number;
  openedChatUsers?: number;
  todayOpenedChatUsers?: number;
  todayChatUsers?: number;
  todayChatSessions?: number;
  todayCertifiedChatUsers?: number;
  totalChatUsers?: number;
  totalChatSessions?: number;
  totalChatMessages?: number;
  totalUserMessages?: number;
  todayUserMessages?: number;
  todayCertifiedUsers?: number;
  certifiedUsers: number;
  verifiedPhotoUsers: number;
  pendingIdentityReviews?: number;
  blockedUsersCount?: number;
  uselessUsersCount?: number;
  totalPurchases: number;
  totalRevenue: number;
  pendingVerificationOrders: number;
  submittedTelegramsCount?: number;
  verifiedTelegramsCount?: number;
  todayStartMs?: number;
  storageInfo?: {
    persistentVolume: boolean;
    dataDir: string;
  };
  companionStats?: CompanionDailyStat[];
}

export interface VoicePackClip {
  id: string;
  label: string;
  url: string;
  mimeType: string;
  durationSec: number;
  tags?: string[];
  createdAt: number;
}

export interface VoicePackRecord {
  id: string;
  name: string;
  description?: string;
  mode: 'clips' | 'clone_api' | 'gemini';
  geminiVoice?: string;
  voiceStyleZh?: string;
  voiceStyleEn?: string;
  referenceTranscript?: string;
  externalVoiceId?: string;
  clips: VoicePackClip[];
  createdAt: number;
  updatedAt: number;
}

export interface VoiceCloneApiConfig {
  enabled: boolean;
  provider: 'fish_audio' | 'elevenlabs' | 'openai_compat' | 'custom_http';
  apiUrl: string;
  hasApiKey?: boolean;
  model?: string;
}

export interface AutoReplySettings {
  autoReplyEnabled: boolean;
  minDelaySec: number;
  maxDelaySec: number;
  maxRepliesPerMinute: number;
  maxRepliesPerSession: number;
  voiceChatEnabled?: boolean;
  voiceFirstTurn?: number;
  voiceMinPerFive?: number;
  voiceMaxPerFive?: number;
  replyVoiceOnUserVoice?: boolean;
  restModeNote?: string;
  updatedAt: number;
}

export interface CompanionPhotoOverride {
  avatarUrl?: string;
  galleryUrls?: string[];
  telegramHandle?: string;
  whatsapp?: string;
  name?: string;
  firstName?: string;
  age?: number;
  city?: string;
  state?: string;
  job?: string;
  jobZh?: string;
  about?: string;
  aboutZh?: string;
  tags?: string[];
  tagsZh?: string[];
  greeting?: string;
  greetingZh?: string;
  featured?: boolean;
  zodiacKey?: string;
  personalityNote?: string;
  voiceEnabled?: boolean;
  voiceTriggerTurn?: number;
  voiceMode?: 'default' | 'voice_pack' | 'gemini' | 'clone_api';
  voicePackId?: string;
  geminiVoice?: CompanionVoiceName | string;
  voiceStyleZh?: string;
  externalVoiceId?: string;
  updatedAt?: number;
}

export interface CustomCompanionRecord {
  id: string;
  name: string;
  firstName: string;
  age: number;
  city: string;
  state: string;
  coordinates?: string;
  atelierTone?: string;
  img: string;
  featured: boolean;
  job: string;
  jobZh: string;
  tags: string[];
  tagsZh: string[];
  about: string;
  aboutZh: string;
  greeting?: string;
  greetingZh?: string;
  zodiacKey?: string;
  personalityNote?: string;
  voiceEnabled?: boolean;
  voiceTriggerTurn?: number;
  createdAt: number;
  updatedAt: number;
}

export interface VisitorGeoSnapshot {
  geoCountry?: string;
  geoCountryCode?: string;
  geoRegion?: string;
  geoCity?: string;
  geoLocation?: string;
  timeZone?: string;
}

export type CompanionVoiceName =
  | 'Sulafat'
  | 'Aoede'
  | 'Vindemiatrix'
  | 'Despina'
  | 'Leda'
  | 'Kore'
  | 'Zephyr'
  | 'Autonoe'
  | 'Callirrhoe'
  | 'Erinome'
  | 'Gacrux'
  | 'Laomedeia'
  | 'Achernar';

export type CompanionOverridesMap = Record<string, CompanionPhotoOverride>;

export interface VoiceMessageData {
  durationSec: number;
  audioUrl?: string;
  waveform: number[];
  transcript?: string;
  mood?: string;
  mouthCue?: string;
}

export interface ActivityInviteData {
  kind: 'ktv' | 'cinema' | 'share';
  titleZh: string;
  titleEn: string;
  subtitleZh: string;
  subtitleEn: string;
  shareUrl?: string;
}

export interface CompanionContactCardData {
  kind: 'companion_direct' | 'support_apply';
  profileId: string;
  profileName: string;
  telegramHandle?: string;
  whatsapp?: string;
  supportTelegram?: string;
  supportWhatsapp?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'bot' | 'system';
  text: string;
  ts: number;
  orderShare?: SharedOrderCardData;
  voice?: VoiceMessageData;
  activityInvite?: ActivityInviteData;
  contactCard?: CompanionContactCardData;
}

export interface ThreadUserMeta {
  userId?: string;
  name?: string;
  telegramHandle?: string;
  whatsapp?: string;
  avatarUrl?: string;
  verificationPhotoUrl?: string;
  lastIp?: string;
  geoCountry?: string;
  geoLocation?: string;
  deviceLabel?: string;
  deviceModel?: string;
  isPhotoVerified?: boolean;
  isCertifiedMember?: boolean;
  verificationStatus?: VerificationStatus;
}

export interface ChatThread {
  messages: ChatMessage[];
  userCount: number;
  updatedAt: number;
  userMeta?: ThreadUserMeta;
}

export interface CartOrderItem {
  id: string;
  category: 'flight' | 'hotel' | 'restaurant' | 'sight' | 'gift' | 'outfit';
  titleEn: string;
  titleZh: string;
  originalPrice: number;
  discountedPrice: number;
  qty: number;
}

export interface SavedOrder {
  orderNo: string;
  city: string;
  meetingTime: string;
  method: string;
  amount: string;
  originalAmount?: string;
  discountLabel?: string;
  companionId?: string;
  companionName?: string;
  billMode?: 'split' | 'full';
  items?: CartOrderItem[];
  telegramHandle?: string;
  userTelegram?: string;
}
