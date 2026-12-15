import {
  pgTable,
  text,
  integer,
  bigint,
  real,
  boolean,
  timestamp,
  index,
} from "drizzle-orm/pg-core";

export const folders = pgTable(
  "folders",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    parentId: text("parent_id"),
    description: text("description").default(""),
    color: text("color").default("#38bdf8"),
    icon: text("icon").default("folder"),
    categoryHint: text("category_hint").default("all"), // all | audio | video | image | document
    isSystem: boolean("is_system").notNull().default(false),
    isPinned: boolean("is_pinned").notNull().default(false),
    sourceType: text("source_type").notNull().default("vault"), // vault | opfs | local-handle
    localDirName: text("local_dir_name"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("folders_parent_idx").on(table.parentId)]
);

export const mediaFiles = pgTable(
  "media_files",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    originalName: text("original_name").notNull(),
    mimeType: text("mime_type").notNull().default("application/octet-stream"),
    extension: text("extension").notNull().default(""),
    category: text("category").notNull().default("other"), // audio | video | image | document | other
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull().default(0),
    storageMode: text("storage_mode").notNull().default("vault"), // vault | opfs | local-handle | stream
    vaultFileName: text("vault_file_name"),
    opfsPath: text("opfs_path"),
    localRelativePath: text("local_relative_path"),
    streamUrl: text("stream_url"),
    linkedDirId: text("linked_dir_id"),
    coverUrl: text("cover_url"),
    subtitleUrl: text("subtitle_url"),
    durationSec: real("duration_sec").notNull().default(0),
    width: integer("width"),
    height: integer("height"),
    artist: text("artist").default(""),
    album: text("album").default(""),
    albumArtist: text("album_artist").default(""),
    genre: text("genre").default(""),
    year: integer("year"),
    trackNumber: integer("track_number"),
    bitrate: integer("bitrate"),
    sampleRate: integer("sample_rate"),
    lyrics: text("lyrics").default(""),
    tagsJson: text("tags_json").notNull().default("[]"),
    exifJson: text("exif_json").notNull().default("{}"),
    dominantColor: text("dominant_color").default("#38bdf8"),
    isFavorite: boolean("is_favorite").notNull().default(false),
    isTrashed: boolean("is_trashed").notNull().default(false),
    trashedAt: timestamp("trashed_at", { withTimezone: true }),
    playCount: integer("play_count").notNull().default(0),
    lastPlayedAt: timestamp("last_played_at", { withTimezone: true }),
    lastPositionSec: real("last_position_sec").notNull().default(0),
    folderId: text("folder_id").references(() => folders.id, { onDelete: "set null" }),
    checksum: text("checksum"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("media_category_idx").on(table.category),
    index("media_folder_idx").on(table.folderId),
    index("media_artist_idx").on(table.artist),
    index("media_album_idx").on(table.album),
    index("media_trashed_idx").on(table.isTrashed),
    index("media_checksum_idx").on(table.checksum),
  ]
);

