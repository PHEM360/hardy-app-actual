import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  Plus,
  Trash2,
  Pencil,
  X,
  Maximize2,
  RefreshCw,
  Wifi,
  Info,
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  Lock,
  Home,
  Users,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { JEWEL } from "@/lib/brandPalette";
import type { StreamType } from "@/hooks/useCameras";
import { useActiveHousehold } from "@/hooks/useActiveHousehold";
import { useMyHouseholds } from "@/hooks/useHouseholds";
import { useAppUsers, type AppUser } from "@/hooks/useAppUsers";
import {
  useSharedCameras,
  type CameraInput,
  type CameraStoreRecord,
} from "@/hooks/useDocumentStore";
import {
  canManageItem,
  matchesCameraSearch,
  shareSummaryText,
  type HouseholdGlobalFilters,
  type ShareConfig,
} from "@/lib/documentSharing";
import ShareSelector, { type ShareHouseholdOption } from "@/components/household/ShareSelector";
import Hls from "hls.js";

const SEC = JEWEL.cobalt;

function shareModeIcon(mode: CameraStoreRecord["shareMode"]) {
  if (mode === "private") return Lock;
  if (mode === "household") return Home;
  return Users;
}

// ── HLS player ────────────────────────────────────────────────────────────────
function HlsPlayer({ url, active }: { url: string; active: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  useEffect(() => {
    if (!active || !videoRef.current) return;
    const video = videoRef.current;

    if (Hls.isSupported()) {
      const hls = new Hls({ lowLatencyMode: true });
      hlsRef.current = hls;
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(() => {});
      });
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = url;
      video.play().catch(() => {});
    }
    return () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [url, active]);

  return (
    <video
      ref={videoRef}
      className="h-full w-full bg-black object-contain"
      autoPlay
      muted
      playsInline
    />
  );
}

// ── MJPEG player ──────────────────────────────────────────────────────────────
function MjpegPlayer({ url, active }: { url: string; active: boolean }) {
  const [key, setKey] = useState(0);
  return active ? (
    <div className="relative h-full w-full">
      <img
        key={key}
        src={url}
        className="h-full w-full bg-black object-contain"
        onError={() => setTimeout(() => setKey((k) => k + 1), 3000)}
        alt="MJPEG stream"
      />
      <button
        type="button"
        onClick={() => setKey((k) => k + 1)}
        title="Reload stream"
        className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-md bg-black/70 text-white"
      >
        <RefreshCw className="h-4 w-4" />
      </button>
    </div>
  ) : null;
}

// ── Snapshot player ───────────────────────────────────────────────────────────
function SnapshotPlayer({
  url,
  refreshSecs = 5,
  active,
}: {
  url: string;
  refreshSecs?: number;
  active: boolean;
}) {
  const [src, setSrc] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const refresh = useCallback(() => {
    setSrc(`${url}${url.includes("?") ? "&" : "?"}_t=${Date.now()}`);
    setLastUpdated(new Date());
  }, [url]);

  useEffect(() => {
    if (!active) return;
    refresh();
    const interval = setInterval(refresh, refreshSecs * 1000);
    return () => clearInterval(interval);
  }, [active, refresh, refreshSecs]);

  return active ? (
    <div className="relative h-full w-full">
      {src && (
        <img
          src={src}
          className="h-full w-full bg-black object-contain"
          alt="Camera snapshot"
        />
      )}
      <div className="absolute bottom-2 left-2 rounded-md bg-black/70 px-2 py-1 text-[10px] font-semibold text-white">
        Refreshing every {refreshSecs}s
        {lastUpdated && ` · ${lastUpdated.toLocaleTimeString()}`}
      </div>
      <button
        type="button"
        onClick={refresh}
        title="Refresh now"
        className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-md bg-black/70 text-white"
      >
        <RefreshCw className="h-4 w-4" />
      </button>
    </div>
  ) : null;
}

