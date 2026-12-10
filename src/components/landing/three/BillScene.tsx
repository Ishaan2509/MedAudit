"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  BILL_PX,
  BILL_ROWS,
  CARD_PX,
  FINDINGS,
  OUTCOME_COLOURS,
  ROW_H,
  ROW_TOP,
  ROW_X0,
  ROW_X1,
  drawBeam,
  drawBill,
  drawFindingCard,
  drawSecondaryDoc,
  drawShadow,
} from "./billTextures";

/** World size of the bill sheet. */
const W = 3;
const H = (W * BILL_PX.h) / BILL_PX.w;
const CARD_W = 1.7;
const CARD_H = (CARD_W * CARD_PX.h) / CARD_PX.w;
/** One full scan → findings → reset cycle, in seconds. */
const CYCLE = 9;

const pxY = (py: number) => H / 2 - (py / BILL_PX.h) * H;
const pxX = (px: number) => -W / 2 + (px / BILL_PX.w) * W;
const rowY = (i: number) => pxY(ROW_TOP + i * ROW_H + ROW_H / 2);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);
const easeInOut = (v: number) => {
  const x = clamp01(v);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

/** Beam position over the cycle: sweeps the rows top to bottom between 8% and 55% of the cycle. */
const BEAM_START = 0.08;
const BEAM_END = 0.55;
const BEAM_TOP = pxY(ROW_TOP - 40);
const BEAM_BOTTOM = pxY(ROW_TOP + BILL_ROWS.length * ROW_H + 40);
const beamYAt = (p: number) => BEAM_TOP + (BEAM_BOTTOM - BEAM_TOP) * easeInOut((p - BEAM_START) / (BEAM_END - BEAM_START));
/** Cycle progress at which the beam crosses a given y. */
const passAt = (y: number) => {
  // Invert the eased sweep numerically (cheap: 24 steps, computed once per row).
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const t = BEAM_TOP + (BEAM_BOTTOM - BEAM_TOP) * easeInOut(mid);
    if (t > y) lo = mid;
    else hi = mid;
  }
  return BEAM_START + lo * (BEAM_END - BEAM_START);
};
const RESET_START = 0.9;

function sheetGeometry(w: number, h: number, r: number, depth: number) {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: depth * 0.4, bevelSegments: 2, curveSegments: 6 });
  geometry.translate(0, 0, -depth / 2);
  // Map the front face to the full texture.
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
  uv.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function canvasTexture(canvas: HTMLCanvasElement, anisotropy: number) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function applyEnvironment(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
  const pmrem = new THREE.PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
  room.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      (object.material as THREE.Material).dispose();
    }
  });
  return () => {
    scene.environment = null;
    env.dispose();
  };
}

function Environment() {
  const { gl, scene } = useThree();
  useEffect(() => applyEnvironment(gl, scene), [gl, scene]);
  return null;
}

