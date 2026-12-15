import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;

const base = { viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false } as const;
const line = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const HeartIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <svg {...base} {...p}>
    <path
      d="M12 20.4l-1.3-1.2C6 15 3 12.3 3 8.9 3 6.2 5.1 4.2 7.7 4.2c1.6 0 3.1.8 4.3 2.2 1.2-1.4 2.7-2.2 4.3-2.2 2.6 0 4.7 2 4.7 4.7 0 3.4-3 6.1-7.7 10.3L12 20.4z"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 2}
      strokeLinejoin="round"
    />
  </svg>
);

export const QueueAddIcon = (p: P) => (
  <svg {...base} {...p} {...line} strokeWidth={2.2}>
    <path d="M3.5 6.5h11M3.5 11.5h11M3.5 16.5h6.5M17.5 12.5v8M13.5 16.5h8" />
  </svg>
);

export const ShareIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M8.2 10.9l7.6-4.3M8.2 13.1l7.6 4.3" {...line} strokeWidth={2} />
    <circle cx="6" cy="12" r="3.1" fill="currentColor" />
    <circle cx="17.6" cy="5.6" r="3.1" fill="currentColor" />
    <circle cx="17.6" cy="18.4" r="3.1" fill="currentColor" />
  </svg>
);

export const ShuffleIcon = (p: P) => (
  <svg {...base} {...p} {...line} strokeWidth={2.3}>
    <path d="M2.5 7h3.2c1.8 0 3 .8 4 2.4l2.6 5.2c1 1.6 2.2 2.4 4 2.4h4.2" />
    <path d="M2.5 17h3.2c1.5 0 2.6-.6 3.5-1.8M14 8.8c.7-1.1 1.7-1.8 3-1.8h3.5" />
    <path d="M18.4 4.4L21 7l-2.6 2.6M18.4 14.4L21 17l-2.6 2.6" />
  </svg>
);

export const RepeatIcon = (p: P) => (
  <svg {...base} {...p} {...line} strokeWidth={2.4}>
    <path d="M16.8 2.8L20.4 6.4l-3.6 3.6" />
    <path d="M3.6 11.2V10a3.6 3.6 0 0 1 3.6-3.6h13" />
    <path d="M7.2 21.2L3.6 17.6 7.2 14" />
    <path d="M20.4 12.8V14a3.6 3.6 0 0 1-3.6 3.6h-13" />
  </svg>
);

export const RepeatOneIcon = (p: P) => (
  <svg {...base} {...p} {...line} strokeWidth={2.2}>
    <path d="M16.8 2.8L20.4 6.4l-3.6 3.6" />
    <path d="M3.6 11.2V10a3.6 3.6 0 0 1 3.6-3.6h13" />
    <path d="M7.2 21.2L3.6 17.6 7.2 14" />
    <path d="M20.4 12.8V14a3.6 3.6 0 0 1-3.6 3.6h-13" />
    <path d="M10.9 10.3l1.3-.8v5" strokeWidth={1.9} />
  </svg>
);

export const SlidersIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6 3.5v17M12 3.5v17M18 3.5v17" {...line} strokeWidth={2} />
    <circle cx="6" cy="14.5" r="2.6" fill="currentColor" />
    <circle cx="12" cy="8.5" r="2.6" fill="currentColor" />
    <circle cx="18" cy="13" r="2.6" fill="currentColor" />
  </svg>
);

export const ChevronIcon = ({ dir = 'left', ...p }: P & { dir?: 'left' | 'right' }) => (
  <svg {...base} {...p} {...line} strokeWidth={3.6}>
    <path d={dir === 'left' ? 'M14.6 5.6L8.2 12l6.4 6.4' : 'M9.4 5.6l6.4 6.4-6.4 6.4'} />
  </svg>
);

export const PauseIcon = (p: P) => (
  <svg {...base} {...p} fill="currentColor">
    <rect x="6.2" y="4.6" width="4.2" height="14.8" rx="2.1" />
    <rect x="13.6" y="4.6" width="4.2" height="14.8" rx="2.1" />
  </svg>
);

export const PlayIcon = (p: P) => (
  <svg {...base} {...p} fill="currentColor">
    <path d="M8.2 5.9c0-1.2 1.3-1.9 2.3-1.3l9 6.1c.9.6.9 2 0 2.6l-9 6.1c-1 .6-2.3-.1-2.3-1.3V5.9z" />
  </svg>
);

export const CameraIcon = (p: P) => (
  <svg {...base} {...p} {...line} strokeWidth={1.9}>
    <path d="M4.5 8h2.6l1.5-2.2h6.8L16.9 8h2.6A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.500 1.5h-15A1.500 1.500 0 0 1 3 17.5v-8A1.500 1.500 0 0 1 4.500 8z" />
    <circle cx="12" cy="13.2" r="3.4" />
  </svg>
);

export const CloseIcon = (p: P) => (
  <svg {...base} {...p} {...line} strokeWidth={2.2}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const PlusIcon = (p: P) => (
  <svg {...base} {...p} {...line} strokeWidth={2.2}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const VolumeIcon = ({ level = 1, ...p }: P & { level?: number }) => (
  <svg {...base} {...p} {...line} strokeWidth={2}>
    <path d="M4 9.5h3l4.500-3.700v12.400L7 14.500H4z" fill="currentColor" />
    {level > 0 ? <path d="M15 9.200a4 4 0 0 1 0 5.600" /> : <path d="M15.500 9.500l5 5M20.500 9.500l-5 5" />}
    {level > 0.5 && <path d="M17.800 6.400a8 8 0 0 1 0 11.200" />}
  </svg>
);

export const ImageIcon = (p: P) => (
  <svg {...base} {...p} {...line} strokeWidth={1.9}>
    <rect x="3.500" y="4.500" width="17" height="15" rx="3" />
    <circle cx="9" cy="10" r="1.700" />
    <path d="M4.500 17l4.700-4.200 3.600 3 2.700-2.300 4 3.500" />
  </svg>
);

export const SplitIcon = (p: P) => (
  <svg {...base} {...p} {...line} strokeWidth={1.9}>
    <rect x="3.500" y="5" width="17" height="14" rx="3.500" />
    <path d="M12 3v18" />
    <path d="M12 5h5a3.500 3.500 0 0 1 3.500 3.500v7A3.500 3.500 0 0 1 17 19h-5z" fill="currentColor" stroke="none" />
  </svg>
);

export const GripIcon = (p: P) => (
  <svg {...base} {...p} {...line} strokeWidth={2.2}>
    <path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />
  </svg>
);

export const ResetIcon = (p: P) => (
  <svg {...base} {...p} {...line} strokeWidth={2}>
    <path d="M4 5v5h5" />
    <path d="M4.600 10A8 8 0 1 1 4 13.500" />
  </svg>
);

export const CheckIcon = (p: P) => (
  <svg {...base} {...p} {...line} strokeWidth={2.600}>
    <path d="M5 12.500l4.500 4.500L19 7.500" />
  </svg>
);
