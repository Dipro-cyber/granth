export type LanguageCode =
  | 'en-IN'
  | 'hinglish'
  | 'hi-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'kn-IN'
  | 'bn-IN'
  | 'mr-IN'
  | 'gu-IN'
  | 'ml-IN'
  | 'pa-IN'
  | 'or-IN';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  speechLang: string;
  sarvamTarget: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en-IN', label: 'English', nativeLabel: 'English', speechLang: 'en-IN', sarvamTarget: 'en-IN' },
  { code: 'hinglish', label: 'Hinglish', nativeLabel: 'Hinglish', speechLang: 'en-IN', sarvamTarget: 'hi-IN' },
  { code: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी', speechLang: 'hi-IN', sarvamTarget: 'hi-IN' },
  { code: 'ta-IN', label: 'Tamil', nativeLabel: 'தமிழ்', speechLang: 'ta-IN', sarvamTarget: 'ta-IN' },
  { code: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు', speechLang: 'te-IN', sarvamTarget: 'te-IN' },
  { code: 'kn-IN', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', speechLang: 'kn-IN', sarvamTarget: 'kn-IN' },
  { code: 'bn-IN', label: 'Bengali', nativeLabel: 'বাংলা', speechLang: 'bn-IN', sarvamTarget: 'bn-IN' },
  { code: 'mr-IN', label: 'Marathi', nativeLabel: 'मराठी', speechLang: 'mr-IN', sarvamTarget: 'mr-IN' },
  { code: 'gu-IN', label: 'Gujarati', nativeLabel: 'ગુજરાતી', speechLang: 'gu-IN', sarvamTarget: 'gu-IN' },
  { code: 'ml-IN', label: 'Malayalam', nativeLabel: 'മലയാളം', speechLang: 'ml-IN', sarvamTarget: 'ml-IN' },
  { code: 'pa-IN', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', speechLang: 'pa-IN', sarvamTarget: 'pa-IN' },
  { code: 'or-IN', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ', speechLang: 'or-IN', sarvamTarget: 'or-IN' },
];

export type ReviewRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export interface TranslatedConcept {
  id: string;
  term: string;
  explanation: string;
}

export interface ChapterTranslation {
  summary: string;
  audioScript: string;
  takeaways: string[];
  feynmanPrompt: string;
  concepts?: TranslatedConcept[];
  engine: 'seed' | 'sarvam-105b' | 'mayura-translate' | 'offline-local';
  updatedAt: number;
}

export interface KeyConcept {
  id: string;
  term: string;
  explanation: string;
  keywords: string[];
}

export interface Chapter {
  id: string;
  bookTitle: string;
  author: string;
  chapterTitle: string;
  chapterNumber: number;
  accentHex: string;
  coverImage?: string;
  sourceText: string;
  sourceKind: 'seed' | 'paste' | 'document-ai' | 'file';
  readingMinutes: number;
  keyConcepts: KeyConcept[];
  translations: Partial<Record<LanguageCode, ChapterTranslation>>;
  bestMastery: number;
  lastPracticedAt?: number;
  createdAt: number;
  offlineCachedAudioLangs: LanguageCode[];
}

export interface Flashcard {
  id: string;
  chapterId: string;
  front: string;
  back: string;
  conceptTerm: string;
  language: LanguageCode;
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  lapses: number;
  dueAt: number;
  lastReviewedAt?: number;
}

export interface PrismVerdictProbability {
  label: 'Ready to teach' | 'Partial recall' | 'Needs review';
  probability: number;
}

export interface PrismDimensionScore {
  dimension: 'Concept Accuracy' | 'Completeness' | 'Feynman Clarity' | 'Retention Readiness';
  score: number; // 0 to 100
  confidence: number; // 0 to 1 probability
  rationale: string;
}

export interface DojoScoreResult {
  overallScore: number; // 0 to 100
  verdict: 'Ready to teach' | 'Partial recall' | 'Needs review';
  probabilities: PrismVerdictProbability[];
  dimensions: PrismDimensionScore[];
  coveredConcepts: string[];
  missedConcepts: string[];
  coachingNote: string;
  scoringEngine: 'sarvam-prism' | 'offline-rubric';
}

export interface DojoAttempt {
  id: string;
  chapterId: string;
  language: LanguageCode;
  transcript: string;
  inputMode: 'voice' | 'text';
  transcriptEngine: 'saaras' | 'dictate' | 'browser-stt' | 'typed';
  durationSeconds: number;
  result: DojoScoreResult;
  needsPrismSync: boolean;
  createdAt: number;
}

export interface SyncQueueItem {
  id: string;
  kind: 'rescore-dojo' | 'summarize-chapter';
  payloadId: string;
  createdAt: number;
}

export interface SarvamCapabilities {
  configured: boolean;
  products: {
    documentAi: boolean;
    sarvam105b: boolean;
    mayuraTranslate: boolean;
    bulbulTts: boolean;
    saarasStt: boolean;
    sarvamPrism: boolean;
    tokenFactory: boolean;
    dictate: boolean;
    voiceAgents: boolean;
    contentStudio: boolean;
    cowork: boolean;
  };
}

export type ActiveView = 'library' | 'ingest' | 'reader' | 'flashcards';