function createAssets(gl: THREE.WebGLRenderer, font: string, quality: "high" | "low") {
  const anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy());
  const textScale = quality === "high" ? 2 : 1.5;
  const billMap = canvasTexture(drawBill(font, textScale), anisotropy);
  const sheet = sheetGeometry(W, H, 0.08, 0.025);
  // toneMapped: false on printed faces: filmic tone mapping lifts dark ink to grey, which reads as blur.
  const paper = new THREE.MeshStandardMaterial({ map: billMap, roughness: 0.82, metalness: 0, envMapIntensity: 0.25, color: "#d4d4d4", toneMapped: false });
  const edge = new THREE.MeshStandardMaterial({ color: "#e8e3d6", roughness: 0.9 });

  const secondary = new THREE.MeshStandardMaterial({ map: canvasTexture(drawSecondaryDoc(font, textScale), anisotropy), roughness: 0.9 });
  const secondarySheet = sheetGeometry(W * 0.92, H * 0.92, 0.08, 0.02);

  const beamMap = new THREE.CanvasTexture(drawBeam());
  // Normal blending (not additive): additive light just clips to white on the paper and erases the text.
  const beamMat = new THREE.MeshBasicMaterial({ color: "#2fb487", alphaMap: beamMap, transparent: true, depthWrite: false, opacity: 0, toneMapped: false });
  const beamCore = new THREE.MeshBasicMaterial({ color: "#1fa37a", transparent: true, depthWrite: false, opacity: 0, toneMapped: false });

  const shadowMap = new THREE.CanvasTexture(drawShadow());
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, opacity: 0.65 });

  const highlights = FINDINGS.map(
    (finding) => new THREE.MeshBasicMaterial({ color: OUTCOME_COLOURS[finding.outcome].solid, transparent: true, opacity: 0, depthWrite: false }),
  );

  const cardGeometry = sheetGeometry(CARD_W, CARD_H, 0.06, 0.03);
  const cards = FINDINGS.map((finding) => {
    const map = canvasTexture(drawFindingCard(font, finding, textScale), anisotropy);
    return {
      face: new THREE.MeshPhysicalMaterial({ map, color: "#d4d4d4", roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.3, envMapIntensity: 0.3, transparent: true, opacity: 0, toneMapped: false }),
      edge: new THREE.MeshStandardMaterial({ color: OUTCOME_COLOURS[finding.outcome].solid, roughness: 0.5, transparent: true, opacity: 0 }),
    };
  });

  const lines = FINDINGS.map((finding) => {
    const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const material = new THREE.LineBasicMaterial({ color: OUTCOME_COLOURS[finding.outcome].solid, transparent: true, opacity: 0 });
    return new THREE.Line(geometry, material);
  });

  const dustCount = quality === "high" ? 180 : 70;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 9;
    dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 7;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 4 - 0.5;
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dustMaterial = new THREE.PointsMaterial({ color: "#a7d7c5", size: 0.035, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });

  return { billMap, sheet, paper, edge, secondary, secondarySheet, beamMap, beamMat, beamCore, shadowMap, shadowMat, highlights, cardGeometry, cards, lines, dustGeometry, dustMaterial };
}

type Assets = ReturnType<typeof createAssets>;

function disposeAssets(a: Assets) {
  [a.billMap, a.beamMap, a.shadowMap, a.paper.map, a.secondary.map].forEach((t) => t?.dispose());
  [a.sheet, a.secondarySheet, a.cardGeometry, a.dustGeometry].forEach((g) => g.dispose());
  [a.paper, a.edge, a.secondary, a.beamMat, a.beamCore, a.shadowMat, a.dustMaterial, ...a.highlights].forEach((m) => m.dispose());
  a.cards.forEach((c) => {
    c.face.map?.dispose();
    c.face.dispose();
    c.edge.dispose();
  });
  a.lines.forEach((l) => {
    l.geometry.dispose();
    (l.material as THREE.Material).dispose();
  });
}

const PASSES = FINDINGS.map((f) => passAt(rowY(f.row)));
/** Where each finding card settles: stacked down the right edge of the bill, clear of one another. */
const CARD_TARGETS = [
  new THREE.Vector3(W / 2 + 0.05, 1.3, 0.6),
  new THREE.Vector3(W / 2 + 0.25, 0.3, 0.85),
  new THREE.Vector3(W / 2 + 0.1, -0.7, 0.7),
];
const ROW_END = FINDINGS.map((f) => new THREE.Vector3(pxX(ROW_X1) + 0.04, rowY(f.row), 0.03));

type FrameRefs = {
  root: React.RefObject<THREE.Group | null>;
  beam: React.RefObject<THREE.Group | null>;
  beamLight: React.RefObject<THREE.PointLight | null>;
  cardRefs: React.RefObject<(THREE.Group | null)[]>;
  dust: React.RefObject<THREE.Points | null>;
};

