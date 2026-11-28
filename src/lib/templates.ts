import type { PageChannelProfile, SceneTemplate } from "./types";

export const DEFAULT_PAGE_PROFILES: PageChannelProfile[] = [
  {
    id: "page-wholesale",
    name: "เพจป้ายยาโกดังราคาส่ง",
    hashtags: "#ป้ายยาโกดัง #ของดีบอกต่อ #TikTokShopTH #ใช้จริงรีวิวจริง",
    tone: "กระชับ ตื่นเต้น คุ้มค่า",
    safeMode: "ad",
    defaultTemplateId: "wholesale-warehouse",
  },
  {
    id: "page-fashion-bikini",
    name: "เพจแฟชั่น & บิกินี่",
    hashtags: "#ชุดว่ายน้ำแฟชั่น #ชุดไปทะเล #BikiniReset #แต่งตัวไปทะเล",
    tone: "มั่นใจ อบอุ่น แก้ปัญหาสัดส่วน",
    safeMode: "organic",
    defaultTemplateId: "sunny-beach",
  },
  {
    id: "page-home-living",
    name: "เพจรีวิวของใช้ในบ้าน",
    hashtags: "#ของใช้ในบ้าน #บ้านมินิมอล #จัดบ้าน #ป้ายยาของใช้",
    tone: "เป็นกันเอง อบอุ่น พิสูจน์จริง",
    safeMode: "organic",
    defaultTemplateId: "cozy-home",
  },
  {
    id: "page-cute-pets",
    name: "เพจสัตว์เลี้ยงน่ารัก",
    hashtags: "#ขนมสุนัข #ทาสหมา #ลุงกับป้ากิ๊ฟช็อป #ของใช้สัตว์เลี้ยง",
    tone: "สนุก น่ารัก รักสัตว์",
    safeMode: "ad",
    defaultTemplateId: "cozy-home",
  },
];

export const SCENE_TEMPLATES: SceneTemplate[] = [
  {
    id: "wholesale-warehouse",
    name: "โกดังราคาส่ง",
    englishName: "Wholesale Warehouse",
    badge: "ป้ายกระดาษคราฟท์ 📦",
    description:
      "ฉากชั้นวางโกดังสีสันสดใส + ป้ายกระดาษคราฟท์บน–ล่าง + ซับ Kanit สีเหลือง–ขาวขอบดำหนา หยุดนิ้วสายช้อป",
    bgColors: ["#7c2d12", "#431407", "#18181b"],
    accentColor: "#FACC15",
    subtitleColor: "#FACC15",
    motionStyle: "jump-cut",
    kraftSigns: true,
    sampleLines: ["ของเข้าโกดังแล้ว!", "คุ้มกว่านี้ไม่มีอีก"],
  },
  {
    id: "sunny-beach",
    name: "ริมทะเลซัมเมอร์",
    englishName: "Sunny Beach & Resort",
    badge: "แสงแดดทะเล 🌊",
    description:
      "แสงแดดชายหาดเขตร้อน โบเก้น้ำทะเลสีเทอร์ควอยซ์และแสงโกลเด้นอาวร์ + ซับขาวคลีนเงานุ่ม (เหมาะกับแฟชั่น/บิกินี่)",
    bgColors: ["#0284c7", "#0ea5e9", "#f59e0b"],
    accentColor: "#38BDF8",
    subtitleColor: "#FFFFFF",
    motionStyle: "golden-glow",
    sampleLines: ["ใส่แล้วมั่นใจมาก", "ทรงสวยเก็บกระชับ"],
  },
  {
    id: "cozy-home",
    name: "บ้านมินิมอล & ห้องนั่งเล่น",
    englishName: "Cozy Home & Living",
    badge: "อบอุ่นมินิมอล 🏠",
    description:
      "แสงธรรมชาติริมหน้าต่าง โทนห้องนั่งเล่นและเคาน์เตอร์ครัวอบอุ่น + ซับไทยอ่านสบายตา + การ์ดสินค้าเด้ง",
    bgColors: ["#78350f", "#451a03", "#1c1917"],
    accentColor: "#FB923C",
    subtitleColor: "#FFEDD5",
    motionStyle: "cozy-pop",
    sampleLines: ["ไอเทมติดบ้าน!", "แก้ปัญหาจบในวิเดียว"],
  },
  {
    id: "chic-cafe",
    name: "คาเฟ่ & ไลฟ์สไตล์หรู",
    englishName: "Chic Cafe & Boutique",
    badge: "คาเฟ่ละมุน ☕",
    description:
      "ฉากคาเฟ่โทนแชมเปญ–พาสเทลพร้อมโบเก้ละมุน + ฟอนต์โมเดิร์นเรียบหรู + กล้องเลื่อนเข้าช้าๆ (Slow Push-in)",
    bgColors: ["#701a75", "#4a044e", "#18181b"],
    accentColor: "#F9A8D4",
    subtitleColor: "#FDF2F8",
    motionStyle: "slow-push",
    sampleLines: ["ฟีลลูกคุณมาก", "พกไปไหนก็ดูแพง"],
  },
  {
    id: "pro-studio",
    name: "สตูดิโอรีวิวตัวท็อป",
    englishName: "Pro Studio Spotlight",
    badge: "ไฟสตูดิโอ ⚡",
    description:
      "ไฟสตูดิโอคอนทราสต์จัดพร้อมแสงขอบนีออน + ซับคิเนติกสไตล์ CapCut + ซูมสลับจังหวะไว (Rapid Jump-Cut)",
    bgColors: ["#1e1b4b", "#0f172a", "#020617"],
    accentColor: "#22D3EE",
    subtitleColor: "#FFFFFF",
    motionStyle: "rapid-zoom",
    sampleLines: ["รีวิวแบบไม่อวย!", "เทสให้ดูคาตาเลย"],
  },
];

export const TIKTOK_SAFE_ZONES = {
  width: 1080,
  height: 1920,
  top: 288,
  bottomOrganic: 380,
  bottomAd: 672,
  left: 120,
  right: 192,
} as const;
