import { useMemo, useState } from "react";
import { Check, Home, Lock, Search, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { JEWEL } from "@/lib/brandPalette";
import type { AppUser } from "@/hooks/useAppUsers";
import type { ShareConfig, ShareMode } from "@/lib/documentSharing";

export interface ShareHouseholdOption {
  id: string;
  name: string;
  memberIds?: string[];
}

export interface ShareSelectorProps {
  value: ShareConfig;
  onChange: (next: ShareConfig) => void;
  households: ShareHouseholdOption[];
  appUsers: AppUser[];
  currentUid: string | null | undefined;
  accentColor?: string;
  label?: string;
}

const MODES: { id: ShareMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "private", label: "Don't share", icon: Lock },
  { id: "household", label: "Household", icon: Home },
  { id: "selected", label: "Selected users", icon: Users },
];

export default function ShareSelector({
  value,
  onChange,
  households,
  appUsers,
  currentUid,
  accentColor = JEWEL.petrol,
  label = "Visibility & sharing",
}: ShareSelectorProps) {
  const [search, setSearch] = useState("");

  const otherUsers = useMemo(
    () => appUsers.filter((u) => u.id !== currentUid),
    [appUsers, currentUid],
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return otherUsers;
    return otherUsers.filter(
      (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
    );
  }, [otherUsers, search]);

  const activeHousehold = useMemo(() => {
    if (!households.length) return null;
    return households.find((h) => h.id === value.sharedHouseholdId) ?? households[0];
  }, [households, value.sharedHouseholdId]);

  const activeHouseholdMemberNames = useMemo(() => {
    if (!activeHousehold?.memberIds?.length) return [];
    return activeHousehold.memberIds
      .map((uid) => {
        if (uid === currentUid) return "You";
        return appUsers.find((u) => u.id === uid)?.name || "Member";
      })
      .filter(Boolean);
  }, [activeHousehold, appUsers, currentUid]);

  const selectMode = (mode: ShareMode) => {
    if (mode === "private") {
      onChange({ shareMode: "private", sharedHouseholdId: null, sharedWithUids: [] });
      return;
    }
    if (mode === "household") {
      onChange({
        shareMode: "household",
        sharedHouseholdId: value.sharedHouseholdId || households[0]?.id || null,
        sharedWithUids: [],
      });
      return;
    }
    onChange({
      shareMode: "selected",
      sharedHouseholdId: null,
      sharedWithUids: value.sharedWithUids,
    });
  };

  const toggleUser = (targetUid: string) => {
    const exists = value.sharedWithUids.includes(targetUid);
    const nextUids = exists
      ? value.sharedWithUids.filter((id) => id !== targetUid)
      : [...value.sharedWithUids, targetUid];
    onChange({
      shareMode: "selected",
      sharedHouseholdId: null,
      sharedWithUids: nextUids,
    });
  };

  return (
    <div className="space-y-2.5" style={{ ["--sec" as string]: accentColor }}>
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
        {label}
      </p>

      {/* Three squared option blocks */}
      <div className="grid grid-cols-3 gap-1.5">
        {MODES.map((m) => {
          const Icon = m.icon;
          const active = value.shareMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => selectMode(m.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-md border px-2 py-2 text-center text-xs font-bold transition-colors ${
                active
                  ? "btn-edge border-[var(--sec)] bg-[var(--sec)] text-white"
                  : "border-foreground/20 bg-card text-foreground hover:border-[var(--sec)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="leading-tight">{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Mode detail panel */}
      {value.shareMode === "private" && (
        <div className="rounded-lg border border-foreground/20 border-l-4 border-l-[var(--sec)] bg-card px-3 py-2.5 text-xs text-foreground/85">
          Only you can see this item.
        </div>
      )}

      {value.shareMode === "household" && (
        <div className="space-y-2 rounded-lg border border-foreground/20 border-l-4 border-l-[var(--sec)] bg-card p-3">
          {households.length === 0 ? (
            <p className="text-xs font-medium text-foreground/80">
              You are not allocated to a household yet. Set up a household in Household Bills, or choose Selected users instead.
            </p>
          ) : (
            <>
              {households.length > 1 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                    Choose household
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {households.map((h) => {
                      const chosen = (value.sharedHouseholdId || households[0].id) === h.id;
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() =>
                            onChange({
                              shareMode: "household",
                              sharedHouseholdId: h.id,
                              sharedWithUids: [],
                            })
                          }
                          className={`min-h-[40px] rounded-md border px-3 py-1.5 text-xs font-bold transition-colors ${
                            chosen
                              ? "btn-edge border-[var(--sec)] bg-[var(--sec)] text-white"
                              : "border-foreground/20 bg-background text-foreground hover:border-[var(--sec)]"
                          }`}
                        >
                          {h.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <p className="text-xs text-foreground/85">
                Shared with everyone allocated to{" "}
                <span className="font-bold text-foreground">{activeHousehold?.name}</span>
                {activeHouseholdMemberNames.length > 0
                  ? ` (${activeHouseholdMemberNames.join(", ")}).`
                  : "."}
              </p>
            </>
          )}
        </div>
      )}

      {value.shareMode === "selected" && (
        <div className="space-y-2 rounded-lg border border-foreground/20 border-l-4 border-l-[var(--sec)] bg-card p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
              Select people
            </p>
            <span className="text-xs font-bold text-foreground">
              {value.sharedWithUids.length} selected
            </span>
          </div>

          {otherUsers.length > 5 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search users"
                className="h-9 rounded-lg pl-8 text-xs"
              />
            </div>
          )}

          {otherUsers.length === 0 ? (
            <p className="text-xs text-foreground/75">
              No other users are registered yet.
            </p>
          ) : filteredUsers.length === 0 ? (
            <p className="text-xs text-foreground/75">No matching users found.</p>
          ) : (
            <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
              {filteredUsers.map((person) => {
                const checked = value.sharedWithUids.includes(person.id);
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => toggleUser(person.id)}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                      checked
                        ? "border-[var(--sec)] bg-background"
                        : "border-foreground/20 bg-card hover:border-[var(--sec)]"
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        checked
                          ? "btn-edge border-[var(--sec)] bg-[var(--sec)] text-white"
                          : "border-foreground/30 bg-card"
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold text-foreground">
                        {person.name}
                      </span>
                      {person.email && (
                        <span className="block truncate text-[11px] text-foreground/65">
                          {person.email}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
