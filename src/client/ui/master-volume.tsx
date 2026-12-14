import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
} from "react";
import { createRoot, type Root } from "react-dom/client";
import { MAX_MASTER } from "../constants";
import { findFiberProps } from "../fiber";
import { resetAllBoosts, setLimiter, setMaster } from "../settings";
import { useSettings } from "./hooks";
import { heading, hint, textButton } from "./styles";

const LABEL = "Master volume (all voices)";

const panel: CSSProperties = {
  position: "absolute",
  top: "calc(100% + 8px)",
  right: 0,
  zIndex: 50,
  width: 240,
  display: "grid",
  gap: 8,
  padding: 12,
  background: "var(--popover)",
  color: "var(--popover-foreground)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius, 8px)",
  boxShadow: "0 8px 24px rgb(0 0 0 / 0.25)",
};

const row: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "baseline",
};

// three faders, so it does not look like Sharkord's speaker button next to it
const FaderIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M5 3v7M5 14v7M12 3v11M12 18v3M19 3v3M19 10v11M3 14h4M10 18h4M17 6h4" />
  </svg>
);

const check: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  fontSize: 12,
  cursor: "pointer",
};

/**
 * Content of the popover. It repeats the controls of the settings page, which
 * Sharkord only shows with the "use plugins" permission.
 */
const MasterPanel = () => {
  const { master, limiter, boosts } = useSettings();
  const boosted = Object.keys(boosts).length;

  const onChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      setMaster(Number(event.target.value)),
    [],
  );

  const onLimiterChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setLimiter(event.target.checked),
    [],
  );

  return (
    <>
      <div style={row}>
        <span style={heading}>Master volume</span>
        <span style={hint}>{master}%</span>
      </div>
      <input
        type="range"
        min={0}
        max={MAX_MASTER}
        step={1}
        value={master}
        onChange={onChange}
        aria-label={LABEL}
        style={{
          width: "100%",
          accentColor: "var(--primary)",
          cursor: "pointer",
        }}
      />
      <p style={hint}>
        Scales every voice. Each person's own volume stays as set.
      </p>
      {master < MAX_MASTER && (
        <button
          type="button"
          style={textButton}
          onClick={() => setMaster(MAX_MASTER)}
        >
          Back to 100%
        </button>
      )}
      <label style={check}>
        <input
          type="checkbox"
          checked={limiter}
          onChange={onLimiterChange}
          style={{ margin: 0, accentColor: "var(--primary)" }}
        />
        Limiter for audio above 100%
      </label>
      {boosted > 0 && (
        <button type="button" style={textButton} onClick={resetAllBoosts}>
          Reset volumes above 100% ({boosted})
        </button>
      )}
    </>
  );
};

const MasterVolumeControl = ({ className }: { className: string }) => {
  const { master } = useSettings();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;

      setOpen(false);
      button.current?.focus();
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  return (
    <div ref={root} style={{ position: "relative", display: "flex" }}>
      <button
        ref={button}
        type="button"
        title={LABEL}
        aria-label={LABEL}
        aria-expanded={open}
        // Sharkord's classes of the button next to it, so both look the same
        className={className}
        style={{ gap: 4, fontSize: 12, cursor: "pointer" }}
        onClick={() => setOpen((value) => !value)}
      >
        <FaderIcon />
        {master < MAX_MASTER && <span>{master}%</span>}
      </button>

      {open && (
        <div role="dialog" aria-label={LABEL} style={panel}>
          <MasterPanel />
        </div>
      )}
    </div>
  );
};

/** Sharkord's volume list button in the header of the current voice channel */
const findVolumeListButton = () => {
  const buttons = document.querySelectorAll<HTMLButtonElement>(
    'button[aria-haspopup="dialog"][aria-label]',
  );

  for (const button of buttons) {
    if (!button.querySelector("svg.lucide-volume-2, svg.lucide-volume2")) {
      continue;
    }

    // the volume buttons on cards belong to a volume key, this one to a channel
    const props = findFiberProps(
      button,
      (p) => typeof p.channelId === "number" || typeof p.volumeKey === "string",
      60,
    );

    if (typeof props?.channelId === "number") return button;
  }

  return undefined;
};

/**
 * Puts the master volume next to Sharkord's volume button, which only exists
 * while the user is in a voice channel. A plugin slot would be the usual way,
 * but Sharkord renders those only for users with the "use plugins" permission,
 * which members do not have by default.
 */
const createMasterControl = () => {
  let mounted: { anchor: Element; host: HTMLElement; root: Root } | undefined;
  let observer: MutationObserver | undefined;
  let scanQueued = false;

  const unmount = () => {
    if (!mounted) return;

    mounted.root.unmount();
    mounted.host.remove();
    mounted = undefined;
  };

  const scan = () => {
    scanQueued = false;

    if (!observer) return;
    if (mounted?.anchor.isConnected && mounted.host.isConnected) return;

    unmount();

    const anchor = findVolumeListButton();

    if (!anchor) return;

    const host = document.createElement("span");
    host.setAttribute("data-gainshark", "master");
    host.style.display = "flex";
    anchor.after(host);

    const root = createRoot(host);
    root.render(<MasterVolumeControl className={anchor.className} />);
    mounted = { anchor, host, root };
  };

  const queueScan = () => {
    if (scanQueued) return;

    scanQueued = true;
    queueMicrotask(scan);
  };

  const start = () => {
    if (observer) return;

    observer = new MutationObserver(queueScan);
    observer.observe(document.body, { childList: true, subtree: true });
    queueScan();
  };

  const stop = () => {
    observer?.disconnect();
    observer = undefined;
    unmount();
  };

  return { start, stop };
};

export { createMasterControl, MasterPanel };