// ── Camera tile ───────────────────────────────────────────────────────────────
function CameraTile({
  camera,
  currentUid,
  households,
  appUsers,
  onEdit,
  onDelete,
}: {
  camera: CameraStoreRecord;
  currentUid: string | null;
  households: ShareHouseholdOption[];
  appUsers: AppUser[];
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [active, setActive] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const canManage = canManageItem(camera, currentUid);
  const ShareIcon = shareModeIcon(camera.shareMode);
  const shareLabel = shareSummaryText(camera, currentUid, households, appUsers);

  const streamLabel: Record<StreamType, string> = {
    mjpeg: "MJPEG",
    hls: "HLS",
    snapshot: "Snapshot",
    webrtc: "WebRTC",
  };

  const streamTone: Record<StreamType, string> = {
    mjpeg: JEWEL.cobalt,
    hls: JEWEL.aubergine,
    snapshot: JEWEL.forest,
    webrtc: JEWEL.bronze,
  };

  const Viewer = () => {
    if (!active) return null;
    if (camera.streamType === "hls") return <HlsPlayer url={camera.streamUrl} active={active} />;
    if (camera.streamType === "mjpeg") return <MjpegPlayer url={camera.streamUrl} active={active} />;
    if (camera.streamType === "snapshot") {
      return (
        <SnapshotPlayer
          url={camera.streamUrl}
          refreshSecs={camera.snapshotRefreshSecs ?? 5}
          active={active}
        />
      );
    }
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-black p-4">
        <Wifi className="h-8 w-8 text-white/60" />
        <p className="text-center text-xs text-white/75">
          WebRTC streams open in the go2rtc player.
        </p>
        <a
          href={camera.streamUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md bg-white/20 px-3 py-2 text-xs font-bold text-white"
        >
          Open stream
        </a>
      </div>
    );
  };

  return (
    <>
      <div className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card">
        {/* Preview area */}
        <div className="relative bg-black" style={{ aspectRatio: "16/9" }}>
          {active ? (
            <Viewer />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
              <Camera className="h-8 w-8 text-white/35" />
              <p className="text-xs font-medium text-white/55">{camera.name}</p>
            </div>
          )}

          {/* Overlay controls */}
          <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActive((a) => !a)}
              className="flex h-9 w-9 items-center justify-center rounded-md bg-black/70 text-white"
              aria-label={active ? "Stop stream" : "Start stream"}
            >
              {active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!active) setActive(true);
                setFullscreen(true);
              }}
              className="flex h-9 w-9 items-center justify-center rounded-md bg-black/70 text-white"
              aria-label="Fullscreen stream"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>

          {/* Live status tag */}
          <div
            className={`absolute left-2 top-2 flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] ${
              active ? "bg-[#9B2C2C] text-white" : "bg-black/70 text-white/80"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${active ? "animate-pulse bg-white" : "bg-white/40"}`} />
            {active ? "Live" : "Off"}
          </div>
        </div>

        {/* Footer */}
        <div className="space-y-2 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-foreground">{camera.name}</p>
              {camera.location && (
                <p className="truncate text-xs text-foreground/70">{camera.location}</p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setActive((a) => !a)}
                className={`flex h-10 w-10 items-center justify-center rounded-md border transition-colors ${
                  active
                    ? "btn-edge border-[#9B2C2C] bg-[#9B2C2C] text-white"
                    : "btn-edge border-[#1F6B4F] bg-[#1F6B4F] text-white"
                }`}
                title={active ? "Stop stream" : "Start stream"}
                aria-label={active ? "Stop stream" : "Start stream"}
              >
                {active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={onEdit}
                    className="flex h-10 w-10 items-center justify-center rounded-md border border-foreground/20 bg-background text-foreground hover:border-[var(--sec)]"
                    aria-label="Edit camera"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onDelete}
                    className="flex h-10 w-10 items-center justify-center rounded-md border border-foreground/20 bg-background text-foreground hover:border-destructive hover:text-destructive"
                    aria-label="Delete camera"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-foreground/10 pt-2">
            <span
              className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-white"
              style={{ backgroundColor: streamTone[camera.streamType] }}
            >
              {streamLabel[camera.streamType]}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-foreground/20 bg-background px-2 py-0.5 text-[11px] font-semibold text-foreground">
              <ShareIcon className="h-3 w-3" />
              {shareLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Fullscreen modal */}
      <AnimatePresence>
        {fullscreen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col bg-black"
          >
            <div
              className="flex items-center justify-between p-4"
              style={{ paddingTop: "max(1rem, env(safe-area-inset-top, 0px))" }}
            >
              <div>
                <h3 className="font-semibold text-white">{camera.name}</h3>
                {camera.location && <p className="text-xs text-white/60">{camera.location}</p>}
              </div>
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-md bg-white/15 text-white"
                aria-label="Close fullscreen"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex flex-1 items-center justify-center p-4">
              <div className="w-full max-w-4xl" style={{ aspectRatio: "16/9" }}>
                <Viewer />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// ── Add / Edit dialog ─────────────────────────────────────────────────────────

function CameraDialog({
  open,
  initial,
  households,
  defaultHouseholdId,
  appUsers,
  currentUid,
  onClose,
  onSave,
}: {
  open: boolean;
  initial: CameraStoreRecord | null;
  households: ShareHouseholdOption[];
  defaultHouseholdId: string | null;
  appUsers: AppUser[];
  currentUid: string | null;
  onClose: () => void;
  onSave: (cam: CameraInput) => Promise<void>;
}) {
  const buildBlank = useCallback(
    (): CameraInput => ({
      name: "",
      location: "",
      streamUrl: "",
      streamType: "mjpeg",
      snapshotRefreshSecs: 5,
      notes: "",
      share: {
        shareMode: "private",
        sharedHouseholdId: defaultHouseholdId ?? households[0]?.id ?? null,
        sharedWithUids: [],
      },
    }),
    [defaultHouseholdId, households],
  );

  const [form, setForm] = useState<CameraInput>(buildBlank);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setForm({
        name: initial.name,
        location: initial.location ?? "",
        streamUrl: initial.streamUrl,
        streamType: initial.streamType,
        snapshotRefreshSecs: initial.snapshotRefreshSecs ?? 5,
        notes: initial.notes ?? "",
        share: {
          shareMode: initial.shareMode,
          sharedHouseholdId: initial.sharedHouseholdId ?? defaultHouseholdId ?? households[0]?.id ?? null,
          sharedWithUids: initial.sharedWithUids ?? [],
        },
      });
    } else {
      setForm(buildBlank());
    }
  }, [open, initial, buildBlank, defaultHouseholdId, households]);

  const set = <K extends keyof CameraInput>(k: K, v: CameraInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const handleSave = async () => {
    if (!form.name.trim() || !form.streamUrl.trim()) return;
    if (form.share.shareMode === "household" && !form.share.sharedHouseholdId) {
      toast.error("Please choose a household or switch to Don't share.");
      return;
    }
    if (form.share.shareMode === "selected" && form.share.sharedWithUids.length === 0) {
      toast.error("Please select at least one person to share with.");
      return;
    }
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save camera");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[90dvh] max-w-md overflow-y-auto rounded-2xl"
        style={{ ["--sec" as string]: SEC }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <Camera className="h-4 w-4" />
            {initial ? "Edit Camera" : "Add Camera"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3.5 pt-1">
          <div className="space-y-1.5">
            <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
              Camera name
            </Label>
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="e.g. Front Door, Garden"
              className="h-11 rounded-lg"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
              Location (optional)
            </Label>
            <Input
              value={form.location ?? ""}
              onChange={(e) => set("location", e.target.value)}
              placeholder="e.g. Outside, Living Room"
              className="h-11 rounded-lg"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
              Stream type
            </Label>
            <Select
              value={form.streamType}
              onValueChange={(v) => set("streamType", v as StreamType)}
            >
              <SelectTrigger className="h-11 rounded-lg">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="mjpeg">MJPEG (go2rtc or most IP cameras)</SelectItem>
                <SelectItem value="hls">HLS (HTTP Live Streaming)</SelectItem>
                <SelectItem value="snapshot">Snapshot (refreshing JPEG still)</SelectItem>
                <SelectItem value="webrtc">WebRTC (opens go2rtc player)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
              Stream URL
            </Label>
            <Input
              value={form.streamUrl}
              onChange={(e) => set("streamUrl", e.target.value)}
              placeholder={
                form.streamType === "mjpeg"
                  ? "http://192.168.1.x:1984/api/stream.mjpeg?src=cam1"
                  : form.streamType === "hls"
                    ? "http://192.168.1.x:1984/api/stream.m3u8?src=cam1"
                    : form.streamType === "snapshot"
                      ? "http://192.168.1.x/snapshot.jpg"
                      : "http://192.168.1.x:1984/cam1"
              }
              className="h-11 rounded-lg font-mono text-xs"
            />
          </div>

          {form.streamType === "snapshot" && (
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
                Refresh interval (seconds)
              </Label>
              <Input
                type="number"
                min={1}
                max={60}
                value={form.snapshotRefreshSecs ?? ""}
                onChange={(e) =>
                  set(
                    "snapshotRefreshSecs",
                    e.target.value === "" ? undefined : Number(e.target.value),
                  )
                }
                className="h-11 rounded-lg"
              />
            </div>
          )}

          <ShareSelector
            value={form.share}
            onChange={(next) => set("share", next)}
            households={households}
            appUsers={appUsers}
            currentUid={currentUid}
            accentColor={SEC}
          />

          <div className="space-y-1.5">
            <Label className="text-[10px] font-bold uppercase tracking-[0.12em] text-foreground/70">
              Notes (optional)
            </Label>
            <Input
              value={form.notes ?? ""}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="e.g. Tapo C200, password saved in vault"
              className="h-11 rounded-lg"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              onClick={() => void handleSave()}
              disabled={saving || !form.name.trim() || !form.streamUrl.trim()}
              className="flex-1"
            >
              {saving ? <Loader2 className="animate-spin" /> : <Plus />}
              {initial ? "Save changes" : "Add camera"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Setup guide ───────────────────────────────────────────────────────────────
function SetupGuide() {
  const [open, setOpen] = useState(false);
  return (
    <div className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card">
      <button
        type="button"
        onClick={() => setOpen((x) => !x)}
        className="flex min-h-[44px] w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-foreground"
      >
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-[var(--sec)]" />
          How to connect your Tapo (RTSP) camera
        </div>
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="space-y-3 border-t border-foreground/15 px-4 pb-4 pt-3 text-xs text-foreground/85">
              <p className="font-semibold">
                Browsers cannot play RTSP directly, so you need a local proxy. The easiest option is <strong>go2rtc</strong>.
              </p>
              <ol className="list-inside list-decimal space-y-2">
                <li>
                  <strong>Download go2rtc</strong> from{" "}
                  <a
                    href="https://github.com/AlexxIT/go2rtc/releases"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    github.com/AlexxIT/go2rtc
                  </a>{" "}
                  and run it on a PC or Raspberry Pi on your home network.
                </li>
                <li>
                  <strong>Configure your Tapo camera</strong> in a{" "}
                  <code className="rounded bg-background px-1 py-0.5">go2rtc.yaml</code> file:
                  <pre className="mt-1 overflow-x-auto rounded-lg border border-foreground/15 bg-background p-2 text-[10px]">{`streams:
  tapo_cam:
    - rtsp://admin:YOUR_PASSWORD@192.168.1.x:554/stream1`}</pre>
                </li>
                <li>
                  <strong>Start go2rtc</strong>. It runs a local web server on port{" "}
                  <code className="rounded bg-background px-1 py-0.5">1984</code>.
                </li>
                <li>
                  <strong>Add the camera here</strong> using one of these URLs:
                  <pre className="mt-1 overflow-x-auto rounded-lg border border-foreground/15 bg-background p-2 text-[10px]">{`MJPEG:    http://YOUR_PC_IP:1984/api/stream.mjpeg?src=tapo_cam
HLS:      http://YOUR_PC_IP:1984/api/stream.m3u8?src=tapo_cam
Snapshot: http://YOUR_PC_IP:1984/api/frame.jpeg?src=tapo_cam`}</pre>
                </li>
              </ol>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export default function CamerasSection({
  globalFilters,
  onClearGlobalFilters,
}: {
  globalFilters?: Pick<HouseholdGlobalFilters, "query" | "userId">;
  onClearGlobalFilters?: () => void;
} = {}) {
  const { cameras, loading, currentUid, addCamera, updateCamera, deleteCamera } = useSharedCameras();
  const { activeHouseholdId, availableHouseholds } = useActiveHousehold();
  const { households: myHouseholds } = useMyHouseholds();
  const appUsers = useAppUsers();

  const householdOptions = useMemo<ShareHouseholdOption[]>(() => {
    const memberMap = new Map(myHouseholds.map((h) => [h.id, h.memberIds]));
    return availableHouseholds.map((h) => ({
      id: h.id,
      name: h.name,
      memberIds: memberMap.get(h.id),
    }));
  }, [availableHouseholds, myHouseholds]);

  const hasGlobalFilter = Boolean(
    globalFilters && (globalFilters.query.trim() || globalFilters.userId !== "all"),
  );

  const filteredCameras = useMemo(() => {
    if (!globalFilters) return cameras;
    return cameras.filter((cam) =>
      matchesCameraSearch(cam, globalFilters, { appUsers, households: householdOptions }),
    );
  }, [cameras, globalFilters, appUsers, householdOptions]);

  const [addOpen, setAddOpen] = useState(false);
  const [editCam, setEditCam] = useState<CameraStoreRecord | null>(null);

  const handleSave = async (cam: CameraInput) => {
    if (editCam) {
      await updateCamera(editCam, cam);
      toast.success("Camera updated");
    } else {
      await addCamera(cam);
      toast.success("Camera added");
    }
  };

  return (
    <div className="space-y-4 pb-6" style={{ ["--sec" as string]: SEC }}>
      {/* Action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          onClick={() => {
            setEditCam(null);
            setAddOpen(true);
          }}
        >
          <Plus /> Add camera
        </Button>
        <p className="text-xs font-semibold text-foreground/70">
          {hasGlobalFilter
            ? `${filteredCameras.length} of ${cameras.length} ${cameras.length === 1 ? "camera" : "cameras"} matching`
            : `${cameras.length} ${cameras.length === 1 ? "camera" : "cameras"} available`}
        </p>
      </div>

      {/* Setup guide */}
      <SetupGuide />

      {/* Grid */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-foreground/70">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading cameras
        </div>
      ) : filteredCameras.length === 0 ? (
        <div className="overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-card">
          <div
            className="band flex items-center gap-2.5 px-4 py-3 text-white"
            style={{ backgroundColor: SEC }}
          >
            <Camera className="h-5 w-5" />
            <span className="font-display text-base font-bold">
              {cameras.length === 0 ? "No cameras added yet" : "No matching cameras"}
            </span>
          </div>
          <div className="space-y-3 p-4">
            <p className="text-sm text-foreground/85">
              {cameras.length === 0
                ? "Add a camera using its MJPEG, HLS or snapshot URL, then choose whether to keep it private, share it with your household or share it with selected people."
                : "No cameras match your current search or person filter."}
            </p>
            <div className="flex flex-wrap gap-2">
              {hasGlobalFilter && onClearGlobalFilters && (
                <Button variant="outline" onClick={onClearGlobalFilters}>
                  <X /> Clear filters
                </Button>
              )}
              <Button
                onClick={() => {
                  setEditCam(null);
                  setAddOpen(true);
                }}
              >
                <Plus /> Add camera
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {filteredCameras.map((cam) => (
            <CameraTile
              key={cam.storeKey}
              camera={cam}
              currentUid={currentUid}
              households={householdOptions}
              appUsers={appUsers}
              onEdit={() => {
                setEditCam(cam);
                setAddOpen(true);
              }}
              onDelete={() => {
                void deleteCamera(cam)
                  .then(() => toast.success("Camera removed"))
                  .catch((err) =>
                    toast.error(err instanceof Error ? err.message : "Could not remove camera"),
                  );
              }}
            />
          ))}
        </div>
      )}

      {/* Add / edit dialog */}
      <CameraDialog
        open={addOpen}
        initial={editCam}
        households={householdOptions}
        defaultHouseholdId={activeHouseholdId}
        appUsers={appUsers}
        currentUid={currentUid}
        onClose={() => {
          setAddOpen(false);
          setEditCam(null);
        }}
        onSave={handleSave}
      />
    </div>
  );
}
