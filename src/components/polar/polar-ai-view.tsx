"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Cpu,
  ImageIcon,
  Mic,
  MicOff,
  Paperclip,
  Play,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { SnowflakeIcon } from "@/components/icons/snowflake-icon";
import { useMediaStore } from "@/store/use-media-store";

const DEFAULT_BACKGROUND = "/images/polar-bg.png";

const SUGGESTIONS_AR = [
  { id: "1", label: "إحصائيات المكتبة" },
  { id: "2", label: "رتب كل الملفات حسب النوع" },
  { id: "3", label: "مؤقت نوم 30 دقيقة" },
  { id: "4", label: "ابحث عن الملفات المكررة" },
  { id: "5", label: "المعادل بيس عميق" },
  { id: "6", label: "مساعدة" },
];

const SUGGESTIONS_EN = [
  { id: "1", label: "Library statistics" },
  { id: "2", label: "Organize all files by type" },
  { id: "3", label: "Sleep timer 30 minutes" },
  { id: "4", label: "Find duplicate files" },
  { id: "5", label: "Set eq to deep bass" },
  { id: "6", label: "Help" },
];

export function PolarAiView({ compact = false }: { compact?: boolean }) {
  const {
    playback,
    updatePlayback,
    aiMessages,
    aiStats,
    aiSteps,
    aiThinking,
    setAiThinking,
    answerAiChoice,
    aiLoading,
    lastMatchedFiles,
    loadAiHistory,
    sendAiMessage,
    clearAiChat,
    media,
    openMedia,
  } = useMediaStore();

  const [inputValue, setInputValue] = useState("");
  const [attachedCoverUrl, setAttachedCoverUrl] = useState<string | null>(null);
  const [attachedCoverName, setAttachedCoverName] = useState<string>("");
  const [showBgModal, setShowBgModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [nameDraft, setNameDraft] = useState(playback.userName);
  const [isListening, setIsListening] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const bgFileRef = useRef<HTMLInputElement>(null);
  const coverFileRef = useRef<HTMLInputElement>(null);

  const isAr = playback.language === "ar";
  const suggestions = isAr ? SUGGESTIONS_AR : SUGGESTIONS_EN;

  useEffect(() => {
    void loadAiHistory();
  }, [loadAiHistory]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [aiMessages.length, aiLoading]);

  useEffect(() => {
    setNameDraft(playback.userName);
  }, [playback.userName]);

  const handleSubmit = async (e?: React.FormEvent, overrideText?: string) => {
    e?.preventDefault();
    const text = (overrideText ?? inputValue).trim();
    if ((!text && !attachedCoverUrl) || aiLoading) return;
    setInputValue("");
    const cover = attachedCoverUrl;
    setAttachedCoverUrl(null);
    setAttachedCoverName("");
    await sendAiMessage(text, cover);
  };

  const handleBgUpload = async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("target", "polar");
    const res = await fetch("/api/background", { method: "POST", body: fd });
    if (res.ok) {
      const data = await res.json();
      updatePlayback({ polarBgUrl: data.url }, true);
      setShowBgModal(false);
      toast.success(isAr ? "تم تحديث خلفية Polar.ai بنجاح" : "Updated Polar.ai background");
    }
  };

  const handleCoverAttach = async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("target", "cover_only");
    const res = await fetch("/api/background", { method: "POST", body: fd });
    if (res.ok) {
      const data = await res.json();
      setAttachedCoverUrl(data.url);
      setAttachedCoverName(file.name);
      toast.success(
        isAr
          ? `تم إرفاق صورة «${file.name}». اكتب مثلاً: غير غلاف "اسم الأغنية"`
          : `Attached "${file.name}". Type e.g.: change cover of "song"`
      );
    }
  };

  const handleResetBg = () => {
    updatePlayback({ polarBgUrl: DEFAULT_BACKGROUND }, true);
    setShowSettingsModal(false);
    toast.info(isAr ? "تمت استعادة الخلفية الافتراضية" : "Background reset to default");
  };

  const toggleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.info(isAr ? "الإدخال الصوتي متاح في متصفحات Chrome/Edge" : "Voice input requires Chrome/Edge");
      return;
    }
    if (isListening) {
      setIsListening(false);
      return;
    }
    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onstart: () => void;
      onend: () => void;
      onerror: () => void;
      onresult: (ev: { results: Array<Array<{ transcript: string }>> }) => void;
      start: () => void;
    };
    rec.lang = isAr ? "ar-EG" : "en-US";
    rec.interimResults = false;
    rec.onstart = () => setIsListening(true);
    rec.onend = () => setIsListening(false);
    rec.onerror = () => setIsListening(false);
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || "";
      if (transcript) setInputValue(transcript);
    };
    rec.start();
  };

  const userImages = media.filter((m) => !m.isTrashed && m.category === "image" && m.coverUrl).slice(0, 6);

  return (
    <div
      className={`relative flex w-full flex-col items-center justify-between overflow-hidden bg-cover bg-center bg-no-repeat ${
        compact
          ? "h-full rounded-b-2xl p-3"
          : "min-h-[calc(100vh-176px)] rounded-3xl border border-white/10 px-4 py-6 sm:py-8"
      }`}
      style={{
        backgroundImage: `url('${playback.polarBgUrl || DEFAULT_BACKGROUND}')`,
      }}
    >
      {/* Exact Polar.ai gradient overlay for contrast */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/25" />

      {/* Exact Polar.ai BrandBadge + Corpus Stats Pill */}
      {!compact && (
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 flex flex-wrap items-center justify-center gap-2 pt-2"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-4 py-2 backdrop-blur-md">
            <SnowflakeIcon className="h-5 w-5 text-sky-400" />
            <span className="text-sm font-medium text-white">Polar.ai</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-black/40 px-3.5 py-2 text-[11px] text-sky-200 backdrop-blur-md">
            <Cpu className="h-3.5 w-3.5 text-sky-400" />
            <span className="font-medium">{isAr ? "محلي بالكامل · بدون إنترنت" : "Fully local · offline"}</span>
          </div>
          <button type="button" onClick={() => { setAiThinking(!aiThinking); }} aria-pressed={aiThinking} className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[11px] font-semibold transition-colors ${aiThinking ? "border-fuchsia-400/60 bg-fuchsia-500/25 text-fuchsia-100" : "border-white/20 bg-white/5 text-white/70 hover:bg-white/10"}`}>
            <Sparkles className="h-3.5 w-3.5" />Thinking {aiThinking ? "ON" : "OFF"}
          </button>
        </motion.div>
      )}

      {/* Center stack: optional scrollable conversation + Exact Polar.ai ChatCard */}
      <div className={`relative z-10 flex w-full flex-col items-center gap-4 ${compact ? "flex-1 min-h-0" : "my-auto py-4 max-w-2xl"}`}>
        {/* Conversation history stream */}
        {aiMessages.length > 0 && (
          <div
            className={`w-full overflow-y-auto scrollbar-thin rounded-2xl border border-white/15 bg-black/50 p-3.5 backdrop-blur-xl space-y-3 ${
              compact ? "flex-1 min-h-0" : "max-h-[42vh]"
            }`}
          >
            <AnimatePresence initial={false}>
              {aiMessages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap ${
                      m.role === "user"
                        ? "bg-sky-500/85 text-white rounded-br-sm"
                        : "border border-white/15 bg-white/10 text-white/95 backdrop-blur-md rounded-bl-sm"
                    }`}
                  >
                    {m.content}
                  </div>
                  {m.role === "assistant" && m.steps && m.steps.length > 0 && (
                    <ul className="mt-1.5 max-w-[88%] space-y-0.5 rounded-xl border border-fuchsia-400/25 bg-fuchsia-500/10 px-3 py-2 text-[11px] text-fuchsia-100/90">
                      {m.steps.map((st, i) => <li key={i} className="flex items-start gap-1.5"><span>{st.status === "ok" ? "✓" : st.status === "warn" ? "⚠" : st.status === "fail" ? "✗" : "…"}</span><span>{st.label}</span></li>)}
                    </ul>
                  )}
                  {m.cards && m.cards.length > 0 && (
                    <div className="mt-1.5 flex max-w-full gap-2 overflow-x-auto pb-1">
                      {m.cards.map((c) => (
                        <button key={c.id} type="button" onClick={() => { const full = media.find((x) => x.id === c.id); if (full) void openMedia(full); }} className="flex w-44 shrink-0 items-center gap-2 rounded-xl border border-white/15 bg-black/40 p-1.5 text-start hover:bg-white/10">
                          {c.coverUrl ? <img src={c.coverUrl} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" /> : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/10"><Play className="h-4 w-4 text-sky-300" /></span>}
                          <span className="min-w-0"><span className="block truncate text-[11.5px] font-semibold text-white">{c.title}</span><span className="block truncate text-[10px] text-white/50">{c.subtitle}</span>{c.duration ? <span className="text-[10px] text-white/35">{Math.floor(c.duration / 60)}:{String(Math.round(c.duration % 60)).padStart(2, "0")}</span> : null}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {m.role === "assistant" && m.choices && (
                    <div className="mt-1.5 grid w-full max-w-[92%] grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {m.choices.options.map((o, i) => (
                        <button key={o.id} type="button" disabled={aiLoading} onClick={() => void answerAiChoice(m.id, o.id)} className="flex items-center gap-2 rounded-xl border border-sky-400/30 bg-sky-500/10 p-2 text-start transition-colors hover:bg-sky-500/20">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-400 text-[11px] font-black text-black">{i + 1}</span>
                          {o.card.coverUrl ? <img src={o.card.coverUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" /> : <span className="h-10 w-10 shrink-0 rounded-lg bg-white/10" />}
                          <span className="min-w-0 text-[11px] leading-tight"><b className="block truncate text-white">{o.card.title}</b><span className="block truncate text-white/55">{o.card.subtitle}</span><span className="block truncate text-white/40">{[o.card.category, o.card.duration ? `${Math.floor(o.card.duration / 60)}:${String(Math.round(o.card.duration % 60)).padStart(2, "0")}` : "", o.card.folder].filter(Boolean).join(" · ")}</span></span>
                        </button>
                      ))}
                    </div>
                  )}
                  {m.role === "assistant" && (m.undo || (m.suggestions && m.suggestions.length > 0)) && m.id === aiMessages[aiMessages.length - 1]?.id && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {m.undo && <button type="button" onClick={() => void handleSubmit(undefined, isAr ? "تراجع" : "undo")} className="rounded-full border border-amber-300/40 bg-amber-500/15 px-3 py-1 text-[11px] text-amber-100 hover:bg-amber-500/25">↩ {m.undo.label}</button>}
                      {m.suggestions?.map((sg) => <button key={sg} type="button" onClick={() => void handleSubmit(undefined, sg)} className="rounded-full border border-white/15 bg-white/8 px-3 py-1 text-[11px] text-white/80 hover:bg-white/15">{sg}</button>)}
                      {m.diagnosticCode && <span className="rounded-full bg-red-500/15 px-2 py-1 font-mono text-[10px] text-red-200">{m.diagnosticCode}</span>}
                    </div>
                  )}
                  {m.role === "assistant" && (m.intent || m.typoCorrected || m.latencyMs !== null) && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 px-1 text-[10px] text-white/50">
                      {m.intent && (
                        <span className="rounded-full bg-white/5 px-2 py-0.5 font-mono text-sky-300/80">
                          {m.intent}
                        </span>
                      )}
                      {m.confidence !== null && (
                        <span className="tabular-nums">{Math.round(m.confidence * 100)}%</span>
                      )}
                      {m.latencyMs !== null && (
                        <span className="tabular-nums">{m.latencyMs.toFixed(1)} ms</span>
                      )}
                      {m.typoCorrected && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-200">
                          <Sparkles className="h-2.5 w-2.5" />
                          {isAr ? "تصحيح:" : "Fixed:"} {m.typoCorrected}
                        </span>
                      )}
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>

            {lastMatchedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {lastMatchedFiles.map((f) => {
                  const full = media.find((x) => x.id === f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => full && void openMedia(full)}
                      className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/20 transition-colors"
                    >
                      {f.coverUrl ? (
                        <img src={f.coverUrl} alt={f.title} className="h-6 w-6 rounded object-cover" />
                      ) : (
                        <Play className="h-3.5 w-3.5 text-sky-400" />
                      )}
                      <span className="max-w-[150px] truncate">{f.title}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {aiLoading && (
              <div className="flex items-center gap-2 text-xs text-sky-300 px-1">
                <SnowflakeIcon className="h-4 w-4 animate-spin" />
                <span>{aiSteps.length ? aiSteps[aiSteps.length - 1].label : isAr ? "جارٍ الفهم والتنفيذ محلياً..." : "Processing locally..."}</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}

        {/* Exact Literal Polar.ai ChatCard */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 160, damping: 20 }}
          className={`w-full rounded-2xl border border-white/20 bg-white/10 backdrop-blur-md shadow-2xl ${
            compact ? "p-3" : "max-w-xl p-5 sm:p-6"
          }`}
        >
          <div className={`flex flex-col items-start ${compact ? "gap-2.5" : "gap-5"}`}>
            {/* Header with logo and greeting */}
            {(!compact || aiMessages.length === 0) && (
              <div className="flex flex-col gap-1.5 items-start">
                <div className="flex items-center gap-2">
                  <SnowflakeIcon className="h-5 w-5 text-sky-400" />
                  <p className="text-sm text-white/80">
                    {isAr ? `مرحباً ${playback.userName}!` : `Hello ${playback.userName}!`}
                  </p>
                </div>
                <h1 className={`${compact ? "text-base" : "text-xl sm:text-2xl"} font-semibold text-white`}>
                  {isAr ? "بماذا يمكنني مساعدتك اليوم؟" : "What can I help you with today?"}
                </h1>
              </div>
            )}

            {/* Attached cover chip if user wants AI to set a cover image */}
            {attachedCoverUrl && (
              <div className="flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/15 px-3 py-1 text-xs text-sky-200">
                <img src={attachedCoverUrl} alt="" className="h-4 w-4 rounded-full object-cover" />
                <span className="max-w-[180px] truncate">{attachedCoverName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setAttachedCoverUrl(null);
                    setAttachedCoverName("");
                  }}
                  className="hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Input section (exact ChatInput + InputControls) */}
            <div className="flex w-full flex-col gap-1.5">
              <form onSubmit={handleSubmit} className="relative w-full flex items-center">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder={
                    isAr
                      ? 'اطلب أي شيء... مثال: غير اسم "ملف" إلى "جديد" أو مؤقت نوم 20 دقيقة'
                      : 'Ask me anything... e.g. rename "file" to "new" or sleep timer 20 min'
                  }
                  className="w-full border-0 bg-white/12 ps-4 pe-12 py-3 text-sm text-white placeholder:text-white/55 backdrop-blur-sm focus:outline-none focus:ring-1 focus:ring-white/35 rounded-full"
                />
                <button
                  type="submit"
                  disabled={aiLoading || (!inputValue.trim() && !attachedCoverUrl)}
                  className="absolute end-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105 active:scale-95 disabled:opacity-40"
                  aria-label="Send command"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>

              <div className="flex w-full items-center justify-between px-3">
                <span className="text-[11px] text-white/65 truncate">
                  USE PLAYER AI · {isAr ? "محلي" : "local"}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    title={isAr ? "أمر صوتي" : "Voice command"}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                      isListening ? "bg-red-500/30 text-red-300" : "text-white/65 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => coverFileRef.current?.click()}
                    title={isAr ? "إرفاق صورة لتعيينها كغلاف لملف" : "Attach cover image for AI command"}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-white/65 hover:bg-white/10 hover:text-white transition-colors"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBgModal(true)}
                    title={isAr ? "تغيير الخلفية" : "Change background"}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-white/65 hover:bg-white/10 hover:text-white transition-colors"
                  >
                    <ImageIcon className="h-4 w-4" />
                  </button>
                  {aiMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void clearAiChat()}
                      title={isAr ? "مسح المحادثة" : "Clear chat"}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-white/65 hover:bg-red-500/20 hover:text-red-300 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(true)}
                    title={isAr ? "الإعدادات" : "Settings"}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-white/65 hover:bg-white/10 hover:text-white transition-colors"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Exact Polar.ai SuggestionBadges */}
            {!compact && (
              <div className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void handleSubmit(undefined, s.label)}
                    className="bg-white/10 px-3 py-1.5 text-xs text-white/85 backdrop-blur-sm transition-all hover:bg-white/20 hover:text-white active:scale-95 rounded-full border border-white/10"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </div>

      {/* Footer status matching Polar.ai */}
      {!compact && (
        <div className="relative z-10 flex flex-wrap items-center justify-center gap-3 text-[11px] text-white/55 pb-1">
          <span>
            {isAr
              ? "يعمل محلياً بالكامل بدون أي API خارجي · يدعم العربية والـ English والفرانكو وتصحيح الأخطاء الإملائية"
              : "100% Local Offline Agent · Arabic, English & Franco-Arab with Fuzzy Typo Correction"}
          </span>
        </div>
      )}

      <input
        ref={bgFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleBgUpload(f);
          e.target.value = "";
        }}
      />
      <input
        ref={coverFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleCoverAttach(f);
          e.target.value = "";
        }}
      />

      {/* Background upload modal (from Polar.ai ImageUploadModal) */}
      <AnimatePresence>
        {showBgModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => setShowBgModal(false)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-white/15 bg-[#191919] p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-white">
                  {isAr ? "تغيير خلفية Polar.ai" : "Change Polar.ai Background"}
                </h3>
                <button type="button" onClick={() => setShowBgModal(false)} className="text-white/60 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => bgFileRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/5 py-8 text-xs text-white/75 hover:bg-white/10 transition-colors"
              >
                <ImageIcon className="h-6 w-6 text-sky-400" />
                <span>{isAr ? "اضغط لاختيار صورة من جهازك" : "Click to upload a background image"}</span>
              </button>
              {userImages.length > 0 && (
                <div className="mt-4">
                  <p className="text-xs text-white/60 mb-2">
                    {isAr ? "أو اختر من صور مكتبتك:" : "Or pick from your gallery:"}
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {userImages.map((img) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => {
                          if (img.coverUrl) {
                            updatePlayback({ polarBgUrl: img.coverUrl }, true);
                            setShowBgModal(false);
                          }
                        }}
                        className="aspect-video overflow-hidden rounded-lg border border-white/10 hover:border-sky-400"
                      >
                        <img src={img.coverUrl!} alt={img.title} className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings & Reset Background Modal (from Polar.ai ResetBackgroundModal) */}
      <AnimatePresence>
        {showSettingsModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => setShowSettingsModal(false)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#191919] p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  {isAr ? "إعدادات Polar.ai" : "Polar.ai Settings"}
                </h3>
                <button type="button" onClick={() => setShowSettingsModal(false)} className="text-white/60 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div>
                <label className="block text-xs text-white/65 mb-1.5">
                  {isAr ? "اسمك في الترحيب" : "Your display name"}
                </label>
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (nameDraft.trim()) updatePlayback({ userName: nameDraft.trim() }, true);
                    setShowSettingsModal(false);
                  }}
                  className="flex-1 rounded-xl bg-white py-2 text-xs font-semibold text-black hover:bg-white/90"
                >
                  {isAr ? "حفظ الاسم" : "Save Name"}
                </button>
                <button
                  type="button"
                  onClick={handleResetBg}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white/80 hover:bg-white/10"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {isAr ? "إعادة الخلفية" : "Reset BG"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