/** Advances the scene to time t. Pure function of time, scroll and pointer, so a paused scene stays put. */
function updateFrame(
  t: number,
  a: Assets,
  r: FrameRefs,
  o: { animate: boolean; fit: number; narrow: boolean; scroll: number; pointer: { x: number; y: number } },
) {
  const p = o.animate ? (t % CYCLE) / CYCLE : 0.7;
  const root = r.root.current;
  if (root) {
    const targetRy = -0.26 + o.pointer.x * 0.14;
    const targetRx = 0.1 - o.pointer.y * 0.08 + o.scroll * 0.35;
    root.rotation.y += (targetRy - root.rotation.y) * 0.05;
    root.rotation.x += (targetRx - root.rotation.x) * 0.05;
    root.position.y = (o.animate ? Math.sin(t * 0.6) * 0.05 : 0) + o.scroll * 1.1;
    root.position.x = (o.narrow ? -0.5 : -0.6) * o.fit;
    root.scale.setScalar(o.fit * (1 - o.scroll * 0.08));
  }

  // Scan beam.
  const beamOn = o.animate ? clamp01((p - BEAM_START + 0.03) / 0.05) * (1 - clamp01((p - BEAM_END) / 0.05)) : 0;
  const by = beamYAt(p);
  if (r.beam.current) r.beam.current.position.y = by;
  a.beamMat.opacity = beamOn * 0.3;
  a.beamCore.opacity = beamOn * 0.85;
  if (r.beamLight.current) {
    r.beamLight.current.position.y = by;
    r.beamLight.current.intensity = beamOn * 1.2;
  }

  // Row highlights, cards and connector lines follow the beam.
  const reset = 1 - easeOut((p - RESET_START) / 0.08);
  FINDINGS.forEach((_, i) => {
    const since = o.animate ? p - PASSES[i] : 1;
    a.highlights[i].opacity = easeOut(since / 0.04) * reset * 0.16;
    const lift = easeOut((since - 0.02) / 0.1) * reset;
    const card = r.cardRefs.current[i];
    if (!card) return;
    const start = ROW_END[i];
    const target = CARD_TARGETS[i];
    card.position.set(
      THREE.MathUtils.lerp(start.x - 0.6, target.x, lift),
      THREE.MathUtils.lerp(start.y, target.y, lift) + (o.animate ? Math.sin(t * 0.9 + i) * 0.025 * lift : 0),
      THREE.MathUtils.lerp(0.05, target.z, lift),
    );
    card.rotation.y = THREE.MathUtils.lerp(0, 0.18, lift);
    card.rotation.z = THREE.MathUtils.lerp(0, -0.03 + i * 0.025, lift);
    card.scale.setScalar(0.55 + 0.45 * lift);
    a.cards[i].face.opacity = lift;
    a.cards[i].edge.opacity = lift;
    const line = a.lines[i];
    const position = line.geometry.attributes.position as THREE.BufferAttribute;
    position.setXYZ(0, start.x, start.y, start.z);
    position.setXYZ(1, card.position.x - (CARD_W / 2) * card.scale.x, card.position.y, card.position.z);
    position.needsUpdate = true;
    (line.material as THREE.LineBasicMaterial).opacity = lift * 0.7;
  });

  const dust = r.dust.current;
  if (dust && o.animate) {
    dust.rotation.y = t * 0.02;
    dust.position.y = Math.sin(t * 0.2) * 0.1;
  }
}

type SceneProps = {
  font: string;
  animate: boolean;
  quality: "high" | "low";
  scrollRef: React.RefObject<number>;
  pointerRef: React.RefObject<{ x: number; y: number }>;
  onReady: () => void;
  onFps: (fps: number) => void;
};

