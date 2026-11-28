"use client";

import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import { SCENE_TEMPLATES, TIKTOK_SAFE_ZONES } from "./templates";
import type {
  BatchRenderOutput,
  RenderProgress,
  SafeZoneMode,
  SceneTemplate,
  TemplateId,
  VideoAnalysisEDL,
} from "./types";

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoaded = false;

async function getStudioFFmpeg(onProgress?: (p: number) => void): Promise<FFmpeg> {
  if (!ffmpegInstance) {
    ffmpegInstance = new FFmpeg();
  }
  if (!ffmpegLoaded) {
    ffmpegInstance.on("progress", ({ progress }) => {
      if (onProgress) onProgress(Math.min(1, Math.max(0, progress)));
    });

    const canMultiThread = typeof window !== "undefined" && window.crossOriginIsolated;
    if (canMultiThread) {
      try {
        const mtBase = "https://unpkg.com/@ffmpeg/core-mt@0.12.6/dist/umd";
        await ffmpegInstance.load({
          coreURL: await toBlobURL(`${mtBase}/ffmpeg-core.js`, "text/javascript"),
          wasmURL: await toBlobURL(`${mtBase}/ffmpeg-core.wasm`, "application/wasm"),
          workerURL: await toBlobURL(`${mtBase}/ffmpeg-core.worker.js`, "text/javascript"),
        });
        ffmpegLoaded = true;
        return ffmpegInstance;
      } catch {
        // Graceful fallback to single-threaded core on mobile browsers without COOP/COEP
      }
    }

    const stBase = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd";
    await ffmpegInstance.load({
      coreURL: await toBlobURL(`${stBase}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(`${stBase}/ffmpeg-core.wasm`, "application/wasm"),
    });
    ffmpegLoaded = true;
  }
  return ffmpegInstance;
}

/** Synthesize a crisp 180ms Pop SFX WAV in memory (zero external audio dependencies). */
function createPopSfxWav(): Uint8Array {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * 0.18);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const freq = 520 + 680 * Math.exp(-t * 28);
    const env = Math.exp(-t * 22);
    const sample = Math.sin(2 * Math.PI * freq * t) * env * 0.45;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }
  return new Uint8Array(buffer);
}

/** Draw rich procedural 1080x1920 background + Model + Product Pop-up + Kanit Thai Subtitles. */
async function compositeScenePng(params: {
  template: SceneTemplate;
  lines: string[];
  safeMode: SafeZoneMode;
  modelBitmap: ImageBitmap | null;
  productBitmap: ImageBitmap | null;
  showProductPopup: boolean;
  productName: string;
  originalPrice: string;
  salePrice: string;
  hidePriceOnScreen: boolean;
  transparentBg: boolean;
}): Promise<Uint8Array> {
  const { width: W, height: H, top, bottomAd, bottomOrganic, left, right } = TIKTOK_SAFE_ZONES;
  const safeBottom = params.safeMode === "ad" ? bottomAd : bottomOrganic;
  const { template } = params;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, W, H);

  if (!params.transparentBg) {
    // 1. Scene Environment Backdrop
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, template.bgColors[0]);
    grad.addColorStop(0.55, template.bgColors[1]);
    grad.addColorStop(1, template.bgColors[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Template-specific lighting / bokeh atmosphere
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const bx = ((i * 211) % W) + 40;
      const by = ((i * 317) % (H * 0.7)) + 100;
      const br = 90 + (i % 3) * 70;
      const rad = ctx.createRadialGradient(bx, by, 10, bx, by, br);
      rad.addColorStop(0, template.accentColor + "33");
      rad.addColorStop(1, "transparent");
      ctx.fillStyle = rad;
      ctx.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    ctx.restore();

    // 2. Model / Presenter Photo Layer (centered cover-fit inside frame)
    if (params.modelBitmap) {
      const mb = params.modelBitmap;
      const scale = Math.max(W / mb.width, (H * 0.85) / mb.height);
      const dw = mb.width * scale;
      const dh = mb.height * scale;
      ctx.drawImage(mb, (W - dw) / 2, (H - dh) / 2, dw, dh);

      // Soft bottom vignette for readable Thai subtitles
      const vig = ctx.createLinearGradient(0, H * 0.5, 0, H);
      vig.addColorStop(0, "transparent");
      vig.addColorStop(1, "rgba(0,0,0,0.82)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, H * 0.5, W, H * 0.5);
    }
  }

  // 3. Top Header Badge (Wholesale Kraft Paper Sign or Clean Template Banner inside Top Safe Zone)
  ctx.save();
  const bannerW = W - left - right;
  if (template.kraftSigns) {
    ctx.fillStyle = "#D6B588";
    ctx.strokeStyle = "#78350F";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(left, top + 10, bannerW, 92, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#292524";
    ctx.font = "900 40px 'Kanit', 'Noto Sans Thai', system-ui, sans-serif";
    ctx.textAlign = "center";
    const headline =
      !params.hidePriceOnScreen && params.salePrice
        ? `${params.productName || "โกดังราคาส่ง"} • ${params.salePrice}`
        : `📦 ${params.productName || "ของเข้าโกดังแล้ว!"}`;
    ctx.fillText(headline.slice(0, 28), left + bannerW / 2, top + 70);
  } else {
    ctx.fillStyle = "rgba(9, 9, 11, 0.72)";
    ctx.strokeStyle = template.accentColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(left, top + 12, bannerW, 80, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 36px 'Kanit', 'Noto Sans Thai', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`✨ ${params.productName || template.name}`.slice(0, 28), left + bannerW / 2, top + 64);
  }
  ctx.restore();

  // 4. Product Pop-up Card inside Safe Area
  if (params.showProductPopup && params.productBitmap) {
    const cardSize = 310;
    const cardX = W - right - cardSize - 12;
    const cardY = top + 124;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 28;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardSize, cardSize, 36);
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(cardX + 12, cardY + 12, cardSize - 24, cardSize - 24, 26);
    ctx.clip();
    ctx.drawImage(params.productBitmap, cardX + 12, cardY + 12, cardSize - 24, cardSize - 24);
    ctx.restore();
  }

  // 5. Kinetic Thai Kanit Bold Subtitles strictly inside Safe Zone (Zero Floating Vowels)
  if (params.lines.length > 0) {
    const centerX = left + bannerW / 2;
    const baseY = H - safeBottom - 64;
    ctx.save();
    ctx.font = "900 72px 'Kanit', 'Noto Sans Thai', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = 16;
    ctx.strokeStyle = "#000000";

    params.lines.forEach((line, idx) => {
      const y = baseY - (params.lines.length - 1 - idx) * 92;
      ctx.strokeText(line, centerX, y);
      ctx.fillStyle = idx === 0 ? template.subtitleColor : "#FFFFFF";
      ctx.fillText(line, centerX, y);
    });
    ctx.restore();
  }

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Canvas PNG failed"))), "image/png")
  );
  return new Uint8Array(await blob.arrayBuffer());
}

export interface StudioBatchOptions {
  templateIds: TemplateId[];
  modelBlob: Blob | null;
  modelMimeType: string;
  productFile: File | null;
  voiceoverFile: File | null;
  edl: VideoAnalysisEDL;
  safeMode: SafeZoneMode;
  productName: string;
  originalPrice: string;
  salePrice: string;
  hidePriceOnScreen: boolean;
  onProgress: (info: RenderProgress) => void;
}

/**
 * KCut + Concat + CapCut One-Tap Auto-Run Batch Engine (100% Local Zero-Credit).
 * Renders 1080x1920 H.264 MP4 variations for every selected template in one pass.
 */
export async function renderBatchTemplates(options: StudioBatchOptions): Promise<BatchRenderOutput[]> {
  const {
    templateIds,
    modelBlob,
    modelMimeType,
    productFile,
    voiceoverFile,
    edl,
    safeMode,
    productName,
    originalPrice,
    salePrice,
    hidePriceOnScreen,
    onProgress,
  } = options;

  onProgress({ stage: 2, percent: 25, label: "กำลังโหลดเอนจิน FFmpeg Multi-Thread บนมือถือ..." });
  const ffmpeg = await getStudioFFmpeg();

  const isModelVideo = Boolean(modelBlob && modelMimeType.startsWith("video/"));
  const isProductVideo = Boolean(productFile && productFile.type.startsWith("video/"));
  const sourceVideoBlob = isModelVideo ? modelBlob : isProductVideo ? productFile : null;

  if (sourceVideoBlob) {
    await ffmpeg.writeFile("source.mp4", await fetchFile(sourceVideoBlob));
  }
  if (voiceoverFile) {
    await ffmpeg.writeFile("voice.audio", await fetchFile(voiceoverFile));
  }
  await ffmpeg.writeFile("pop.wav", createPopSfxWav());

  const modelBitmap =
    modelBlob && !isModelVideo ? await createImageBitmap(modelBlob) : null;
  const productBitmap =
    productFile && !isProductVideo ? await createImageBitmap(productFile) : null;

  const outputs: BatchRenderOutput[] = [];
  const totalTemplates = Math.max(1, templateIds.length);

  for (let tIdx = 0; tIdx < templateIds.length; tIdx++) {
    const tid = templateIds[tIdx];
    const template = SCENE_TEMPLATES.find((t) => t.id === tid) || SCENE_TEMPLATES[0];

    onProgress({
      stage: 3,
      percent: Math.round(35 + (tIdx / totalTemplates) * 45),
      label: `กำลังประกอบเทมเพลต ${tIdx + 1}/${totalTemplates}: ${template.name}...`,
    });

    const concatLines: string[] = [];

    for (let i = 0; i < edl.segments.length; i++) {
      const seg = edl.segments[i];
      const dur = Math.max(0.5, Number((seg.end - seg.start).toFixed(3)));
      const pngName = `t${tIdx}_s${i}.png`;
      const segMp4 = `t${tIdx}_s${i}.mp4`;

      const overlayPng = await compositeScenePng({
        template,
        lines: seg.lines,
        safeMode,
        modelBitmap,
        productBitmap,
        showProductPopup: seg.showProductPopup,
        productName,
        originalPrice,
        salePrice,
        hidePriceOnScreen,
        transparentBg: Boolean(sourceVideoBlob),
      });
      await ffmpeg.writeFile(pngName, overlayPng);

      const scaleW = Math.round(1080 * seg.zoomScale);
      const scaleH = Math.round(1920 * seg.zoomScale);

      if (sourceVideoBlob) {
        const vf =
          `[0:v]scale=${scaleW}:${scaleH}:force_original_aspect_ratio=increase,` +
          `crop=1080:1920,fps=24,setsar=1[bg];[bg][1:v]overlay=0:0:format=auto[vout]`;
        await ffmpeg.exec([
          "-ss", String(seg.start),
          "-t", String(dur),
          "-i", "source.mp4",
          "-i", pngName,
          "-filter_complex", vf,
          "-map", "[vout]",
          "-map", "0:a?",
          "-c:v", "libx264",
          "-preset", "ultrafast",
          "-crf", "23",
          "-pix_fmt", "yuv420p",
          "-c:a", "aac",
          "-b:a", "128k",
          "-shortest",
          segMp4,
        ]);
      } else {
        // Scene-composited render using model/product layers + Pop SFX cue
        await ffmpeg.exec([
          "-loop", "1",
          "-t", String(dur),
          "-i", pngName,
          "-i", "pop.wav",
          "-vf", `scale=${scaleW}:${scaleH},crop=1080:1920,fps=24,setsar=1`,
          "-c:v", "libx264",
          "-preset", "ultrafast",
          "-crf", "23",
          "-pix_fmt", "yuv420p",
          "-c:a", "aac",
          "-b:a", "128k",
          "-shortest",
          segMp4,
        ]);
      }

      concatLines.push(`file '${segMp4}'`);
    }

    const concatName = `concat_${tIdx}.txt`;
    const stitchedName = `stitched_${tIdx}.mp4`;
    const finalName = `KCUT_PRO_${tid}_9x16.mp4`;
    await ffmpeg.writeFile(concatName, new TextEncoder().encode(concatLines.join("\n")));

    onProgress({
      stage: 4,
      percent: Math.round(80 + ((tIdx + 0.5) / totalTemplates) * 18),
      label: `กำลังรวมไฟล์ H.264 MP4 (${template.name})...`,
    });

    await ffmpeg.exec([
      "-f", "concat",
      "-safe", "0",
      "-i", concatName,
      "-c", "copy",
      "-movflags", "+faststart",
      stitchedName,
    ]);

    if (voiceoverFile) {
      await ffmpeg.exec([
        "-i", stitchedName,
        "-i", "voice.audio",
        "-map", "0:v:0",
        "-map", "1:a:0",
        "-c:v", "copy",
        "-c:a", "aac",
        "-b:a", "128k",
        "-shortest",
        "-movflags", "+faststart",
        finalName,
      ]);
    } else {
      await ffmpeg.exec(["-i", stitchedName, "-c", "copy", "-movflags", "+faststart", finalName]);
    }

    const bytes = (await ffmpeg.readFile(finalName)) as Uint8Array;
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: "video/mp4" });
    outputs.push({
      templateId: tid,
      templateName: template.name,
      blob,
      url: URL.createObjectURL(blob),
      filename: finalName,
      durationSec: edl.trimmedDurationSec,
    });
  }

  modelBitmap?.close();
  productBitmap?.close();
  onProgress({ stage: 4, percent: 100, label: `เรนเดอร์ครบ ${outputs.length} เทมเพลต พร้อมแชร์ลง TikTok!` });
  return outputs;
}
