export type AppPage = 'home' | 'discover' | 'travel' | 'cinema' | 'lounge' | 'messages' | 'booking';
export type EntertainmentTab = 'ktv' | 'farm';

export type ShareOrderCategory = 'flight' | 'hotel' | 'restaurant' | 'flower' | 'gift';
export type ShareOrderMode = 'split' | 'gift' | 'full';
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
  userId?: string;
  source?: 'chat' | 'travel_cart' | 'booking';
  itemCount?: number;
  itemsSummary?: string;
  createdAt: number;
  updatedAt: number;
}

export type VerificationStatus = 'unverified' | 'pending_review' | 'approved' | 'rejected';

export interface AdminUserRecord {
  userId: string;
  name: string;
  verifiedRealName?: string;
  email?: string;
  telegramHandle?: string;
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
  isPhotoVerified: boolean;
  isCertifiedMember: boolean;
  messagesSent: number;
  ordersCount: number;
  totalSpent: number;
  pageViews: number;
  lastActiveAt: number;
  createdAt: number;
  isValidUser: boolean;
  notes?: string;
}

export interface TelegramSubmissionRecord {
  submissionId: string;
  userId: string;
  telegramHandle: string;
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

export interface AdminAnalyticsSummary {
  totalUsers: number;
  validUsers: number;
  activeTodayUsers: number;
  certifiedUsers: number;
  verifiedPhotoUsers: number;
  pendingIdentityReviews?: number;
  totalPurchases: number;
  totalRevenue: number;
  pendingVerificationOrders: number;
  submittedTelegramsCount?: number;
  verifiedTelegramsCount?: number;
}

export interface CompanionPhotoOverride {
  avatarUrl?: string;
  galleryUrls?: string[];
  updatedAt?: number;
}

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

export interface ChatMessage {
  id: string;
  sender: 'user' | 'bot' | 'system';
  text: string;
  ts: number;
  orderShare?: SharedOrderCardData;
  voice?: VoiceMessageData;
  activityInvite?: ActivityInviteData;
}

export interface ThreadUserMeta {
  userId?: string;
  name?: string;
  telegramHandle?: string;
  avatarUrl?: string;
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
