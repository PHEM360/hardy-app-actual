import { useEffect, useState, useCallback } from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/auth/AuthContext";
import { format } from "date-fns";

// ─── Block types ──────────────────────────────────────────────────────────────

export type BlockType =
  | "tasks"        // today-flagged tasks from the task system (read-only)
  | "focus"        // single "one big thing" text input
  | "intentions"   // 3 morning intentions
  | "habits"       // user-defined daily habits with checkboxes
  | "water"        // 8-glass water tracker
  | "mood"         // emoji mood + energy slider
  | "note"         // free-text daily note
  | "checklist"    // quick ad-hoc checklist
  | "reflection";  // evening reflection text

export const BLOCK_META: Record<BlockType, { label: string; icon: string; description: string }> = {
  tasks:       { label: "Tasks",               icon: "✅", description: "Today-flagged tasks from your task list" },
  focus:       { label: "Today's Focus",       icon: "🎯", description: "One big thing to achieve today" },
  intentions:  { label: "Morning Intentions",  icon: "🌅", description: "3 things you intend to do today" },
  habits:      { label: "Habit Tracker",       icon: "🔥", description: "Your daily habits" },
  water:       { label: "Water Tracker",       icon: "💧", description: "Track glasses of water" },
  mood:        { label: "Mood Check-in",       icon: "😊", description: "How are you feeling today?" },
  note:        { label: "Daily Note",          icon: "📝", description: "Free notes for the day" },
  checklist:   { label: "Quick Checklist",     icon: "☑️",  description: "Ad-hoc items for today" },
  reflection:  { label: "Evening Reflection",  icon: "🌙", description: "Review and reflect on your day" },
};

export interface BlockConfig {
  id: string;
  type: BlockType;
  enabled: boolean;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface DailyData {
  focus: string;
  intentions: [string, string, string];
  habitsDone: Record<string, boolean>;
  waterCount: number;
  mood: string;   // emoji string e.g. "😊"
  energy: number; // 1-5
  note: string;
  checklist: ChecklistItem[];
  reflection: string;
}

export interface TodayConfig {
  blocks: BlockConfig[];
  habits: string[];   // user-defined habit names
}

const DEFAULT_BLOCKS: BlockConfig[] = [
  { id: "tasks",       type: "tasks",       enabled: true  },
  { id: "focus",       type: "focus",       enabled: true  },
  { id: "intentions",  type: "intentions",  enabled: true  },
  { id: "habits",      type: "habits",      enabled: false },
  { id: "water",       type: "water",       enabled: true  },
  { id: "mood",        type: "mood",        enabled: true  },
  { id: "note",        type: "note",        enabled: true  },
  { id: "checklist",   type: "checklist",   enabled: true  },
  { id: "reflection",  type: "reflection",  enabled: false },
];

const DEFAULT_CONFIG: TodayConfig = {
  blocks: DEFAULT_BLOCKS,
  habits: [],
};

const EMPTY_DAILY: DailyData = {
  focus: "",
  intentions: ["", "", ""],
  habitsDone: {},
  waterCount: 0,
  mood: "",
  energy: 3,
  note: "",
  checklist: [],
  reflection: "",
};

// ─── Hook ─────────────────────────────────────────────────────────────────────

const MAX_STORED_DAYS = 30;

function pruneTodayDays(
  days: Record<string, Partial<DailyData>>,
  keepKey: string,
): Record<string, Partial<DailyData>> {
  const keys = Object.keys(days).sort((a, b) => b.localeCompare(a));
  const kept: Record<string, Partial<DailyData>> = {};
  for (const key of keys) {
    if (Object.keys(kept).length < MAX_STORED_DAYS || key === keepKey) {
      kept[key] = days[key];
    }
  }
  return kept;
}

export function useTodayPage() {
  const { dataUid } = useAuth();
  const todayKey = format(new Date(), "yyyy-MM-dd");

  const [config, setConfig] = useState<TodayConfig>(DEFAULT_CONFIG);
  const [daily, setDaily] = useState<DailyData>(EMPTY_DAILY);
  const [allDays, setAllDays] = useState<Record<string, Partial<DailyData>>>({});
  const [loading, setLoading] = useState(true);

  // Listen to today config and today's daily data stored on users/{dataUid}
  // (mirrors useTodayLayout / useDashboardLayout so it works under deployed users/{uid} rules).
  useEffect(() => {
    if (!dataUid) {
      setConfig(DEFAULT_CONFIG);
      setDaily(EMPTY_DAILY);
      setAllDays({});
      setLoading(false);
      return;
    }

    const ref = doc(db, "users", dataUid);
    return onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const userData = snap.data() as {
            todayConfig?: Partial<TodayConfig>;
            todayDays?: Record<string, Partial<DailyData>>;
          };

          const rawConfig = userData.todayConfig;
          if (rawConfig && typeof rawConfig === "object") {
            const savedBlocks = Array.isArray(rawConfig.blocks) ? rawConfig.blocks : [];
            const savedIds = new Set(savedBlocks.map((b) => b.id));
            const newDefaults = DEFAULT_BLOCKS.filter((b) => !savedIds.has(b.id));
            setConfig({
              blocks: [...savedBlocks, ...newDefaults],
              habits: Array.isArray(rawConfig.habits) ? rawConfig.habits : [],
            });
          } else {
            setConfig(DEFAULT_CONFIG);
          }

          const daysMap =
            userData.todayDays && typeof userData.todayDays === "object"
              ? userData.todayDays
              : {};
          setAllDays(daysMap);
          const todayEntry = daysMap[todayKey];
          if (todayEntry && typeof todayEntry === "object") {
            setDaily({ ...EMPTY_DAILY, ...todayEntry });
          } else {
            setDaily(EMPTY_DAILY);
          }
        } else {
          setConfig(DEFAULT_CONFIG);
          setAllDays({});
          setDaily(EMPTY_DAILY);
        }
        setLoading(false);
      },
      () => {
        setConfig(DEFAULT_CONFIG);
        setAllDays({});
        setDaily(EMPTY_DAILY);
        setLoading(false);
      },
    );
  }, [dataUid, todayKey]);

  const saveConfig = useCallback(async (updates: Partial<TodayConfig>) => {
    if (!dataUid) return;
    const next = { ...config, ...updates };
    setConfig(next);
    await setDoc(doc(db, "users", dataUid), { todayConfig: next }, { merge: true });
  }, [dataUid, config]);

  const saveDaily = useCallback(async (updates: Partial<DailyData>) => {
    if (!dataUid) return;
    const next = { ...daily, ...updates };
    setDaily(next);
    const nextDays = pruneTodayDays({ ...allDays, [todayKey]: next }, todayKey);
    setAllDays(nextDays);
    await setDoc(doc(db, "users", dataUid), { todayDays: nextDays }, { merge: true });
  }, [dataUid, daily, allDays, todayKey]);

  // Block management helpers
  const setBlockEnabled = useCallback((id: string, enabled: boolean) => {
    const newBlocks = config.blocks.map((b) => b.id === id ? { ...b, enabled } : b);
    saveConfig({ blocks: newBlocks });
  }, [config, saveConfig]);

  const reorderBlocks = useCallback((fromIdx: number, toIdx: number) => {
    const newBlocks = [...config.blocks];
    const [moved] = newBlocks.splice(fromIdx, 1);
    newBlocks.splice(toIdx, 0, moved);
    saveConfig({ blocks: newBlocks });
  }, [config, saveConfig]);

  return {
    config,
    daily,
    loading,
    todayKey,
    saveConfig,
    saveDaily,
    setBlockEnabled,
    reorderBlocks,
  };
}
