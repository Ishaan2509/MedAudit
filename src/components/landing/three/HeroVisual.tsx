"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";

const BillScene = dynamic(() => import("./BillScene"), { ssr: false });

type Mode = "pending" | "3d" | "fallback";
type Quality = "high" | "low";

/**
 * Decides whether this device should get the WebGL scene. Anything doubtful gets the HTML illustration:
 * no WebGL, a software renderer, data-saver, or a very low-end device.
 */
function detect(): { ok: false } | { ok: true; quality: Quality } {
  try {
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    if (nav.connection?.saveData) return { ok: false };
    const cores = nav.hardwareConcurrency ?? 4;
    // Safari and Firefox do not report memory; assume a capable device and let the frame-rate check correct it.
    const memory = nav.deviceMemory ?? 8;
    if (cores <= 2 || memory < 2) return { ok: false };

    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return { ok: false };
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(renderer)) return { ok: false };

    const small = window.matchMedia("(max-width: 767px)").matches;
    return { ok: true, quality: small || cores <= 4 || memory <= 4 ? "low" : "high" };
  } catch {
    return { ok: false };
  }
}

/**
 * Hero visual: the interactive 3D bill scan where the device can handle it, otherwise the static HTML
 * illustration passed in as `fallback`. The fallback is always rendered first (and stays in the
 * accessibility tree), so the page never depends on WebGL to make sense.
 */
export function HeroVisual({ fallback }: { fallback: React.ReactNode }) {
  const [mode, setMode] = useState<Mode>("pending");
  const [quality, setQuality] = useState<Quality>("high");
  const [font, setFont] = useState("sans-serif");
  const [animate, setAnimate] = useState(true);
  const [ready, setReady] = useState(false);
  const [running, setRunning] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const scrollRef = useRef(0);
  const pointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    let cancelled = false;
    // Detect after first paint so it never delays hydration of the hero text.
    const frame = requestAnimationFrame(() => {
      const result = detect();
      if (!result.ok) {
        setMode("fallback");
        return;
      }
      setQuality(result.quality);
      setAnimate(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      const root = box.current?.closest(".landing-root") ?? document.body;
      const family = getComputedStyle(root).fontFamily || "sans-serif";
      // Build the scene once fonts are in and the hero text has finished its entrance, so the one-off
      // setup work (textures, shaders) never stutters that animation.
      Promise.all([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, Math.max(0, 900 - performance.now())))]).then(() => {
        if (cancelled) return;
        setFont(family);
        setMode("3d");
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, []);

  // Pause rendering whenever the hero is off-screen or the tab is hidden.
  useEffect(() => {
    if (mode !== "3d" || !box.current) return;
    const el = box.current;
    let visible = true;
    const update = () => setRunning(visible && document.visibilityState === "visible");
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [mode]);

  // Scroll progress through the hero (0 → 1) and a gentle pointer parallax, both read inside the render loop.
  useEffect(() => {
    if (mode !== "3d" || !box.current) return;
    const section = box.current.closest("section") ?? box.current;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = section.getBoundingClientRect();
        scrollRef.current = Math.min(1, Math.max(0, -rect.top / Math.max(1, rect.height)));
      });
    };
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointerRef.current = { x: (event.clientX / window.innerWidth) * 2 - 1, y: (event.clientY / window.innerHeight) * 2 - 1 };
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [mode]);

  const onReady = useCallback(() => setReady(true), []);
  const onFps = useCallback((fps: number) => {
    if (fps < 24) setMode("fallback");
    else if (fps < 40) setQuality("low");
  }, []);
  const onContextLost = useCallback(() => setMode("fallback"), []);

  const show3d = mode === "3d" && ready;

  // While the 3D scene is possible (pending or running) the box has a fixed height, so the canvas never
  // shifts the layout; only devices that end up on the HTML illustration get its natural height.
  const fixed = mode !== "fallback";

  return (
    <div ref={box} className={`relative ${fixed ? "h-[440px] sm:h-[540px] lg:h-[600px]" : ""}`} data-hero-visual={mode}>
      <div
        className={`transition-opacity duration-700 ease-out motion-reduce:transition-none ${show3d ? "opacity-0" : "opacity-100"} ${
          fixed ? "absolute inset-x-0 top-0 max-h-full overflow-hidden [mask-image:linear-gradient(to_bottom,#000_80%,transparent)]" : ""
        }`}
      >
        {fallback}
      </div>
      {mode === "3d" ? (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-x-6 -inset-y-10 transition-opacity duration-1000 ease-out motion-reduce:transition-none sm:-inset-x-10 lg:-left-16 lg:-right-24 ${show3d ? "opacity-100" : "opacity-0"}`}
        >
          <BillScene
            font={font}
            animate={animate}
            quality={quality}
            running={running}
            scrollRef={scrollRef}
            pointerRef={pointerRef}
            onReady={onReady}
            onFps={onFps}
            onContextLost={onContextLost}
          />
        </div>
      ) : null}
    </div>
  );
}
