import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { detectBrowserLang } from "./i18n";
import "./Overlay.css";

interface FreezeOverlayPayload {
  seq: number;
  visible: boolean;
  phase: "freezing" | "done" | "warn" | string;
  title: string;
  subtitle: string;
}

declare global {
  interface Window {
    __setFreezeOverlay?: (payload: FreezeOverlayPayload) => void;
  }
}

const isTauriEnv = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const isRuPreview = detectBrowserLang() === "ru";
const previewPayload: FreezeOverlayPayload = {
  seq: 1,
  visible: true,
  phase: "freezing",
  title: isRuPreview ? "Обнаружен VPN" : "VPN detected",
  subtitle: isRuPreview ? "Перехожу в другой режим" : "Switching network mode",
};

const emptyPayload: FreezeOverlayPayload = {
  seq: 0,
  visible: false,
  phase: "freezing",
  title: "",
  subtitle: "",
};

export function Overlay() {
  const [data, setData] = useState<FreezeOverlayPayload>(() =>
    isTauriEnv() ? emptyPayload : previewPayload
  );
  const lastSeqRef = useRef<number>(0);

  useEffect(() => {
    let cancelled = false;

    const applyIfNewer = (payload: FreezeOverlayPayload | null | undefined) => {
      if (cancelled || !payload) return;
      const incomingSeq = typeof payload.seq === "number" ? payload.seq : 0;
      if (incomingSeq < lastSeqRef.current) return;
      lastSeqRef.current = incomingSeq;
      setData(payload);
    };

    window.__setFreezeOverlay = applyIfNewer;

    if (!isTauriEnv()) {
      return () => {
        cancelled = true;
        delete window.__setFreezeOverlay;
      };
    }

    invoke<FreezeOverlayPayload>("get_freeze_overlay_state")
      .then((initial) => applyIfNewer(initial))
      .catch(() => {});

    const unlistenPromise = listen<FreezeOverlayPayload>("freeze-overlay", (e) => {
      applyIfNewer(e.payload);
    });
    return () => {
      cancelled = true;
      delete window.__setFreezeOverlay;
      unlistenPromise.then((u) => u());
    };
  }, []);

  const isDiag = data.phase === "diag";

  return (
    <div className={`frostRoot ${data.visible ? "shown" : ""} ${isDiag ? "isDiag" : ""}`}>
      <div className={`frostTextWrap ${isDiag ? "diagCard" : ""}`}>
        {isDiag && <div className="frostBadge">LunaPatcher</div>}
        <div className="frostTitle">{data.title}</div>
        {data.subtitle && <div className="frostSubtitle">{data.subtitle}</div>}
      </div>
    </div>
  );
}
