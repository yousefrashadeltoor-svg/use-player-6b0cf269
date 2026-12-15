import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { PlayerApi } from './usePlayer';
import { formatTime, type RenderLayout } from './types';
import {
  CameraIcon,
  ChevronIcon,
  HeartIcon,
  PauseIcon,
  PlayIcon,
  QueueAddIcon,
  RepeatIcon,
  RepeatOneIcon,
  ShareIcon,
  ShuffleIcon,
  SlidersIcon,
} from './icons';

interface Props {
  p: PlayerApi;
  layout: RenderLayout;
  panel: 'queue' | 'eq' | null;
  onQueue: () => void;
  onEq: () => void;
  onAdd: () => void;
  onShare: () => void;
  onNotify: (msg: string) => void;
}

function Field(props: { value: string; onChange: (v: string) => void; className: string; label: string }) {
  return (
    <input
      className={`pl-edit ${props.className}`}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
      }}
      aria-label={props.label}
      title={`${props.label} — انقر للتعديل`}
      placeholder={props.label}
      dir="auto"
      spellCheck={false}
      autoComplete="off"
      maxLength={90}
    />
  );
}

function Seek({ p }: { p: PlayerApi }) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const duration = p.duration;
  const value = drag ?? p.time;
  const ratio = duration > 0 ? Math.min(1, Math.max(0, value / duration)) : 0;

  const at = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const inset = r.height * (13 / 14); // thumb radius, as in the stylesheet
    const x = (e.clientX - r.left - inset) / Math.max(1, r.width - inset * 2);
    return Math.min(1, Math.max(0, x)) * duration;
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!duration || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag(at(e));
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag !== null) setDrag(at(e));
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (drag === null) return;
    p.seek(at(e));
    setDrag(null);
  };
  const onKey = (e: KeyboardEvent) => {
    const map: Record<string, number> = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 15, PageDown: -15 };
    if (e.key in map) p.seekBy(map[e.key]);
    else if (e.key === 'Home') p.seek(0);
    else if (e.key === 'End') p.seek(duration);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className="pl-seek">
      <div
        ref={ref}
        className="pl-track"
        role="slider"
        tabIndex={0}
        aria-label="موضع التشغيل"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(value)}
        aria-valuetext={`${formatTime(value)} من ${formatTime(duration)}`}
        data-drag={drag !== null || undefined}
        data-smooth={(p.playing && drag === null) || undefined}
        style={{ ['--p' as string]: ratio }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => setDrag(null)}
        onKeyDown={onKey}
      >
        <span className="pl-fill" />
        <span className="pl-thumb" />
      </div>
      <div className="pl-times" aria-hidden="true">
        <span>{formatTime(value)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
}

export function Player({ p, layout, panel, onQueue, onEq, onAdd, onShare, onNotify }: Props) {
  const t = p.current;
  const fileRef = useRef<HTMLInputElement>(null);

  const pickCover = async (file: File | undefined) => {
    if (!file) return;
    try {
      await p.setCover(t.id, file);
      onNotify('تم تغيير صورة الغلاف');
    } catch {
      onNotify('تعذّر قراءة هذه الصورة');
    }
  };

  const seek = <Seek p={p} key="seek" />;

  const controls = (
    <div className="pl-controls" key="controls" role="group" aria-label="التحكم بالتشغيل">
      <div className="pl-group">
        <button type="button" className="pl-ico" aria-pressed={p.shuffle} aria-label="تشغيل عشوائي" title="تشغيل عشوائي" onClick={p.toggleShuffle}>
          <ShuffleIcon />
        </button>
        <button type="button" className="pl-ico" aria-pressed={p.repeat === 'one'} aria-label="تكرار المقطع الحالي" title="تكرار المقطع الحالي" onClick={() => p.toggleRepeat('one')}>
          <RepeatOneIcon />
        </button>
      </div>
      <div className="pl-group pl-group-main">
        <button type="button" className="pl-ring pl-nav" aria-label="المقطع السابق" title="السابق" onClick={p.prev}>
          <span className="pl-core">
            <ChevronIcon dir="left" />
          </span>
        </button>
        <button
          type="button"
          className="pl-ring pl-play"
          aria-label={p.playing ? 'إيقاف مؤقت' : 'تشغيل'}
          title={p.playing ? 'إيقاف مؤقت' : 'تشغيل'}
          data-loading={(p.loading && p.playing) || undefined}
          onClick={p.toggle}
        >
          <span className="pl-core">{p.playing ? <PauseIcon /> : <PlayIcon />}</span>
        </button>
        <button type="button" className="pl-ring pl-nav" aria-label="المقطع التالي" title="التالي" onClick={p.next}>
          <span className="pl-core">
            <ChevronIcon dir="right" />
          </span>
        </button>
      </div>
      <div className="pl-group">
        <button type="button" className="pl-ico" aria-pressed={p.repeat === 'all'} aria-label="تكرار القائمة" title="تكرار القائمة" onClick={() => p.toggleRepeat('all')}>
          <RepeatIcon />
        </button>
        <button type="button" className="pl-ico" aria-expanded={panel === 'eq'} data-on={p.eq.some((g) => g !== 0) || undefined} aria-label="المعادل ومستوى الصوت" title="المعادل ومستوى الصوت" onClick={onEq}>
          <SlidersIcon />
        </button>
      </div>
    </div>
  );

  return (
    <article className="pl" data-layout={layout} lang="en" dir="ltr" aria-label="مشغّل الموسيقى">
      <section className="pl-info">
        <div className="pl-bezel">
          <button type="button" className="pl-cover" aria-label="تغيير صورة الغلاف" title="تغيير صورة الغلاف" onClick={() => fileRef.current?.click()}>
            <img key={t.id} src={t.cover} alt="" draggable={false} />
            <span className="pl-cover-hint" lang="ar" dir="rtl">
              <CameraIcon />
              <span>تغيير الصورة</span>
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            tabIndex={-1}
            onChange={(e) => {
              void pickCover(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>

        <div className="pl-meta">
          <span className="pl-now">Now Playing</span>
          <Field className="pl-title" label="عنوان المقطع" value={t.title} onChange={(v) => p.updateTrack(t.id, { title: v })} />
          <Field className="pl-artist" label="اسم الفنان" value={t.artist} onChange={(v) => p.updateTrack(t.id, { artist: v })} />
          <Field className="pl-album" label="الألبوم" value={t.album} onChange={(v) => p.updateTrack(t.id, { album: v })} />
        </div>

        <div className="pl-actions">
          <button type="button" className="pl-act" aria-pressed={t.liked} aria-label="إعجاب" title={t.liked ? 'إزالة الإعجاب' : 'إعجاب'} onClick={() => p.toggleLike(t.id)}>
            <HeartIcon filled={t.liked} />
          </button>
          <button type="button" className="pl-act" aria-label="إضافة ملفات صوتية إلى القائمة" title="إضافة ملفات صوتية" onClick={onAdd}>
            <QueueAddIcon />
          </button>
          <button type="button" className="pl-act" aria-label="مشاركة" title="مشاركة" onClick={onShare}>
            <ShareIcon />
          </button>
        </div>
      </section>

      <section className="pl-deck">
        {layout === 'wide' ? [controls, seek] : [seek, controls]}
        <button type="button" className="pl-handle" aria-label="قائمة التشغيل" title="قائمة التشغيل" aria-expanded={panel === 'queue'} onClick={onQueue} />
      </section>
    </article>
  );
}
