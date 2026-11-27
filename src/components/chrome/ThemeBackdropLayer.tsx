import { useAppearance } from "@/hooks/useAppearance";

const AURORA_SHAPES = [
  { left: "8%", top: "16%", size: 14, delay: "0s", duration: "13s", color: "hsl(258 78% 62% / 0.24)", rotate: 45 },
  { left: "84%", top: "18%", size: 18, delay: "1.8s", duration: "16s", color: "hsl(338 78% 58% / 0.22)", rotate: 12 },
  { left: "16%", top: "64%", size: 12, delay: "3.2s", duration: "14s", color: "hsl(178 72% 48% / 0.22)", rotate: 30 },
  { left: "78%", top: "70%", size: 16, delay: "0.9s", duration: "17s", color: "hsl(40 92% 54% / 0.24)", rotate: 45 },
  { left: "52%", top: "38%", size: 10, delay: "2.4s", duration: "15s", color: "hsl(210 86% 62% / 0.22)", rotate: 20 },
  { left: "34%", top: "82%", size: 14, delay: "4.1s", duration: "18s", color: "hsl(292 72% 62% / 0.20)", rotate: 45 },
];

/**
 * Full-viewport ambient backdrop rendered behind app content for the 5 full-experience themes.
 * Strictly pointer-events-none and compositor-only (transform + opacity).
 */
export function ThemeBackdropLayer() {
  const { theme } = useAppearance();
  const style = theme.uiStyle ?? "classic";

  if (style === "classic") return null;

  if (style === "nordic") {
    return (
      <div
        aria-hidden="true"
        className="theme-backdrop-layer pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div
          className="absolute inset-0 opacity-[0.42] dark:opacity-[0.22]"
          style={{
            backgroundImage:
              "linear-gradient(to right, hsl(var(--primary) / 0.06) 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--primary) / 0.05) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />
        <div
          className="absolute inset-x-0 top-0 h-44"
          style={{
            background: "linear-gradient(180deg, hsl(var(--primary) / 0.07), transparent 100%)",
          }}
        />
      </div>
    );
  }

  if (style === "atelier") {
    return (
      <div
        aria-hidden="true"
        className="theme-backdrop-layer pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 80% 45% at 50% 0%, hsl(var(--gold) / 0.10), transparent 70%), radial-gradient(ellipse 65% 40% at 100% 100%, hsl(var(--primary) / 0.08), transparent 72%)",
          }}
        />
        <div className="mx-auto h-full max-w-screen-xl border-x border-foreground/[0.06]" />
      </div>
    );
  }

  if (style === "obsidian") {
    return (
      <div
        aria-hidden="true"
        className="theme-backdrop-layer pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div
          className="theme-obsidian-orb absolute -left-[12%] top-[8%] h-[42vh] w-[62vw] rounded-full blur-3xl"
          style={{
            background: "radial-gradient(circle, hsl(168 78% 42% / 0.22), transparent 68%)",
          }}
        />
        <div
          className="theme-obsidian-orb-alt absolute -right-[10%] bottom-[12%] h-[46vh] w-[58vw] rounded-full blur-3xl"
          style={{
            background: "radial-gradient(circle, hsl(196 84% 48% / 0.18), transparent 68%)",
          }}
        />
      </div>
    );
  }

  if (style === "pop_press") {
    return (
      <div
        aria-hidden="true"
        className="theme-backdrop-layer pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div
          className="absolute inset-0 opacity-[0.38] dark:opacity-[0.18]"
          style={{
            backgroundImage: "radial-gradient(hsl(var(--primary) / 0.22) 1.25px, transparent 1.25px)",
            backgroundSize: "18px 18px",
          }}
        />
        <div
          className="theme-pop-badge absolute -right-10 top-24 h-36 w-36 rotate-12 rounded-2xl border-2 border-primary/15"
          style={{ background: "hsl(var(--gold) / 0.14)" }}
        />
        <div
          className="theme-pop-badge-alt absolute -left-8 bottom-28 h-28 w-28 -rotate-6 rounded-xl border-2 border-gold/25"
          style={{ background: "hsl(var(--primary) / 0.10)" }}
        />
      </div>
    );
  }

  // aurora_play
  return (
    <div
      aria-hidden="true"
      className="theme-backdrop-layer pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div
        className="theme-aurora-ribbon absolute -left-[20%] -top-[10%] h-[55vh] w-[140%] blur-3xl"
        style={{
          background:
            "linear-gradient(110deg, transparent 12%, hsl(258 76% 62% / 0.22) 34%, hsl(178 74% 52% / 0.18) 54%, hsl(338 78% 58% / 0.20) 76%, transparent 92%)",
        }}
      />
      <div
        className="theme-aurora-ribbon-alt absolute -right-[15%] bottom-[6%] h-[44vh] w-[125%] blur-3xl"
        style={{
          background:
            "linear-gradient(250deg, transparent 10%, hsl(40 92% 58% / 0.18) 36%, hsl(268 74% 62% / 0.20) 64%, transparent 90%)",
        }}
      />
      {AURORA_SHAPES.map((shape, index) => (
        <span
          key={index}
          className="theme-aurora-float absolute rounded-[4px]"
          style={{
            left: shape.left,
            top: shape.top,
            width: shape.size,
            height: shape.size,
            background: shape.color,
            border: "1px solid hsl(var(--primary) / 0.22)",
            transform: `rotate(${shape.rotate}deg)`,
            animationDuration: shape.duration,
            animationDelay: shape.delay,
          }}
        />
      ))}
    </div>
  );
}
