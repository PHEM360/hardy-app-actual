import { useCallback, useEffect, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/auth/AuthContext";
import { BusinessSetup, mergeBusinessSetup } from "@/lib/businessSetupModel";

function payload(setup: Partial<BusinessSetup>) {
  const { id, createdAt, updatedAt, ownerId, ...rest } = setup;
  void id;
  void createdAt;
  void updatedAt;
  void ownerId;
  return rest;
}

function createdAtMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const t = Date.parse(value);
    return Number.isFinite(t) ? t : 0;
  }
  const ts = value as { toMillis?: () => number; seconds?: number };
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  return 0;
}

export function useBusinessSetups() {
  const [setups, setSetups] = useState<BusinessSetup[]>([]);
  const [loading, setLoading] = useState(true);
  const { dataUid } = useAuth();

  useEffect(() => {
    if (!dataUid) {
      setSetups([]);
      setLoading(false);
      return;
    }
    const q = query(collection(db, "businessSetups"), where("ownerId", "==", dataUid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const next = snap.docs
          .map((d) => ({
            setup: mergeBusinessSetup({ id: d.id, ...d.data() }),
            ts: createdAtMs(d.data().createdAt),
          }))
          .sort((a, b) => b.ts - a.ts)
          .map((entry) => entry.setup);
        setSetups(next);
        setLoading(false);
      },
      () => {
        setSetups([]);
        setLoading(false);
      },
    );
    return unsub;
  }, [dataUid]);

  const addSetup = useCallback(async (setup: BusinessSetup) => {
    if (!dataUid) return undefined;
    const ref = await addDoc(collection(db, "businessSetups"), {
      ...payload(setup),
      ownerId: dataUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  }, [dataUid]);

  const updateSetup = useCallback(async (id: string, updates: Partial<BusinessSetup>) => {
    await updateDoc(doc(db, "businessSetups", id), {
      ...payload(updates),
      updatedAt: serverTimestamp(),
    });
  }, []);

  const deleteSetup = useCallback(async (id: string) => {
    await deleteDoc(doc(db, "businessSetups", id));
  }, []);

  return { setups, loading, addSetup, updateSetup, deleteSetup };
}
