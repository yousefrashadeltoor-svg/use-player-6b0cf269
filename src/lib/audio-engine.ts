"use client";

import { EQ_FREQUENCIES } from "./utils";

/**
 * Professional Web Audio API DSP Engine:
 * - 10-band graphic Equalizer (32Hz..16kHz)
 * - Bass Boost (Low-shelf) & Treble Boost (High-shelf)
 * - Volume Booster up to 200% with soft-knee DynamicsCompressor limiter
 * - Algorithmic Room Reverb (ConvolverNode)
 * - 3D Virtualizer / Stereo Balance (StereoPannerNode + Haas presence)
 * - Real-time FFT AnalyserNode for Visualizer & Galaxy Edge Lighting
 * - Audio Trimmer / Ringtone WAV exporter
 */

export interface DspParams {
  eqEnabled: boolean;
  eqBands: number[];
  bassBoost: number; // 0..100
  trebleBoost: number; // 0..100
  reverbLevel: number; // 0..100
  virtualizer: number; // 0..100
  balance: number; // -1..1
  volumeBoost: number; // 100..200
}

class AudioDspEngine {
  private ctx: AudioContext | null = null;
  private sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private eqFilters: BiquadFilterNode[] = [];
  private bassFilter: BiquadFilterNode | null = null;
  private trebleFilter: BiquadFilterNode | null = null;
  private presenceFilter: BiquadFilterNode | null = null;
  private boostGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private panner: StereoPannerNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private inputNode: GainNode | null = null;
  private lastParams: DspParams | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (this.ctx) return this.ctx;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.inputNode = ctx.createGain();
    this.inputNode.gain.value = 1;

    this.eqFilters = EQ_FREQUENCIES.map((freq, idx) => {
      const f = ctx.createBiquadFilter();
      f.type = idx === 0 ? "lowshelf" : idx === EQ_FREQUENCIES.length - 1 ? "highshelf" : "peaking";
      f.frequency.value = freq;
      f.Q.value = 1.1;
      f.gain.value = 0;
      return f;
    });

    this.bassFilter = ctx.createBiquadFilter();
    this.bassFilter.type = "lowshelf";
    this.bassFilter.frequency.value = 110;
    this.bassFilter.gain.value = 0;

    this.trebleFilter = ctx.createBiquadFilter();
    this.trebleFilter.type = "highshelf";
    this.trebleFilter.frequency.value = 6000;
    this.trebleFilter.gain.value = 0;

    this.presenceFilter = ctx.createBiquadFilter();
    this.presenceFilter.type = "peaking";
    this.presenceFilter.frequency.value = 3200;
    this.presenceFilter.Q.value = 0.7;
    this.presenceFilter.gain.value = 0;

    this.boostGain = ctx.createGain();
    this.boostGain.gain.value = 1;

    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this.createImpulseResponse(ctx, 1.8, 2.6);

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1;
    this.wetGain = ctx.createGain();
    this.wetGain.gain.value = 0;

    this.panner = ctx.createStereoPanner();
    this.panner.pan.value = 0;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -6;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.18;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.8;

    // Chain: input -> EQ[0..9] -> bass -> treble -> presence -> boost -> dry/wet reverb -> panner -> compressor -> analyser -> destination
    let curr: AudioNode = this.inputNode;
    for (const f of this.eqFilters) {
      curr.connect(f);
      curr = f;
    }
    curr.connect(this.bassFilter);
    this.bassFilter.connect(this.trebleFilter);
    this.trebleFilter.connect(this.presenceFilter);
    this.presenceFilter.connect(this.boostGain);

    this.boostGain.connect(this.dryGain);
    this.boostGain.connect(this.convolver);
    this.convolver.connect(this.wetGain);

    this.dryGain.connect(this.panner);
    this.wetGain.connect(this.panner);

    this.panner.connect(this.compressor);
    this.compressor.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    if (this.lastParams) {
      this.applyParams(this.lastParams);
    }
    return ctx;
  }

  private createImpulseResponse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  public attachElement(el: HTMLMediaElement) {
    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.inputNode) return;
      if (!this.sources.has(el)) {
        const src = ctx.createMediaElementSource(el);
        src.connect(this.inputNode);
        this.sources.set(el, src);
      }
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
    } catch {
      // ignore if element already bound or cross-origin restricted
    }
  }

  public resume() {
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  public applyParams(params: DspParams) {
    this.lastParams = params;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    this.eqFilters.forEach((f, idx) => {
      const target = params.eqEnabled ? (params.eqBands[idx] ?? 0) : 0;
      f.gain.setTargetAtTime(target, now, 0.03);
    });

    if (this.bassFilter) {
      const bGain = params.eqEnabled ? (params.bassBoost / 100) * 14 : 0;
      this.bassFilter.gain.setTargetAtTime(bGain, now, 0.03);
    }
    if (this.trebleFilter) {
      const tGain = params.eqEnabled ? (params.trebleBoost / 100) * 12 : 0;
      this.trebleFilter.gain.setTargetAtTime(tGain, now, 0.03);
    }
    if (this.presenceFilter) {
      const vGain = params.eqEnabled ? (params.virtualizer / 100) * 8 : 0;
      this.presenceFilter.gain.setTargetAtTime(vGain, now, 0.03);
    }
    if (this.wetGain && this.dryGain) {
      const wet = params.eqEnabled ? (params.reverbLevel / 100) * 0.55 : 0;
      this.wetGain.gain.setTargetAtTime(wet, now, 0.04);
      this.dryGain.gain.setTargetAtTime(1 - wet * 0.25, now, 0.04);
    }
    if (this.panner) {
      this.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, params.balance)), now, 0.03);
    }
    if (this.boostGain) {
      const gain = Math.max(0.5, Math.min(2.2, (params.volumeBoost || 100) / 100));
      this.boostGain.gain.setTargetAtTime(gain, now, 0.03);
    }
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getEnergyLevel(): number {
    if (!this.analyser) return 0;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    let sum = 0;
    for (let i = 0; i < 32; i++) sum += data[i];
    return sum / (32 * 255);
  }
}

export const audioDsp = new AudioDspEngine();

/**
 * Exports a trimmed segment of an audio URL as a downloadable WAV Blob (Ringtone/Clip Cutter).
 */
export async function exportTrimmedWav(
  audioUrl: string,
  startSec: number,
  endSec: number
): Promise<Blob> {
  const res = await fetch(audioUrl);
  const arrayBuffer = await res.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const decoded = await ctx.decodeAudioData(arrayBuffer);
  await ctx.close();

  const sampleRate = decoded.sampleRate;
  const startFrame = Math.max(0, Math.floor(startSec * sampleRate));
  const endFrame = Math.min(decoded.length, Math.floor(endSec * sampleRate));
  const frameCount = Math.max(1, endFrame - startFrame);
  const channels = decoded.numberOfChannels;

  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frameCount * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < frameCount; i++) {
    for (let ch = 0; ch < channels; ch++) {
      const sample = Math.max(-1, Math.min(1, decoded.getChannelData(ch)[startFrame + i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: "audio/wav" });
}
