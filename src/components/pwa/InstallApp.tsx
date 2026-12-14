"use client";
// "Install app" button. Browsers with an install prompt use it; iPhone, iPad and Mac Safari have none, so the
// button shows the steps instead. Hidden once installed, and where installing is not possible.
import { useState } from "react";
import { Download } from "lucide-react";
import { promptInstall, useInstallState, type InstallState } from "@/lib/pwa";

export const INSTALL_STEPS: Partial<Record<InstallState, string>> = {
  ios: "In Safari, tap the Share button, then “Add to Home Screen”.",
  "mac-safari": "In Safari’s File menu, choose “Add to Dock”.",
  manual: "Open your browser’s menu and choose “Install app” or “Add to Home screen”. If neither is there, try Chrome or Edge.",
};

export function InstallApp({ className = "", showManual = false }: { className?: string; showManual?: boolean }) {
  const state = useInstallState();
  const [open, setOpen] = useState(false);
  if (state === "unknown" || state === "installed" || (state === "manual" && !showManual)) return null;
  return (
    <div>
      <button type="button" aria-expanded={state === "prompt" ? undefined : open}
        onClick={() => (state === "prompt" ? void promptInstall() : setOpen((value) => !value))}
        className={`inline-flex items-center gap-2 rounded-xl border border-[#dce7e1] bg-white px-3 py-2 text-xs font-semibold text-[#1e7a5f] ${className}`}>
        <Download size={14} aria-hidden="true" /> Install app
      </button>
      {open && state !== "prompt" ? <p role="status" className="mt-2 max-w-xs text-xs leading-5 text-[#52635d]">{INSTALL_STEPS[state]}</p> : null}
    </div>
  );
}
