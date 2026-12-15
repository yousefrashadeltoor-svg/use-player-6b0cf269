import type { Track } from "./types";

export interface PlayerApi {
  current: Track;
  duration: number;
  eq: number[];
  loading: boolean;
  next: () => void;
  prev: () => void;
  playing: boolean;
  repeat: "off" | "all" | "one";
  seek: (t: number) => void;
  seekBy: (d: number) => void;
  setCover: (id: string, file: File) => Promise<void>;
  shuffle: boolean;
  time: number;
  toggle: () => void;
  toggleLike: (id: string) => void;
  toggleRepeat: (mode?: "one" | "all") => void;
  toggleShuffle: () => void;
  updateTrack: (id: string, patch: Partial<Track>) => void;
}
