"use client";
import { useEffect } from "react";
import "@/lib/pwa"; // starts listening for the install prompt as early as possible

export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => { /* the site works without it */ });
  }, []);
  return null;
}
