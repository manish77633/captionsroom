'use client';

import type { CustomFontMeta } from '../../../shared/editor';

const DB_NAME = 'captionroom-custom-fonts';
const STORE_NAME = 'fonts';
const loadedFamilies = new Set<string>();

type StoredFontRecord = CustomFontMeta & { bytes: ArrayBuffer };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function registerCustomFont(family: string, bytes: ArrayBuffer): Promise<void> {
  if (typeof FontFace === 'undefined' || loadedFamilies.has(family)) return;
  const face = new FontFace(family, bytes.slice(0));
  await face.load();
  document.fonts.add(face);
  loadedFamilies.add(family);
}

export async function saveCustomFont(meta: CustomFontMeta, bytes: ArrayBuffer): Promise<void> {
  await registerCustomFont(meta.family, bytes);
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ ...meta, bytes } satisfies StoredFontRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadCustomFontRecord(id: string): Promise<StoredFontRecord | undefined> {
  const db = await openDb();
  try {
    return await new Promise<StoredFontRecord | undefined>((resolve, reject) => {
      const req = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as StoredFontRecord | undefined);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function loadAllCustomFonts(): Promise<StoredFontRecord[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openDb();
  try {
    const records = await new Promise<StoredFontRecord[]>((resolve, reject) => {
      const req = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredFontRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    for (const record of records) {
      await registerCustomFont(record.family, record.bytes).catch(() => {});
    }
    return records;
  } finally {
    db.close();
  }
}

export async function removeCustomFont(id: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
