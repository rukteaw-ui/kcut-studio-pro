"use client";

import type { EdlSegment, VideoAnalysisEDL } from "./types";

const SILENCE_DB_THRESHOLD = -35; // dBFS threshold requested by spec
const SILENCE_AMP_THRESHOLD = Math.pow(10, SILENCE_DB_THRESHOLD / 20); // ~0.01778

export interface ActiveSpeechSpan {
  start: number;
  end: number;
}

/**
 * 100% Offline Web Audio API Silence & Dead-Air Cutter (<-35dB threshold).
 * Analyzes raw MP3/WAV/MP4 audio waveform directly on the smartphone with zero API credits.
 */
export async function detectActiveSpeechOffline(
  audioOrVideoFile: File,
  minSilenceSec = 0.35,
  minSpeechSec = 0.45
): Promise<{ durationSec: number; spans: ActiveSpeechSpan[]; removedSilenceSec: number }> {
  const arrayBuffer = await audioOrVideoFile.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channelData = decoded.getChannelData(0);
    const sampleRate = decoded.sampleRate;
    const durationSec = decoded.duration;
    const windowSize = Math.max(1, Math.floor(sampleRate * 0.05)); // 50ms RMS windows

    const activeWindows: boolean[] = [];
    for (let i = 0; i < channelData.length; i += windowSize) {
      let sumSq = 0;
      const end = Math.min(channelData.length, i + windowSize);
      for (let j = i; j < end; j++) {
        sumSq += channelData[j] * channelData[j];
      }
      const rms = Math.sqrt(sumSq / (end - i));
      activeWindows.push(rms >= SILENCE_AMP_THRESHOLD);
    }

    const rawSpans: ActiveSpeechSpan[] = [];
    let inSpeech = false;
    let startIdx = 0;
    let silentRun = 0;
    const minSilentWindows = Math.ceil(minSilenceSec / 0.05);

    for (let i = 0; i < activeWindows.length; i++) {
      if (activeWindows[i]) {
        if (!inSpeech) {
          inSpeech = true;
          startIdx = i;
        }
        silentRun = 0;
      } else if (inSpeech) {
        silentRun++;
        if (silentRun >= minSilentWindows) {
          const endIdx = i - silentRun + 1;
          const start = Math.max(0, startIdx * 0.05 - 0.04);
          const end = Math.min(durationSec, endIdx * 0.05 + 0.06);
          if (end - start >= minSpeechSec) {
            rawSpans.push({ start: Number(start.toFixed(2)), end: Number(end.toFixed(2)) });
          }
          inSpeech = false;
          silentRun = 0;
        }
      }
    }

    if (inSpeech) {
      const start = Math.max(0, startIdx * 0.05 - 0.04);
      const end = Number(durationSec.toFixed(2));
      if (end - start >= minSpeechSec) {
        rawSpans.push({ start: Number(start.toFixed(2)), end });
      }
    }

    const spans = rawSpans.length > 0 ? rawSpans : [{ start: 0, end: Number(durationSec.toFixed(2)) }];
    const kept = spans.reduce((acc, s) => acc + (s.end - s.start), 0);
    const removedSilenceSec = Number(Math.max(0, durationSec - kept).toFixed(2));
    return { durationSec: Number(durationSec.toFixed(2)), spans, removedSilenceSec };
  } finally {
    await ctx.close();
  }
}

/**
 * Splits a 3-line Thai script (Hook / Value / CTA) cleanly into EDL segments
 * aligned either to offline Web Audio speech spans or crisp 3-second beats.
 */
export function buildOfflineEdlFromScript(
  scriptText: string,
  productName: string,
  hashtags: string,
  speechSpans?: { durationSec: number; spans: ActiveSpeechSpan[]; removedSilenceSec: number }
): VideoAnalysisEDL {
  const rawLines = scriptText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const fallbackLines = [
    `หยุดดูก่อน! ${productName || "ไอเทมเด็ด"}`,
    "เทสให้ดูคาตา ใช้งานง่ายมาก",
    "กดดูรายละเอียดที่ตะกร้าได้เลยครับ",
  ];
  const lines = rawLines.length > 0 ? rawLines : fallbackLines;

  let segments: EdlSegment[] = [];
  let originalDurationSec = lines.length * 3.0;
  let removedSilenceSec = 0;

  if (speechSpans && speechSpans.spans.length > 0) {
    originalDurationSec = speechSpans.durationSec;
    removedSilenceSec = speechSpans.removedSilenceSec;
    segments = speechSpans.spans.map((sp, i) => {
      const text = lines[i % lines.length];
      const half = Math.ceil(text.length / 2);
      const splitIdx = text.indexOf(" ", Math.max(4, half - 4));
      const wrapped = splitIdx > 0 ? [text.slice(0, splitIdx).trim(), text.slice(splitIdx).trim()] : [text];
      return {
        id: `SEG_${String(i + 1).padStart(2, "0")}`,
        start: sp.start,
        end: sp.end,
        text,
        lines: wrapped,
        zoomScale: i % 2 === 1 ? 1.08 : 1.0,
        showProductPopup: i >= 1 && i < speechSpans.spans.length - 1 || speechSpans.spans.length <= 2,
      };
    });
  } else {
    segments = lines.map((text, i) => {
      const start = Number((i * 3.0).toFixed(2));
      const end = Number(((i + 1) * 3.0).toFixed(2));
      const splitIdx = text.indexOf(" ", Math.max(4, Math.floor(text.length / 2) - 4));
      const wrapped = splitIdx > 0 ? [text.slice(0, splitIdx).trim(), text.slice(splitIdx).trim()] : [text];
      return {
        id: `SEG_${String(i + 1).padStart(2, "0")}`,
        start,
        end,
        text,
        lines: wrapped,
        zoomScale: i % 2 === 1 ? 1.08 : 1.0,
        showProductPopup: i === 1 || (lines.length === 1 && i === 0),
      };
    });
  }

  const trimmedDurationSec = Number(
    segments.reduce((sum, s) => sum + (s.end - s.start), 0).toFixed(2)
  );

  return {
    mode: speechSpans ? "webaudio-offline" : "script-auto",
    originalDurationSec,
    trimmedDurationSec,
    removedSilenceSec,
    segments,
    seoCaption: `${lines[0]} ✨ ${productName || ""} กดดูรายละเอียดเพิ่มเติมที่ตะกร้าได้เลยครับ ${hashtags}`.trim(),
  };
}
