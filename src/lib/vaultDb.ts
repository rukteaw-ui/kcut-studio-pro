"use client";

import { DEFAULT_PAGE_PROFILES } from "./templates";
import type { PageChannelProfile, SavedModelAsset } from "./types";

const DB_NAME = "kcut_studio_pro_vault";
const DB_VERSION = 1;
const STORE_MODELS = "models";
const STORE_PAGES = "pages";

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MODELS)) {
        db.createObjectStore(STORE_MODELS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_PAGES)) {
        db.createObjectStore(STORE_PAGES, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listSavedModels(): Promise<SavedModelAsset[]> {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_MODELS, "readonly");
      const req = tx.objectStore(STORE_MODELS).getAll();
      req.onsuccess = () => {
        const items = (req.result as SavedModelAsset[]).sort((a, b) => b.createdAt - a.createdAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveModelToVault(file: File): Promise<SavedModelAsset> {
  const asset: SavedModelAsset = {
    id: `model_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    mimeType: file.type || "image/jpeg",
    blob: file,
    createdAt: Date.now(),
  };
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MODELS, "readwrite");
    tx.objectStore(STORE_MODELS).put(asset);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return asset;
}

export async function deleteModelFromVault(id: string): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MODELS, "readwrite");
    tx.objectStore(STORE_MODELS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listPageProfiles(): Promise<PageChannelProfile[]> {
  try {
    const db = await openVaultDb();
    const existing = await new Promise<PageChannelProfile[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PAGES, "readonly");
      const req = tx.objectStore(STORE_PAGES).getAll();
      req.onsuccess = () => resolve(req.result as PageChannelProfile[]);
      req.onerror = () => reject(req.error);
    });
    if (existing.length > 0) return existing;

    // Seed defaults once
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PAGES, "readwrite");
      const store = tx.objectStore(STORE_PAGES);
      DEFAULT_PAGE_PROFILES.forEach((p) => store.put(p));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return DEFAULT_PAGE_PROFILES;
  } catch {
    return DEFAULT_PAGE_PROFILES;
  }
}

export async function savePageProfile(profile: PageChannelProfile): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PAGES, "readwrite");
    tx.objectStore(STORE_PAGES).put(profile);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
