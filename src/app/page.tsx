"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ImagePlus,
  Layers,
  Mic,
  Plus,
  Radio,
  Share2,
  Sparkles,
  Square,
  Trash2,
  UserCheck,
  Wand2,
} from "lucide-react";
import { DEFAULT_PAGE_PROFILES, SCENE_TEMPLATES } from "@/lib/templates";
import {
  deleteModelFromVault,
  listPageProfiles,
  listSavedModels,
  saveModelToVault,
  savePageProfile,
} from "@/lib/vaultDb";
import { buildOfflineEdlFromScript, detectActiveSpeechOffline } from "@/lib/silenceCutter";
import { renderBatchTemplates } from "@/lib/studioEngine";
import type {
  BatchRenderOutput,
  PageChannelProfile,
  RenderProgress,
  SafeZoneMode,
  SavedModelAsset,
  TemplateId,
  VideoAnalysisEDL,
} from "@/lib/types";

interface ModelView extends SavedModelAsset {
  previewUrl: string;
}

const PRESET_SCRIPTS = [
  {
    label: "🐶 ทาสหมา / ขนมขัดฟัน",
    product: "ขนมขัดฟันน้องหมาสูตรธรรมชาติ",
    script:
      "หยุดดูก่อน! ทาสหมาต้องรู้จักสิ่งนี้\nลองให้ชิมจริงแล้วน้องชอบมาก ขัดฟันสะอาด\nกดดูรายละเอียดที่ตะกร้าได้เลยครับ",
  },
  {
    label: "📦 โกดังราคาส่ง",
    product: "สินค้าเกรดพรีเมียมราคาส่งตรง",
    script:
      "ของเข้าโกดังรอบใหม่แล้วทุกคน!\nรอบนี้มาไม่เยอะ ได้ราคาส่งตรงโรงงาน\nรีบกดดูที่ตะกร้าด้านล่างก่อนหมดสต็อก!",
  },
  {
    label: "🌊 บิกินี่ & แฟชั่น",
    product: "ชุดว่ายน้ำพลัสไซส์เก็บทรงพรีเมียม",
    script:
      "รุ่นนี้เก็บทรงดีมาก ใส่แล้วมั่นใจสุดๆ\nผ้าหนานุ่ม ยืดหยุ่น ไม่รั้ง ไม่บาง\nกดจิ้มตะกร้าซ้ายล่างได้เลยค่ะ",
  },
  {
    label: "🏠 ของใช้ในบ้าน",
    product: "ไอเทมลับของใช้ในบ้านมินิมอล",
    script:
      "ไอเทมลับที่ทุกบ้านต้องมีติดไว้!\nช่วยแก้ปัญหาได้ตรงจุด ประหยัดเวลามาก\nปักหมุดไว้ที่ตะกร้าเรียบร้อยครับ",
  },
];

