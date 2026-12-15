export type MediaCategory = "audio" | "video" | "image" | "document" | "other";
export type StorageMode = "vault" | "opfs" | "local-handle" | "stream";
export type RepeatMode = "off" | "all" | "one" | "ab";
export type SleepTimerMode = "none" | "duration" | "end_of_track";
export type VideoAspect = "fit" | "fill" | "stretch" | "16:9" | "4:3" | "21:9";
export type AppLanguage = "ar" | "en";

export type AppTab =
  | "home"
  | "player"
  | "songs"
  | "artists"
  | "albums"
  | "playlists"
  | "folders"
  | "videos"
  | "images"
  | "documents"
  | "favorites"
  | "equalizer"
  | "ai"
  | "storage"
  | "trash";

export interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
  description: string;
  color: string;
  icon: string;
  categoryHint: string;
  isSystem: boolean;
  isPinned: boolean;
  sourceType: string;
  localDirName: string | null;
  sortOrder: number;
  fileCount: number;
  previewImages: string[];
  createdAt: string;
  updatedAt: string;
}

export interface MediaFileItem {
  id: string;
  title: string;
  originalName: string;
  mimeType: string;
  extension: string;
  category: MediaCategory;
  sizeBytes: number;
  storageMode: StorageMode;
  vaultFileName: string | null;
  opfsPath: string | null;
  localRelativePath: string | null;
  streamUrl: string | null;
  linkedDirId: string | null;
  coverUrl: string | null;
  subtitleUrl: string | null;
  durationSec: number;
  width: number | null;
  height: number | null;
  artist: string;
  album: string;
  albumArtist: string;
  genre: string;
  year: number | null;
  trackNumber: number | null;
  bitrate: number | null;
  sampleRate: number | null;
  lyrics: string;
  tags: string[];
  exif: Record<string, unknown>;
  dominantColor: string;
  isFavorite: boolean;
  isTrashed: boolean;
  trashedAt: string | null;
  playCount: number;
  lastPlayedAt: string | null;
  lastPositionSec: number;
  folderId: string | null;
  checksum: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlaylistItemRecord {
  id: string;
  name: string;
  description: string;
  coverUrl: string | null;
  isSmart: boolean;
  smartRule: string | null;
  sortOrder: number;
  itemIds: string[];
  itemCount: number;
  previewImages: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BookmarkRecord {
  id: string;
  mediaFileId: string;
  label: string;
  timestampSec: number;
  endTimestampSec: number | null;
  pageNumber: number | null;
  note: string;
  createdAt: string;
}

export interface LinkedDirectoryRecord {
  id: string;
  name: string;
  folderId: string | null;
  permissionMode: string;
  fileCount: number;
  lastScannedAt: string;
  autoSync: boolean;
  createdAt: string;
}

export interface FloatingWindowState {
  id: string;
  type: "mini-video" | "equalizer" | "ai-chat" | "lyrics" | "queue";
  title: string;
  minimized: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PlaybackStateRecord {
  activeMediaId: string | null;
  activeVideoId: string | null;
  activeDocId: string | null;
  queueIds: string[];
  currentPositionSec: number;
  isPlaying: boolean;
  volume: number;
  isMuted: boolean;
  volumeBoost: number;
  playbackRate: number;
  repeatMode: RepeatMode;
  abStartSec: number | null;
  abEndSec: number | null;
  shuffle: boolean;
  sleepTimerEndsAt: number | null;
  sleepTimerMode: SleepTimerMode;
  sleepTimerDurationMin: number;
  crossfadeSec: number;
  eqEnabled: boolean;
  eqPreset: string;
  eqBands: number[];
  bassBoost: number;
  trebleBoost: number;
  reverbLevel: number;
  virtualizer: number;
  balance: number;
  edgeLighting: boolean;
  brightness: number;
  videoAspect: VideoAspect;
  videoRotation: number;
  videoMirror: boolean;
  subtitleSize: number;
  subtitleOffset: number;
  activeTab: AppTab;
  openWindows: FloatingWindowState[];
  playerBgUrl: string;
  polarBgUrl: string;
  userName: string;
  language: AppLanguage;
  gesturesEnabled: boolean;
  updatedAt: string;
}

export interface AiClientAction {
  type:
    | "PLAY_FILE"
    | "OPEN_FILE"
    | "PLAY_QUEUE"
    | "PAUSE"
    | "RESUME"
    | "NEXT"
    | "PREV"
    | "SEEK_DELTA"
    | "SEEK_TO"
    | "SET_VOLUME"
    | "VOLUME_DELTA"
    | "TOGGLE_MUTE"
    | "SET_VOLUME_BOOST"
    | "SET_SPEED"
    | "SET_REPEAT"
    | "TOGGLE_SHUFFLE"
    | "SET_SLEEP_TIMER"
    | "CANCEL_SLEEP_TIMER"
    | "SET_EQ_PRESET"
    | "SET_BASS"
    | "SET_REVERB"
    | "SET_BRIGHTNESS"
    | "SET_ASPECT"
    | "ROTATE_VIDEO"
    | "TOGGLE_PIP"
    | "TOGGLE_EDGE_LIGHTING"
    | "NAVIGATE_TAB"
    | "REFRESH_LIBRARY"
    | "OPEN_IMPORT"
    | "OPEN_FOLDER_PICKER"
    | "SWITCH_LANGUAGE"
    | "CLEAR_CHAT"
    | "SET_SEARCH";
  payload?: Record<string, unknown>;
}

export interface AiMessageRecord {
  id: string;
  role: "user" | "assistant";
  content: string;
  intent: string | null;
  confidence: number | null;
  matchedPattern: string | null;
  typoCorrected: string | null;
  latencyMs: number | null;
  actions: AiClientAction[];
  createdAt: string;
  cards?: AiCard[];
  choices?: AiChoiceSet;
  suggestions?: string[];
  steps?: Array<{ label: string; status: "run" | "ok" | "warn" | "fail" }>;
  undo?: { label: string; token: string } | null;
  diagnosticCode?: string | null;
}

export interface AiCard {
  id: string;
  title: string;
  subtitle?: string;
  coverUrl?: string | null;
  category?: string;
  duration?: number;
  folder?: string;
  badge?: string;
}

export interface AiChoiceSet {
  prompt: string;
  options: Array<{ id: string; card: AiCard }>;
}

export interface AiCorpusStats {
  version: string;
  sizeBytes: number;
  sizeMB: number;
  totalCommands: number;
  totalIntents: number;
  loaded: boolean;
  loadTimeMs: number;
}