function Bill({ font, animate, quality, scrollRef, pointerRef, onReady, onFps }: SceneProps) {
  const { gl, viewport, size } = useThree();
  const root = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Group>(null);
  const beamLight = useRef<THREE.PointLight>(null);
  const cardRefs = useRef<(THREE.Group | null)[]>([]);
  const dust = useRef<THREE.Points>(null);
  const ready = useRef(false);
  const fpsWindow = useRef({ start: 0, last: 0, frames: 0, reported: false });

  const assets = useMemo(() => createAssets(gl, font, quality), [font, gl, quality]);
  useEffect(() => () => disposeAssets(assets), [assets]);

  // Fit the composition to the canvas: the bill plus the cards that fly out to its right.
  const fit = Math.min(1.05, viewport.width / (size.width < 520 ? 4.6 : 5.5), viewport.height / 5.3);
  const narrow = size.width < 520;

  useFrame((state) => {
    updateFrame(state.clock.elapsedTime, assets, { root, beam, beamLight, cardRefs, dust }, {
      animate,
      fit,
      narrow,
      scroll: scrollRef.current ?? 0,
      pointer: pointerRef.current ?? { x: 0, y: 0 },
    });

    // First rendered frame: let the page cross-fade from the HTML illustration.
    if (!ready.current) {
      ready.current = true;
      onReady();
    }

    // Frame-rate check: measured once, over two seconds after a short warm-up.
    if (animate) {
      const w = fpsWindow.current;
      const now = performance.now();
      if (!w.reported) {
        // A long gap means the tab was in the background, not that the device is slow: measure again.
        if (w.last && now - w.last > 1000) {
          w.start = 0;
          w.frames = 0;
        }
        w.last = now;
        if (w.start === 0) w.start = now + 1200;
        else if (now >= w.start) {
          w.frames += 1;
          if (now - w.start >= 2000) {
            w.reported = true;
            onFps((w.frames * 1000) / (now - w.start));
          }
        }
      }
    }
  });

  return (
    <group ref={root}>
      <points ref={dust} geometry={assets.dustGeometry} material={assets.dustMaterial} />

      {/* Discharge summary behind the bill. */}
      <mesh geometry={assets.secondarySheet} material={[assets.secondary, assets.edge]} position={[-0.75, 0.35, -0.55]} rotation={[0, 0, 0.09]} />

      <group>
        {/* Fake soft shadow cast onto the space behind the sheet. */}
        <mesh material={assets.shadowMat} position={[0.25, -0.3, -0.32]} scale={[W * 1.5, H * 1.35, 1]}>
          <planeGeometry />
        </mesh>
        <mesh geometry={assets.sheet} material={[assets.paper, assets.edge]} />

        {FINDINGS.map((finding, i) => (
          <mesh
            key={finding.row}
            material={assets.highlights[i]}
            position={[(pxX(ROW_X0) + pxX(ROW_X1)) / 2, rowY(finding.row), 0.0285]}
            scale={[pxX(ROW_X1) - pxX(ROW_X0) + 0.12, (ROW_H / BILL_PX.h) * H * 0.86, 1]}
          >
            <planeGeometry />
          </mesh>
        ))}

        <group ref={beam} position={[0, BEAM_TOP, 0.04]}>
          <mesh material={assets.beamMat} scale={[W * 1.04, 0.42, 1]}>
            <planeGeometry />
          </mesh>
          <mesh material={assets.beamCore} scale={[W * 1.04, 0.01, 1]} position={[0, 0, 0.002]}>
            <planeGeometry />
          </mesh>
        </group>
        <pointLight ref={beamLight} color="#7fe6c2" intensity={0} distance={2.2} decay={2} position={[0, BEAM_TOP, 0.5]} />

        {assets.lines.map((line, i) => (
          <primitive key={i} object={line} />
        ))}

        {FINDINGS.map((finding, i) => (
          <group
            key={finding.row}
            ref={(g) => {
              cardRefs.current[i] = g;
            }}
          >
            <mesh geometry={assets.cardGeometry} material={[assets.cards[i].face, assets.cards[i].edge]} />
          </group>
        ))}
      </group>
    </group>
  );
}

export type BillSceneProps = Omit<SceneProps, "quality"> & {
  quality: "high" | "low";
  running: boolean;
  onContextLost: () => void;
};

/** The hero's WebGL canvas. Decorative only: every word it shows also exists as HTML on the page. */
export default function BillScene({ running, quality, onContextLost, ...props }: BillSceneProps) {
  return (
    <Canvas
      aria-hidden="true"
      dpr={quality === "high" ? [1, 2] : [1, 1.75]}
      frameloop={running ? (props.animate ? "always" : "demand") : "never"}
      camera={{ position: [0, 0, 11], fov: 30, near: 0.1, far: 50 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance", stencil: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        gl.domElement.addEventListener("webglcontextlost", (event) => {
          event.preventDefault();
          onContextLost();
        });
      }}
      style={{ pointerEvents: "none" }}
    >
      <Environment />
      <hemisphereLight args={["#eaf6ef", "#0b2620", 0.55]} />
      <directionalLight position={[4, 5, 6]} intensity={1.6} color="#fff4e4" />
      <directionalLight position={[-6, -2, -3]} intensity={0.9} color="#5fc9a3" />
      <Bill {...props} quality={quality} />
    </Canvas>
  );
}
