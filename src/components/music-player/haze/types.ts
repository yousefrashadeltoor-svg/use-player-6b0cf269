export type RepeatMode = 'off' | 'all' | 'one';
export type Skin = 'soft-light' | 'soft-dark' | 'glass-light' | 'glass-dark';
export type Layout = 'stacked' | 'wide';
/** The layout that is actually rendered (compact is the phone reflow). */
export type RenderLayout = Layout | 'compact';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  cover: string;
  /** seconds – best known value, refined once the audio is loaded */
  duration: number;
  liked: boolean;
  /** key of a built-in synthesised demo */
  demo?: string;
  /** object URL of a user supplied audio file */
  src?: string;
}

export const EQ_BANDS = [
  { freq: 60, type: 'lowshelf' as BiquadFilterType, label: '60' },
  { freq: 230, type: 'peaking' as BiquadFilterType, label: '230' },
  { freq: 910, type: 'peaking' as BiquadFilterType, label: '910' },
  { freq: 3600, type: 'peaking' as BiquadFilterType, label: '3.6k' },
  { freq: 12000, type: 'highshelf' as BiquadFilterType, label: '12k' },
];

export const EQ_PRESETS: { id: string; label: string; gains: number[] }[] = [
  { id: 'flat', label: 'مسطّح', gains: [0, 0, 0, 0, 0] },
  { id: 'bass', label: 'جهير', gains: [7, 4, 0, -1, 1] },
  { id: 'vocal', label: 'غناء', gains: [-3, -1, 4, 5, 1] },
  { id: 'air', label: 'لمعان', gains: [-1, 0, 0, 3, 7] },
  { id: 'warm', label: 'دافئ', gains: [4, 3, 1, -2, -4] },
];

export function formatTime(s: number): string {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const total = Math.floor(s);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