export const playlists = pgTable("playlists", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").default(""),
  coverUrl: text("cover_url"),
  isSmart: boolean("is_smart").notNull().default(false),
  smartRule: text("smart_rule"), // favorites | most_played | recent_added | recent_played | no_cover | long_media
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const playlistItems = pgTable(
  "playlist_items",
  {
    id: text("id").primaryKey(),
    playlistId: text("playlist_id")
      .notNull()
      .references(() => playlists.id, { onDelete: "cascade" }),
    mediaFileId: text("media_file_id")
      .notNull()
      .references(() => mediaFiles.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("playlist_items_playlist_idx").on(table.playlistId)]
);

export const bookmarks = pgTable(
  "bookmarks",
  {
    id: text("id").primaryKey(),
    mediaFileId: text("media_file_id")
      .notNull()
      .references(() => mediaFiles.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    timestampSec: real("timestamp_sec").default(0),
    endTimestampSec: real("end_timestamp_sec"),
    pageNumber: integer("page_number"),
    note: text("note").default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("bookmarks_media_idx").on(table.mediaFileId)]
);

export const playbackState = pgTable("playback_state", {
  id: text("id").primaryKey().default("default"),
  activeMediaId: text("active_media_id"),
  activeVideoId: text("active_video_id"),
  activeDocId: text("active_doc_id"),
  queueIdsJson: text("queue_ids_json").notNull().default("[]"),
  currentPositionSec: real("current_position_sec").notNull().default(0),
  isPlaying: boolean("is_playing").notNull().default(false),
  volume: real("volume").notNull().default(0.85),
  isMuted: boolean("is_muted").notNull().default(false),
  volumeBoost: integer("volume_boost").notNull().default(100), // 100% - 200%
  playbackRate: real("playback_rate").notNull().default(1.0),
  repeatMode: text("repeat_mode").notNull().default("off"), // off | all | one | ab
  abStartSec: real("ab_start_sec"),
  abEndSec: real("ab_end_sec"),
  shuffle: boolean("shuffle").notNull().default(false),
  sleepTimerEndsAt: bigint("sleep_timer_ends_at", { mode: "number" }),
  sleepTimerMode: text("sleep_timer_mode").notNull().default("none"), // none | duration | end_of_track
  sleepTimerDurationMin: integer("sleep_timer_duration_min").default(0),
  crossfadeSec: integer("crossfade_sec").notNull().default(0),
  eqEnabled: boolean("eq_enabled").notNull().default(true),
  eqPreset: text("eq_preset").notNull().default("normal"),
  eqBandsJson: text("eq_bands_json").notNull().default("[0,0,0,0,0,0,0,0,0,0]"),
  bassBoost: integer("bass_boost").notNull().default(0), // 0 - 100
  trebleBoost: integer("treble_boost").notNull().default(0), // 0 - 100
  reverbLevel: integer("reverb_level").notNull().default(0), // 0 - 100
  virtualizer: integer("virtualizer").notNull().default(0), // 0 - 100
  balance: real("balance").notNull().default(0), // -1 to 1
  edgeLighting: boolean("edge_lighting").notNull().default(true),
  brightness: integer("brightness").notNull().default(100), // 20 - 180
  videoAspect: text("video_aspect").notNull().default("fit"), // fit | fill | stretch | 16:9 | 4:3 | 21:9
  videoRotation: integer("video_rotation").notNull().default(0), // 0 | 90 | 180 | 270
  videoMirror: boolean("video_mirror").notNull().default(false),
  subtitleSize: integer("subtitle_size").notNull().default(18),
  subtitleOffset: real("subtitle_offset").notNull().default(0),
  activeTab: text("active_tab").notNull().default("home"),
  openWindowsJson: text("open_windows_json").notNull().default("[]"),
  playerBgUrl: text("player_bg_url").notNull().default("/images/player-bg.jpg"),
  polarBgUrl: text("polar_bg_url").notNull().default("/images/polar-bg.png"),
  userName: text("user_name").notNull().default("يوسف"),
  language: text("language").notNull().default("ar"), // ar | en
  gesturesEnabled: boolean("gestures_enabled").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const playbackHistory = pgTable(
  "playback_history",
  {
    id: text("id").primaryKey(),
    mediaFileId: text("media_file_id")
      .notNull()
      .references(() => mediaFiles.id, { onDelete: "cascade" }),
    playedAt: timestamp("played_at", { withTimezone: true }).notNull().defaultNow(),
    listenedSec: real("listened_sec").notNull().default(0),
    completed: boolean("completed").notNull().default(false),
  },
  (table) => [index("history_played_at_idx").on(table.playedAt)]
);

export const aiMessages = pgTable("ai_messages", {
  id: text("id").primaryKey(),
  role: text("role").notNull(), // user | assistant
  content: text("content").notNull(),
  intent: text("intent"),
  confidence: real("confidence"),
  matchedPattern: text("matched_pattern"),
  typoCorrected: text("typo_corrected"),
  latencyMs: real("latency_ms"),
  actionsJson: text("actions_json").notNull().default("[]"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const linkedDirectories = pgTable("linked_directories", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  folderId: text("folder_id").references(() => folders.id, { onDelete: "set null" }),
  permissionMode: text("permission_mode").notNull().default("readwrite"), // read | readwrite
  fileCount: integer("file_count").notNull().default(0),
  lastScannedAt: timestamp("last_scanned_at", { withTimezone: true }).notNull().defaultNow(),
  autoSync: boolean("auto_sync").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
