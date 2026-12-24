"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { AssetType, HistoryItem, MediaKind, ToolId } from "../types";

export interface StoredUploadRecord {
  /** Stable slot key, e.g. "editor:images", "i2v:start", "bg-remover:fg" */
  slotKey: string;
  /** Unique item ID within the slot */
  id: string;
  /** Magic Hour uploaded filePath or HTTPS URL */
  path: string;
  /** Original filename or label */
  name: string;
  /** Asset category */
  type: AssetType;
  /** Original file size in bytes */
  sizeBytes?: number;
  /** Raw Blob for local persistence across page refreshes (images, audio, small videos) */
  blob?: Blob;
  /** Direct remote HTTPS URL (when uploaded via URL mode or handoff) */
  remoteUrl?: string;
  /** MIME type of stored blob */
  mimeType?: string;
  /** Display ordering index */
  order: number;
  updatedAt: string;
}

export interface TextHistoryRecord {
  id: string;
  prompt: string;
  systemPrompt?: string;
  response: string;
  model: string;
  createdAt: string;
}

export interface UncensoredChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

export interface UncensoredConversation {
  id: string;
  title: string;
  messages: UncensoredChatMessage[];
  systemPrompt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UncensoredPreferences {
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  sidebarCollapsed: boolean;
}

interface MagicCanvasDB extends DBSchema {
  generations: {
    key: string;
    value: HistoryItem;
    indexes: {
      "by-createdAt": string;
      "by-kind": MediaKind;
      "by-tool": ToolId;
    };
  };
  uploads: {
    key: string;
    value: StoredUploadRecord;
    indexes: {
      "by-slotKey": string;
    };
  };
  textGenerations: {
    key: string;
    value: TextHistoryRecord;
    indexes: {
      "by-createdAt": string;
    };
  };
  uncensoredConversations: {
    key: string;
    value: UncensoredConversation;
    indexes: {
      "by-updatedAt": string;
    };
  };
}

const DB_NAME = "magiccanvas-ai-studio";
const DB_VERSION = 3;
const STORE_NAME = "generations";
const UPLOADS_STORE = "uploads";
const TEXT_STORE = "textGenerations";
const UNCENSORED_STORE = "uncensoredConversations";

let dbPromise: Promise<IDBPDatabase<MagicCanvasDB>> | null = null;

function getDb(): Promise<IDBPDatabase<MagicCanvasDB>> | null {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return null;
  }
  if (!dbPromise) {
    dbPromise = openDB<MagicCanvasDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("by-createdAt", "createdAt");
          store.createIndex("by-kind", "kind");
          store.createIndex("by-tool", "tool");
        }
        if (!db.objectStoreNames.contains(UPLOADS_STORE)) {
          const uploads = db.createObjectStore(UPLOADS_STORE, {
            keyPath: "id",
          });
          uploads.createIndex("by-slotKey", "slotKey");
        }
        if (!db.objectStoreNames.contains(TEXT_STORE)) {
          const textStore = db.createObjectStore(TEXT_STORE, {
            keyPath: "id",
          });
          textStore.createIndex("by-createdAt", "createdAt");
        }
        if (!db.objectStoreNames.contains(UNCENSORED_STORE)) {
          const uncensoredStore = db.createObjectStore(UNCENSORED_STORE, {
            keyPath: "id",
          });
          uncensoredStore.createIndex("by-updatedAt", "updatedAt");
        }
      },
    });
  }
  return dbPromise;
}

// ── Generation History (Regular Images & Videos) ────────────────
export async function saveHistoryItem(item: HistoryItem): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.put(STORE_NAME, item);
  window.dispatchEvent(new CustomEvent("magiccanvas:history-updated"));
}

export async function getAllHistoryItems(): Promise<HistoryItem[]> {
  const db = await getDb();
  if (!db) return [];
  const items = await db.getAll(STORE_NAME);
  return items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function getHistoryItem(id: string): Promise<HistoryItem | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  return db.get(STORE_NAME, id);
}

export async function deleteHistoryItem(id: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete(STORE_NAME, id);
  window.dispatchEvent(new CustomEvent("magiccanvas:history-updated"));
}

export async function clearAllHistory(): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.clear(STORE_NAME);
  window.dispatchEvent(new CustomEvent("magiccanvas:history-updated"));
}

export async function getHistoryCount(): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  return db.count(STORE_NAME);
}

// ── Persisted Uploads (survive page refreshes!) ─────────────────
const MAX_PERSISTED_BLOB_BYTES = 25 * 1024 * 1024; // 25 MB per file in IndexedDB

export async function saveUploadRecord(record: StoredUploadRecord): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const safeRecord: StoredUploadRecord =
    record.blob && record.blob.size > MAX_PERSISTED_BLOB_BYTES
      ? { ...record, blob: undefined }
      : record;
  await db.put(UPLOADS_STORE, safeRecord);
}

export async function getUploadsBySlot(
  slotKey: string
): Promise<StoredUploadRecord[]> {
  const db = await getDb();
  if (!db) return [];
  const records = await db.getAllFromIndex(UPLOADS_STORE, "by-slotKey", slotKey);
  return records.sort((a, b) => a.order - b.order);
}

