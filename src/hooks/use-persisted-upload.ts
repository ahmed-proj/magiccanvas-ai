"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { UploadedAsset } from "@/components/studio/file-dropzone";
import {
  clearUploadsForSlot,
  deleteUploadRecord,
  getUploadsBySlot,
  replaceUploadsForSlot,
  type StoredUploadRecord,
} from "@/lib/client/storage";
import type { AssetType } from "@/lib/types";

function recordToAsset(
  record: StoredUploadRecord,
  ownedUrls: Set<string>
): UploadedAsset {
  let previewUrl = record.remoteUrl ?? "";
  if (record.blob) {
    previewUrl = URL.createObjectURL(record.blob);
    ownedUrls.add(previewUrl);
  }
  return {
    id: record.id,
    path: record.path,
    previewUrl,
    name: record.name,
    sizeBytes: record.sizeBytes,
    mimeType: record.mimeType ?? record.blob?.type,
    blob: record.blob,
    remoteUrl: record.remoteUrl,
  };
}

function assetToRecord(
  slotKey: string,
  type: AssetType,
  asset: UploadedAsset,
  order: number
): StoredUploadRecord {
  return {
    slotKey,
    id: asset.id ?? `${slotKey}:${Date.now()}:${order}`,
    path: asset.path,
    name: asset.name,
    type,
    sizeBytes: asset.sizeBytes,
    blob: asset.blob,
    remoteUrl:
      asset.remoteUrl ??
      (asset.previewUrl && !asset.previewUrl.startsWith("blob:")
        ? asset.previewUrl
        : undefined),
    mimeType: asset.mimeType,
    order,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Manages a single uploaded asset persisted in IndexedDB so previews survive
 * component unmounts and full page refreshes without dead blob: URLs.
 */
export function usePersistedUpload(slotKey: string, type: AssetType) {
  const [asset, setAssetState] = useState<UploadedAsset | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const ownedUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    const owned = ownedUrlsRef.current;

    void getUploadsBySlot(slotKey)
      .then((records) => {
        if (!active) return;
        if (records.length > 0) {
          setAssetState(recordToAsset(records[0], owned));
        }
      })
      .finally(() => {
        if (active) setHydrated(true);
      });

    return () => {
      active = false;
      for (const url of owned) {
        URL.revokeObjectURL(url);
      }
      owned.clear();
    };
  }, [slotKey]);

  const setAsset = useCallback(
    (next: UploadedAsset | null) => {
      setAssetState((prev) => {
        // Revoke previous owned object URL only when replaced/removed
        if (
          prev?.previewUrl &&
          prev.previewUrl !== next?.previewUrl &&
          ownedUrlsRef.current.has(prev.previewUrl)
        ) {
          URL.revokeObjectURL(prev.previewUrl);
          ownedUrlsRef.current.delete(prev.previewUrl);
        }
        return next;
      });

      if (next) {
        if (next.previewUrl.startsWith("blob:")) {
          ownedUrlsRef.current.add(next.previewUrl);
        }
        void replaceUploadsForSlot(slotKey, [
          assetToRecord(slotKey, type, next, 0),
        ]);
      } else {
        void clearUploadsForSlot(slotKey);
      }
    },
    [slotKey, type]
  );

  return { asset, setAsset, hydrated };
}

/**
 * Manages a list of uploaded assets (e.g. AI Image Editor base + references)
 * persisted in IndexedDB. Owns all blob: URL lifecycles at the page level so
 * unmounting a child FileDropzone never breaks rendered thumbnails.
 */
export function usePersistedUploads(slotKey: string, type: AssetType) {
  const [assets, setAssetsState] = useState<UploadedAsset[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const ownedUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    const owned = ownedUrlsRef.current;

    void getUploadsBySlot(slotKey)
      .then((records) => {
        if (!active) return;
        if (records.length > 0) {
          setAssetsState(records.map((r) => recordToAsset(r, owned)));
        }
      })
      .finally(() => {
        if (active) setHydrated(true);
      });

    return () => {
      active = false;
      for (const url of owned) {
        URL.revokeObjectURL(url);
      }
      owned.clear();
    };
  }, [slotKey]);

  const persistList = useCallback(
    (list: UploadedAsset[]) => {
      void replaceUploadsForSlot(
        slotKey,
        list.map((item, idx) => assetToRecord(slotKey, type, item, idx))
      );
    },
    [slotKey, type]
  );

  const addAsset = useCallback(
    (item: UploadedAsset, maxCount?: number) => {
      if (item.previewUrl.startsWith("blob:")) {
        ownedUrlsRef.current.add(item.previewUrl);
      }
      const normalized: UploadedAsset = {
        ...item,
        id: item.id ?? `${slotKey}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
      };
      setAssetsState((prev) => {
        const next = maxCount
          ? [...prev.slice(0, maxCount - 1), normalized]
          : [...prev, normalized];
        persistList(next);
        return next;
      });
    },
    [persistList, slotKey]
  );

  const removeAssetAt = useCallback(
    (index: number) => {
      setAssetsState((prev) => {
        const target = prev[index];
        if (target) {
          if (
            target.previewUrl &&
            ownedUrlsRef.current.has(target.previewUrl)
          ) {
            URL.revokeObjectURL(target.previewUrl);
            ownedUrlsRef.current.delete(target.previewUrl);
          }
          if (target.id) {
            void deleteUploadRecord(target.id);
          }
        }
        const next = prev.filter((_, i) => i !== index);
        persistList(next);
        return next;
      });
    },
    [persistList]
  );

  const replaceAll = useCallback(
    (items: UploadedAsset[]) => {
      for (const url of ownedUrlsRef.current) {
        if (!items.some((i) => i.previewUrl === url)) {
          URL.revokeObjectURL(url);
          ownedUrlsRef.current.delete(url);
        }
      }
      const normalized = items.map((item, idx) => {
        if (item.previewUrl.startsWith("blob:")) {
          ownedUrlsRef.current.add(item.previewUrl);
        }
        return {
          ...item,
          id: item.id ?? `${slotKey}:${Date.now()}:${idx}`,
        };
      });
      setAssetsState(normalized);
      persistList(normalized);
    },
    [persistList, slotKey]
  );

  return { assets, addAsset, removeAssetAt, replaceAll, hydrated };
}