export default function KcutStudioProPage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Page Profiles & Persistent IndexedDB Model Vault
  const [pages, setPages] = useState<PageChannelProfile[]>(DEFAULT_PAGE_PROFILES);
  const [activePageId, setActivePageId] = useState<string>(DEFAULT_PAGE_PROFILES[0].id);
  const [addingPage, setAddingPage] = useState<boolean>(false);
  const [newPageName, setNewPageName] = useState<string>("");

  const [savedModels, setSavedModels] = useState<ModelView[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);

  // Product & Audio / Script Inputs
  const [productFile, setProductFile] = useState<File | null>(null);
  const [productPreviewUrl, setProductPreviewUrl] = useState<string | null>(null);
  const [productName, setProductName] = useState<string>("ขนมขัดฟันน้องหมาสูตรธรรมชาติ");
  const [originalPrice, setOriginalPrice] = useState<string>("199");
  const [salePrice, setSalePrice] = useState<string>("89");
  const [hidePriceOnScreen, setHidePriceOnScreen] = useState<boolean>(true);

  const [voiceoverFile, setVoiceoverFile] = useState<File | null>(null);
  const [scriptText, setScriptText] = useState<string>(
    "หยุดดูก่อน! ทาสหมาต้องรู้จักสิ่งนี้\nลองให้ชิมจริงแล้วน้องชอบมาก ขัดฟันสะอาด\nกดดูรายละเอียดที่ตะกร้าได้เลยครับ"
  );

  // Step 2: 5 Scene Templates (Multi-Template Batch Selection)
  const [selectedTemplates, setSelectedTemplates] = useState<TemplateId[]>(["wholesale-warehouse"]);
  const [safeMode, setSafeMode] = useState<SafeZoneMode>("ad");

  // Step 3: Auto-Run Engine & Batch Outputs
  const [processing, setProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<RenderProgress>({
    stage: 1,
    percent: 0,
    label: "พร้อมรันระบบอัตโนมัติ 100% บนมือถือ",
  });
  const [edl, setEdl] = useState<VideoAnalysisEDL | null>(null);
  const [outputs, setOutputs] = useState<BatchRenderOutput[]>([]);
  const [activeOutputIdx, setActiveOutputIdx] = useState<number>(0);
  const [showSafeOverlay, setShowSafeOverlay] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const modelInputRef = useRef<HTMLInputElement>(null);
  const productInputRef = useRef<HTMLInputElement>(null);
  const voiceInputRef = useRef<HTMLInputElement>(null);

  // Live Voice Recorder on Smartphone
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordSec, setRecordSec] = useState<number>(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);

  // Load IndexedDB Vault on mount
  useEffect(() => {
    (async () => {
      const [loadedPages, loadedModels] = await Promise.all([
        listPageProfiles(),
        listSavedModels(),
      ]);
      setPages(loadedPages);
      if (loadedPages[0]) {
        setActivePageId(loadedPages[0].id);
        setSafeMode(loadedPages[0].safeMode);
        setSelectedTemplates([loadedPages[0].defaultTemplateId]);
      }
      const views: ModelView[] = loadedModels.map((m) => ({
        ...m,
        previewUrl: URL.createObjectURL(m.blob),
      }));
      setSavedModels(views);
      if (views[0]) setSelectedModelId(views[0].id);
    })();
  }, []);

  const activePage = useMemo(
    () => pages.find((p) => p.id === activePageId) || pages[0],
    [pages, activePageId]
  );

  const selectedModel = useMemo(
    () => savedModels.find((m) => m.id === selectedModelId) || null,
    [savedModels, selectedModelId]
  );

  const handleSelectPage = (page: PageChannelProfile) => {
    setActivePageId(page.id);
    setSafeMode(page.safeMode);
    setSelectedTemplates([page.defaultTemplateId]);
  };

  const handleCreatePage = async () => {
    const clean = newPageName.trim();
    if (!clean) return;
    const profile: PageChannelProfile = {
      id: `page_${Date.now()}`,
      name: clean,
      hashtags: `#${clean.replace(/\s+/g, "")} #TikTokShopTH #รีวิวของดี`,
      tone: "เป็นกันเอง ปิดการขายไว",
      safeMode: "organic",
      defaultTemplateId: "pro-studio",
    };
    await savePageProfile(profile);
    setPages((prev) => [...prev, profile]);
    handleSelectPage(profile);
    setNewPageName("");
    setAddingPage(false);
  };

  const handleModelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const saved = await saveModelToVault(file);
    const view: ModelView = { ...saved, previewUrl: URL.createObjectURL(saved.blob) };
    setSavedModels((prev) => [view, ...prev]);
    setSelectedModelId(view.id);
    if (modelInputRef.current) modelInputRef.current.value = "";
  };

  const handleDeleteModel = async (id: string) => {
    await deleteModelFromVault(id);
    setSavedModels((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((m) => m.id !== id);
      if (selectedModelId === id) setSelectedModelId(next[0]?.id || null);
      return next;
    });
  };

  const handleProductUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (productPreviewUrl) URL.revokeObjectURL(productPreviewUrl);
    setProductFile(file);
    setProductPreviewUrl(URL.createObjectURL(file));
  };

  const toggleTemplate = (id: TemplateId) => {
    setSelectedTemplates((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mimeType =
        typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (recordTimerRef.current) clearInterval(recordTimerRef.current);
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const file = new File([blob], `voice_${Date.now()}.webm`, { type: mimeType });
        setVoiceoverFile(file);
        if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
        setAudioPreviewUrl(URL.createObjectURL(blob));
        setIsRecording(false);
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordSec(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSec((prev) => {
          if (prev >= 29) {
            stopRecording();
            return 30;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      alert("กรุณาอนุญาตให้เข้าถึงไมโครโฟนเพื่ออัดเสียงพากย์สดค่ะ");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
  };

  const handleClearVoice = () => {
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioPreviewUrl(null);
    setVoiceoverFile(null);
    if (voiceInputRef.current) voiceInputRef.current.value = "";
  };

  // Step 3: One-Tap Auto-Run (KCut <-35dB + Concat + CapCut Batch Render)
  const runAutoEngine = async () => {
    setStep(3);
    setProcessing(true);
    setErrorMsg(null);
    outputs.forEach((o) => URL.revokeObjectURL(o.url));
    setOutputs([]);
    setActiveOutputIdx(0);

    try {
      setProgress({
        stage: 1,
        percent: 12,
        label: "1. KCut กำลังสแกนคลื่นเสียง (<-35dB) ตัดช่วงเงียบและคำพูดผิด...",
      });

      const audioSource =
        voiceoverFile ||
        (selectedModel?.mimeType.startsWith("video/")
          ? new File([selectedModel.blob], selectedModel.name, { type: selectedModel.mimeType })
          : productFile?.type.startsWith("video/")
            ? productFile
            : null);

      let finalEdl: VideoAnalysisEDL | null = null;

      if (audioSource) {
        // Offline Web Audio API <-35dB silence cutting (100% zero-credit on smartphone)
        try {
          const spans = await detectActiveSpeechOffline(audioSource);
          finalEdl = buildOfflineEdlFromScript(scriptText, productName, activePage.hashtags, spans);
        } catch {
          finalEdl = buildOfflineEdlFromScript(scriptText, productName, activePage.hashtags);
        }
      } else {
        finalEdl = buildOfflineEdlFromScript(scriptText, productName, activePage.hashtags);
      }

      setEdl(finalEdl);

      const batchResults = await renderBatchTemplates({
        templateIds: selectedTemplates,
        modelBlob: selectedModel?.blob || null,
        modelMimeType: selectedModel?.mimeType || "",
        productFile,
        voiceoverFile,
        edl: finalEdl,
        safeMode,
        productName,
        originalPrice,
        salePrice,
        hidePriceOnScreen,
        onProgress: (p) => setProgress(p),
      });

      setOutputs(batchResults);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดระหว่างเรนเดอร์บนเบราว์เซอร์");
    } finally {
      setProcessing(false);
    }
  };

  const activeOutput = outputs[activeOutputIdx] || null;

  const handleDownload = (item: BatchRenderOutput) => {
    const a = document.createElement("a");
    a.href = item.url;
    a.download = item.filename;
    a.click();
  };

  const handleNativeShare = async (item: BatchRenderOutput) => {
    const file = new File([item.blob], item.filename, { type: "video/mp4" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `${productName} (${item.templateName})`,
        text: edl?.seoCaption || productName,
        files: [file],
      });
    } else {
      handleDownload(item);
    }
  };

  const handleCopyCaption = async () => {
    if (!edl?.seoCaption) return;
    await navigator.clipboard.writeText(edl.seoCaption);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <>
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-zinc-950/95 backdrop-blur border-b border-zinc-800 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-yellow-400 to-orange-500 text-zinc-950 font-kanit font-black text-lg flex items-center justify-center shadow">
            K
          </div>
          <div>
            <h1 className="font-kanit font-bold text-sm leading-tight">KCUT STUDIO PRO</h1>
            <p className="text-[11px] text-zinc-400">5 เทมเพลต • Model Vault • Zero-Credit</p>
          </div>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          Offline Ready
        </span>
      </header>

      <main className="flex-1 px-4 py-4 pb-32 space-y-4">
        {/* ==================== STEP 1: PAGE SELECTOR & MODEL VAULT ==================== */}
        {step === 1 && (
          <section className="space-y-4">
            {/* Page Channel Quick Switcher Chips */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="font-kanit font-bold text-base">1. เลือกเพจเป้าหมาย</h2>
                <button
                  type="button"
                  onClick={() => setAddingPage((v) => !v)}
                  className="text-xs font-bold text-yellow-400 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> เพิ่มเพจ
                </button>
              </div>

              {addingPage && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newPageName}
                    onChange={(e) => setNewPageName(e.target.value)}
                    placeholder="ชื่อเพจใหม่..."
                    className="flex-1 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleCreatePage}
                    className="px-3 py-2 rounded-xl bg-yellow-400 text-zinc-950 text-xs font-bold"
                  >
                    บันทึก
                  </button>
                </div>
              )}

              <div className="flex gap-2 overflow-x-auto pb-1">
                {pages.map((p) => {
                  const active = p.id === activePageId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPage(p)}
                      className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold border transition ${
                        active
                          ? "bg-yellow-400 text-zinc-950 border-yellow-400"
                          : "bg-zinc-900 text-zinc-300 border-zinc-800"
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-zinc-400 truncate">
                แฮชแท็กอัตโนมัติ: {activePage.hashtags}
              </p>
            </div>

            {/* Persistent Model Vault (IndexedDB) */}
            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-yellow-400" />
                  คลังนางแบบประจำเครื่อง (Model Vault)
                </span>
                <span className="text-[11px] text-zinc-400">{savedModels.length} คนในเครื่อง</span>
              </div>

              <input
                ref={modelInputRef}
                type="file"
                accept="image/*,video/mp4,video/quicktime"
                onChange={handleModelUpload}
                className="hidden"
              />

              <div className="flex gap-2.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => modelInputRef.current?.click()}
                  className="w-20 h-24 shrink-0 rounded-xl border-2 border-dashed border-zinc-700 bg-zinc-950 flex flex-col items-center justify-center gap-1 text-zinc-400 hover:border-yellow-400 hover:text-yellow-400"
                >
                  <Plus className="w-5 h-5" />
                  <span className="text-[10px] font-bold">เพิ่มนางแบบ</span>
                </button>

                {savedModels.map((m) => {
                  const active = m.id === selectedModelId;
                  return (
                    <div
                      key={m.id}
                      onClick={() => setSelectedModelId(m.id)}
                      className={`relative w-20 h-24 shrink-0 rounded-xl overflow-hidden border-2 cursor-pointer ${
                        active ? "border-yellow-400 ring-2 ring-yellow-400/30" : "border-zinc-700"
                      }`}
                    >
                      {m.mimeType.startsWith("video/") ? (
                        <video src={m.previewUrl} muted className="w-full h-full object-cover" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.previewUrl} alt={m.name} className="w-full h-full object-cover" />
                      )}
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          handleDeleteModel(m.id);
                        }}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-zinc-400">
                บันทึกถาวรใน IndexedDB บน Vivo X200 Pro — แตะเลือกซ้ำใน 1 คลิกไม่ต้องอัปโหลดใหม่
              </p>
            </div>

            {/* Product Upload & Quick Inputs */}
            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <ImagePlus className="w-4 h-4 text-yellow-400" />
                รูปสินค้า / คลิปสินค้าจริง
              </span>

              <input
                ref={productInputRef}
                type="file"
                accept="image/*,video/mp4,video/quicktime"
                onChange={handleProductUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => productInputRef.current?.click()}
                className="w-full rounded-xl border-2 border-dashed border-zinc-700 bg-zinc-950 p-3.5 flex items-center gap-3 text-left hover:border-yellow-400"
              >
                {productPreviewUrl ? (
                  productFile?.type.startsWith("video/") ? (
                    <video src={productPreviewUrl} muted className="w-14 h-14 rounded-lg object-cover shrink-0" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={productPreviewUrl} alt="product" className="w-14 h-14 rounded-lg object-cover shrink-0" />
                  )
                ) : (
                  <div className="w-14 h-14 rounded-lg bg-zinc-900 flex items-center justify-center shrink-0">
                    <ImagePlus className="w-6 h-6 text-yellow-400" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">
                    {productFile ? productFile.name : "แตะอัปโหลดรูปสินค้าหรือคลิปสินค้าจริง"}
                  </p>
                  <p className="text-[11px] text-zinc-400">PNG / JPG / MP4 (เด้งโชว์อัตโนมัติในคลิป)</p>
                </div>
              </button>

              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="ชื่อสินค้า..."
                className="w-full px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-700 text-xs"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="ราคาปกติ"
                  className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs"
                />
                <input
                  type="text"
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                  placeholder="ราคาโปร"
                  className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs"
                />
              </div>

              <label className="flex items-center justify-between text-xs cursor-pointer pt-1">
                <span className="text-zinc-300 font-semibold">ซ่อนตัวเลขราคาบนจอ (Zero-Price TikTok Safe)</span>
                <input
                  type="checkbox"
                  checked={hidePriceOnScreen}
                  onChange={(e) => setHidePriceOnScreen(e.target.checked)}
                  className="w-4 h-4 accent-yellow-400"
                />
              </label>
            </div>

            {/* Optional Voiceover OR Quick 3-Line Thai Script */}
            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold flex items-center gap-1.5 text-zinc-200">
                  <Mic className="w-4 h-4 text-yellow-400" />
                  เสียงพากย์สด & สคริปต์ 3 บรรทัด (ตัดเงียบ &lt;-35dB)
                </span>
                <input
                  ref={voiceInputRef}
                  type="file"
                  accept="audio/*,video/mp4"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setVoiceoverFile(f);
                    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
                    setAudioPreviewUrl(f ? URL.createObjectURL(f) : null);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => voiceInputRef.current?.click()}
                  className="text-xs font-bold text-yellow-400 underline"
                >
                  {voiceoverFile ? "เปลี่ยนไฟล์" : "อัปโหลดไฟล์"}
                </button>
              </div>

              {/* Live Record Button for Vivo X200 Pro */}
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-600/20 text-red-400 hover:bg-red-600/30 border border-red-500/40 text-xs font-bold transition"
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                    แตะเพื่ออัดเสียงสด (Vivo X200 Pro Mic)
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-red-400">
                      <Radio className="w-4 h-4 animate-spin text-red-500" />
                      กำลังบันทึก... {String(Math.floor(recordSec / 60)).padStart(2, "0")}:{String(recordSec % 60).padStart(2, "0")} / 00:30
                    </span>
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold shadow"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      หยุดบันทึก
                    </button>
                  </div>
                )}
                {voiceoverFile && (
                  <button
                    type="button"
                    onClick={handleClearVoice}
                    className="text-[11px] text-zinc-400 hover:text-red-400 underline"
                  >
                    ลบเสียง
                  </button>
                )}
              </div>

              {/* Audio preview playback */}
              {audioPreviewUrl && (
                <div className="p-2.5 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-emerald-400 font-semibold">
                    <span>🎙️ {voiceoverFile?.name || "เสียงพากย์สด"} (พร้อมตัดเงียบ &lt;-35dB)</span>
                  </div>
                  <audio src={audioPreviewUrl} controls className="w-full h-8" />
                </div>
              )}

              {/* 1-Tap Quick Thai Script Presets */}
              <div className="space-y-1.5">
                <span className="text-[11px] text-zinc-400 font-medium">ชุดสคริปต์ด่วน 1-Tap (Hook + Value + CTA):</span>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_SCRIPTS.map((ps) => (
                    <button
                      key={ps.label}
                      type="button"
                      onClick={() => {
                        setScriptText(ps.script);
                        setProductName(ps.product);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-zinc-800/80 hover:bg-yellow-400/20 text-[11px] font-semibold text-zinc-300 hover:text-yellow-300 border border-zinc-700 transition"
                    >
                      {ps.label}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={3}
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                placeholder="บรรทัด 1: Hook&#10;บรรทัด 2: Value / พิสูจน์จริง&#10;บรรทัด 3: CTA ตะกร้า"
                className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs leading-relaxed"
              />
            </div>
          </section>
        )}

        {/* ==================== STEP 2: 5 SCENE & STYLE TEMPLATES (BATCH READY) ==================== */}
        {step === 2 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-kanit font-bold text-base">2. เลือกเทมเพลตฉาก (เลือกหลายอันได้)</h2>
                <p className="text-xs text-zinc-400">
                  เลือกได้ 1–5 เทมเพลตพร้อมกันเพื่อเจนคลิปหลายเวอร์ชันในคลิกเดียว
                </p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-yellow-400/20 text-yellow-300">
                เลือก {selectedTemplates.length}
              </span>
            </div>

            <div className="space-y-3">
              {SCENE_TEMPLATES.map((tpl) => {
                const checked = selectedTemplates.includes(tpl.id);
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => toggleTemplate(tpl.id)}
                    className={`w-full text-left rounded-2xl border-2 overflow-hidden flex transition active:scale-[0.99] ${
                      checked ? "border-yellow-400 bg-zinc-900" : "border-zinc-800 bg-zinc-900/50"
                    }`}
                  >
                    <div
                      className="w-24 shrink-0 p-2 flex flex-col justify-between"
                      style={{
                        background: `linear-gradient(160deg, ${tpl.bgColors[0]}, ${tpl.bgColors[1]}, ${tpl.bgColors[2]})`,
                      }}
                    >
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/60 text-white self-start">
                        {tpl.badge}
                      </span>
                      <p
                        className="font-kanit font-black text-[11px] text-center leading-tight thai-stroke"
                        style={{ color: tpl.subtitleColor }}
                      >
                        {tpl.sampleLines[0]}
                      </p>
                      <span className="text-[9px] text-center text-zinc-200 opacity-80">9:16</span>
                    </div>

                    <div className="p-3 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-kanit font-bold text-sm">{tpl.name}</p>
                          <p className="text-[11px] font-semibold text-yellow-400">{tpl.englishName}</p>
                        </div>
                        {checked && <CheckCircle2 className="w-5 h-5 text-yellow-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-zinc-400 leading-relaxed">{tpl.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Safe Zone Toggle */}
            <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
              <p className="text-xs font-bold">ระยะปลอดภัยขอบล่าง TikTok (9:16 1080×1920)</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSafeMode("organic")}
                  className={`py-2 rounded-xl border text-xs font-bold ${
                    safeMode === "organic"
                      ? "border-yellow-400 bg-yellow-400/15 text-yellow-300"
                      : "border-zinc-700 bg-zinc-950 text-zinc-400"
                  }`}
                >
                  โพสต์ปกติ (380px)
                </button>
                <button
                  type="button"
                  onClick={() => setSafeMode("ad")}
                  className={`py-2 rounded-xl border text-xs font-bold ${
                    safeMode === "ad"
                      ? "border-yellow-400 bg-yellow-400/15 text-yellow-300"
                      : "border-zinc-700 bg-zinc-950 text-zinc-400"
                  }`}
                >
                  ยิงแอด GMV Max (672px)
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ==================== STEP 3: ONE-TAP AUTO-RUN & NATIVE ANDROID SHARE ==================== */}
        {step === 3 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-kanit font-bold text-base">3. ผลลัพธ์ MP4 พร้อมโพสต์</h2>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-yellow-400/20 text-yellow-300">
                {processing ? `${progress.percent}%` : `${outputs.length} คลิปสำเร็จ`}
              </span>
            </div>

            {/* Progress Card */}
            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="truncate pr-2">{progress.label}</span>
                <span className="font-mono text-yellow-400">{progress.percent}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-zinc-950 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-yellow-400 to-orange-500 transition-all duration-300"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              {edl && (
                <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-1">
                  <span>โหมด: {edl.mode}</span>
                  <span className="text-emerald-400 font-bold">
                    ตัดเงียบ -{edl.removedSilenceSec} วิ • สุทธิ {edl.trimmedDurationSec} วิ
                  </span>
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-200 space-y-2">
                <p>⚠️ {errorMsg}</p>
                <button
                  type="button"
                  onClick={runAutoEngine}
                  className="px-3 py-1.5 rounded-lg bg-red-500 text-white font-bold"
                >
                  ลองรันใหม่
                </button>
              </div>
            )}

            {/* Batch Variation Switcher */}
            {outputs.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {outputs.map((o, idx) => (
                  <button
                    key={o.templateId}
                    type="button"
                    onClick={() => setActiveOutputIdx(idx)}
                    className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                      idx === activeOutputIdx
                        ? "bg-yellow-400 text-zinc-950 border-yellow-400"
                        : "bg-zinc-900 text-zinc-300 border-zinc-800"
                    }`}
                  >
                    คลิป {idx + 1}: {o.templateName}
                  </button>
                ))}
              </div>
            )}

            {/* 9:16 Video Preview Player */}
            {activeOutput && (
              <div className="space-y-3">
                <div className="relative mx-auto w-full max-w-[300px] aspect-[9/16] rounded-3xl overflow-hidden bg-black border-2 border-zinc-800 shadow-2xl">
                  <video
                    key={activeOutput.url}
                    src={activeOutput.url}
                    controls
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  {showSafeOverlay && (
                    <div className="pointer-events-none absolute inset-0">
                      <div
                        className="absolute border-2 border-dashed border-sky-400/80 rounded-lg"
                        style={{
                          top: "15%",
                          bottom: safeMode === "ad" ? "35%" : "19.8%",
                          left: "11.1%",
                          right: "17.8%",
                        }}
                      />
                    </div>
                  )}
                </div>

                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowSafeOverlay((v) => !v)}
                    className="text-xs font-bold px-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-700"
                  >
                    {showSafeOverlay ? "📐 ซ่อนเส้น Safe Zone" : "📐 แสดงเส้น Safe Zone"}
                  </button>
                </div>

                {/* Download MP4 + Native Android Share */}
                <div className="grid grid-cols-1 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDownload(activeOutput)}
                    className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-yellow-400 to-orange-500 text-zinc-950 font-kanit font-black text-sm flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <Download className="w-5 h-5" />
                    บันทึกลงมือถือ (Download MP4)
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleNativeShare(activeOutput)}
                      className="py-3 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95"
                    >
                      <Share2 className="w-4 h-4 text-yellow-400" />
                      แชร์ขึ้น TikTok ทันที
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyCaption}
                      className="py-3 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95"
                    >
                      <Copy className="w-4 h-4 text-yellow-400" />
                      {copied ? "✅ ก๊อปแล้ว!" : "ก๊อปแคปชัน SEO"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Bottom Sticky Action & Navigation Bar */}
      <footer className="sticky bottom-0 z-30 bg-zinc-950/95 backdrop-blur border-t border-zinc-800 px-4 pt-3 safe-pb space-y-2.5">
        {step < 3 && (
          <div className="flex gap-2">
            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-bold flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" /> กลับ
              </button>
            )}
            <button
              type="button"
              onClick={() => (step === 1 ? setStep(2) : runAutoEngine())}
              className="flex-1 py-3 px-4 rounded-xl bg-yellow-400 text-zinc-950 font-kanit font-bold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98]"
            >
              {step === 1 ? (
                <>
                  ถัดไป: เลือก 5 เทมเพลตฉาก <ChevronRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  รันอัตโนมัติ ({selectedTemplates.length} เทมเพลต)
                </>
              )}
            </button>
          </div>
        )}

        <nav className="grid grid-cols-3 gap-1 pt-1 border-t border-zinc-900">
          {[
            { n: 1 as const, label: "1. เพจ/คลัง", icon: UserCheck },
            { n: 2 as const, label: "2. 5 เทมเพลต", icon: Layers },
            { n: 3 as const, label: "3. เรนเดอร์", icon: Sparkles },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = step === tab.n;
            return (
              <button
                key={tab.n}
                type="button"
                onClick={() => setStep(tab.n)}
                className={`py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-[11px] font-bold ${
                  active ? "text-yellow-400 bg-yellow-400/10" : "text-zinc-500"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </footer>
    </>
  );
}