export async function replaceUploadsForSlot(
  slotKey: string,
  records: StoredUploadRecord[]
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const tx = db.transaction(UPLOADS_STORE, "readwrite");
  const index = tx.store.index("by-slotKey");
  let cursor = await index.openCursor(slotKey);
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  for (const record of records) {
    const safeRecord: StoredUploadRecord =
      record.blob && record.blob.size > MAX_PERSISTED_BLOB_BYTES
        ? { ...record, blob: undefined }
        : record;
    await tx.store.put(safeRecord);
  }
  await tx.done;
}

export async function deleteUploadRecord(id: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete(UPLOADS_STORE, id);
}

export async function clearUploadsForSlot(slotKey: string): Promise<void> {
  await replaceUploadsForSlot(slotKey, []);
}

// ── Regular Text-to-Text History (isolated from Uncensored) ─────
export async function saveTextHistory(item: TextHistoryRecord): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.put(TEXT_STORE, item);
  window.dispatchEvent(new CustomEvent("magiccanvas:text-history-updated"));
}

export async function getAllTextHistory(): Promise<TextHistoryRecord[]> {
  const db = await getDb();
  if (!db) return [];
  const items = await db.getAll(TEXT_STORE);
  return items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function deleteTextHistory(id: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete(TEXT_STORE, id);
  window.dispatchEvent(new CustomEvent("magiccanvas:text-history-updated"));
}

export async function clearTextHistory(): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.clear(TEXT_STORE);
  window.dispatchEvent(new CustomEvent("magiccanvas:text-history-updated"));
}

export async function getTextHistoryCount(): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  return db.count(TEXT_STORE);
}

// ── Uncensored Workspace Conversations (strictly isolated) ──────
export async function saveUncensoredConversation(
  conversation: UncensoredConversation
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.put(UNCENSORED_STORE, conversation);
  window.dispatchEvent(new CustomEvent("magiccanvas:uncensored-updated"));
}

export async function getAllUncensoredConversations(): Promise<
  UncensoredConversation[]
> {
  const db = await getDb();
  if (!db) return [];
  const items = await db.getAll(UNCENSORED_STORE);
  return items.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function getUncensoredConversation(
  id: string
): Promise<UncensoredConversation | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  return db.get(UNCENSORED_STORE, id);
}

export async function deleteUncensoredConversation(id: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete(UNCENSORED_STORE, id);
  window.dispatchEvent(new CustomEvent("magiccanvas:uncensored-updated"));
}

export async function clearAllUncensoredConversations(): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.clear(UNCENSORED_STORE);
  window.dispatchEvent(new CustomEvent("magiccanvas:uncensored-updated"));
}

// ── Preferences (localStorage) ──────────────────────────────────
const PREF_SIDEBAR_KEY = "magiccanvas:sidebar-collapsed";
const PREF_SHOW_UNCENSORED_KEY = "magiccanvas:show-uncensored";
const PREF_UNCENSORED_SETTINGS_KEY = "magiccanvas:uncensored-settings";
const ACCESS_TOKEN_KEY = "magiccanvas:access-token";

export const DEFAULT_UNCENSORED_PREFS: UncensoredPreferences = {
  systemPrompt: "",
  temperature: 0.8,
  maxTokens: 2048,
  sidebarCollapsed: false,
};

export function readSidebarCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(PREF_SIDEBAR_KEY) === "true";
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(collapsed: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREF_SIDEBAR_KEY, String(collapsed));
  } catch {
    // ignore storage errors
  }
}

export function readShowUncensored(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(PREF_SHOW_UNCENSORED_KEY) === "true";
  } catch {
    return false;
  }
}

export function writeShowUncensored(show: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREF_SHOW_UNCENSORED_KEY, String(show));
  } catch {
    // ignore storage errors
  }
}

export function readUncensoredPrefs(): UncensoredPreferences {
  if (typeof window === "undefined") return DEFAULT_UNCENSORED_PREFS;
  try {
    const raw = window.localStorage.getItem(PREF_UNCENSORED_SETTINGS_KEY);
    if (!raw) return DEFAULT_UNCENSORED_PREFS;
    const parsed = JSON.parse(raw) as Partial<UncensoredPreferences>;
    return {
      systemPrompt:
        typeof parsed.systemPrompt === "string" ? parsed.systemPrompt : "",
      temperature:
        typeof parsed.temperature === "number" &&
        Number.isFinite(parsed.temperature)
          ? Math.min(2, Math.max(0, parsed.temperature))
          : DEFAULT_UNCENSORED_PREFS.temperature,
      maxTokens:
        typeof parsed.maxTokens === "number" &&
        Number.isFinite(parsed.maxTokens)
          ? Math.min(32768, Math.max(64, Math.floor(parsed.maxTokens)))
          : DEFAULT_UNCENSORED_PREFS.maxTokens,
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
    };
  } catch {
    return DEFAULT_UNCENSORED_PREFS;
  }
}

export function writeUncensoredPrefs(prefs: UncensoredPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PREF_UNCENSORED_SETTINGS_KEY,
      JSON.stringify(prefs)
    );
  } catch {
    // ignore storage errors
  }
}

// Access passcode stays in sessionStorage (cleared when browser tab closes)
export function readAccessToken(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function writeAccessToken(token: string): void {
  if (typeof window === "undefined") return;
  try {
    if (token.trim()) {
      window.sessionStorage.setItem(ACCESS_TOKEN_KEY, token.trim());
    } else {
      window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}
