// BouncyDupesR3F.jsx
// npm i three @react-three/fiber @react-three/drei @react-three/rapier

import React, { Suspense, useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, useEnvironment } from "@react-three/drei";
import { Physics, RigidBody, CuboidCollider, BallCollider } from "@react-three/rapier";
import CameraDebugger from "./CameraDebugger";

const HDR_URL = "/asset/university_workshop_2k.hdr";

const SHAPES = [
  { key: "sphere", label: "Sphere (default)" },
  { key: "cube", label: "Cube" },
  { key: "ico", label: "Icosahedron" },
];

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function randomInRange(min, max) {
  return min + Math.random() * (max - min);
}
function randomUnit2D() {
  const a = Math.random() * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
}
function makeId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** binds r3f camera to a ref */
function CameraRefBinder({ cameraRef }) {
  const { camera } = useThree();
  useEffect(() => {
    cameraRef.current = camera;
  }, [camera, cameraRef]);
  return null;
}

/** set initial camera once and seed poseRef */
function FixedCameraStartOnce({ controlsRef, cameraPoseRef }) {
  const { camera } = useThree();
  const didInit = useRef(false);

  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;

    camera.position.set(-7.01202024676331, 2.204878946110199, 1.5637048582775581);
    camera.zoom = 1;
    camera.updateProjectionMatrix();

    const ctrls = controlsRef.current;
    if (ctrls) {
      ctrls.target.set(0, 0.75, 0);
      ctrls.update();

      cameraPoseRef.current.position.copy(camera.position);
      cameraPoseRef.current.zoom = camera.zoom;
      cameraPoseRef.current.target.copy(ctrls.target);
    }
  }, [camera, controlsRef, cameraPoseRef]);

  return null;
}

/** track pose while orbit controls move */
function ControlsPoseTracker({ controlsRef, cameraRef, cameraPoseRef, snapshotPose }) {
  const lastLogAt = useRef(0);

  useEffect(() => {
    const ctrls = controlsRef.current;
    if (!ctrls) return;

    const onStart = () => snapshotPose("ORBIT start");
    const onEnd = () => snapshotPose("ORBIT end");
    const onChange = () => {
      const cam = cameraRef.current;
      if (!cam) return;

      cameraPoseRef.current.position.copy(cam.position);
      cameraPoseRef.current.zoom = cam.zoom;
      cameraPoseRef.current.target.copy(ctrls.target);

      const now = performance.now();
      if (now - lastLogAt.current > 200) {
        lastLogAt.current = now;
        snapshotPose("ORBIT change (throttled)");
      }
    };

    ctrls.addEventListener("start", onStart);
    ctrls.addEventListener("change", onChange);
    ctrls.addEventListener("end", onEnd);

    return () => {
      ctrls.removeEventListener("start", onStart);
      ctrls.removeEventListener("change", onChange);
      ctrls.removeEventListener("end", onEnd);
    };
  }, [controlsRef, cameraRef, cameraPoseRef, snapshotPose]);

  return null;
}

function HdrIfAvailable({ url }) {
  const { scene } = useThree();
  const [ok, setOk] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch(url);
        const ct = r.headers.get("content-type") || "";
        const valid = r.ok && !ct.includes("text/html");
        if (!alive) return;
        setOk(valid);
        if (!valid) console.warn("[BouncyDupesR3F] HDR not available or invalid. Using standard lights.");
      } catch {
        if (!alive) return;
        setOk(false);
        console.warn("[BouncyDupesR3F] HDR fetch failed. Using standard lights.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [url]);

  return ok ? <ApplyEnv url={url} scene={scene} /> : null;
}

function ApplyEnv({ url, scene }) {
  const env = useEnvironment({ files: url });
  useEffect(() => {
    if (!env) return;
    const prev = scene.environment;
    scene.environment = env;
    return () => {
      scene.environment = prev;
    };
  }, [env, scene]);
  return null;
}

function BoundsWalls({ bounds, thickness = 0.3 }) {
  const h = 2.5;
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[bounds, thickness, bounds]} position={[0, 0, 0]} restitution={1.0} friction={0} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[bounds, thickness, bounds]} position={[0, h * 2, 0]} restitution={1.0} friction={0} />
      </RigidBody>

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[thickness, h, bounds]} position={[bounds, h, 0]} restitution={1.0} friction={0} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[thickness, h, bounds]} position={[-bounds, h, 0]} restitution={1.0} friction={0} />
      </RigidBody>

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[bounds, h, thickness]} position={[0, h, bounds]} restitution={1.0} friction={0} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[bounds, h, thickness]} position={[0, h, -bounds]} restitution={1.0} friction={0} />
      </RigidBody>
    </>
  );
}

function MeshForShape({ shapeKey, onMeshDown, onMeshUp }) {
  if (shapeKey === "cube") {
    return (
      <mesh onPointerDown={onMeshDown} onPointerUp={onMeshUp} onPointerLeave={onMeshUp}>
        <boxGeometry args={[1.2, 1.2, 1.2]} />
        <meshStandardMaterial metalness={0.4} roughness={0.25} />
      </mesh>
    );
  }

  if (shapeKey === "ico") {
    return (
      <mesh onPointerDown={onMeshDown} onPointerUp={onMeshUp} onPointerLeave={onMeshUp}>
        <icosahedronGeometry args={[0.85, 0]} />
        <meshStandardMaterial metalness={0.05} roughness={0.55} wireframe />
      </mesh>
    );
  }

  return (
    <mesh onPointerDown={onMeshDown} onPointerUp={onMeshUp} onPointerLeave={onMeshUp}>
      <sphereGeometry args={[0.85, 32, 32]} />
      <meshPhysicalMaterial metalness={0.1} roughness={0.15} clearcoat={0.8} clearcoatRoughness={0.2} />
    </mesh>
  );
}

function BouncyItem({ item, onDuplicate }) {
  const bodyRef = useRef(null);
  const lastClickAt = useRef(0);

  useEffect(() => {
    const rb = bodyRef.current;
    if (!rb) return;
    rb.setLinvel({ x: item.vel[0], y: 0, z: item.vel[2] }, true);
    rb.setEnabledTranslations(true, false, true, true);
    rb.setEnabledRotations(false, false, false, true);
  }, [item.vel]);

  const baseRadius = 0.6;
  const radius = baseRadius * item.scale;

  return (
    <RigidBody ref={bodyRef} type="dynamic" colliders={false} position={item.pos} canSleep={false}>
      <BallCollider args={[radius]} restitution={1.0} friction={0} />

      <group scale={[item.scale, item.scale, item.scale]}>
        <MeshForShape
          shapeKey={item.shapeKey}
          onMeshDown={(e) => {
            e.stopPropagation();

            // local gate (helps, but main gate is in parent)
            const now = performance.now();
            if (now - lastClickAt.current < 120) return;
            lastClickAt.current = now;

            onDuplicate(item.id);
          }}
          onMeshUp={(e) => {
            e.stopPropagation();
          }}
        />
      </group>
    </RigidBody>
  );
}

export default function BouncyDupesR3F({
  className = "",
  heightClass = "h-[520px]",
  bounds = 5,
  speed = 1.2,
  maxObjects = 80,
}) {
  const [selectedKey, setSelectedKey] = useState(SHAPES[0].key);
  const [useHdr, setUseHdr] = useState(true);
  const [controlsEnabled, setControlsEnabled] = useState(false);
  const [showControlsUI, setShowControlsUI] = useState(true);

  const controlsRef = useRef(null);
  const cameraRef = useRef(null);

  const cameraPoseRef = useRef({
    position: new THREE.Vector3(),
    zoom: 1,
    target: new THREE.Vector3(),
  });

  const lastDupAtRef = useRef(0);

  const [items, setItems] = useState(() => [
    {
      id: makeId(),
      shapeKey: SHAPES[0].key,
      scale: 1,
      pos: [randomInRange(-bounds * 0.6, bounds * 0.6), 0.75, randomInRange(-bounds * 0.6, bounds * 0.6)],
      vel: randomUnit2D().multiplyScalar(speed).toArray(),
    },
  ]);

  // --- DEBUG ---
  const DEBUG_CAM = true;
  const fmt3 = (n) => Number(n.toFixed(3));
  const fmtV3 = (v) => [fmt3(v.x), fmt3(v.y), fmt3(v.z)];

  const snapshotPose = useCallback(
    (tag) => {
      if (!DEBUG_CAM) return;
      const cam = cameraRef.current;
      const ctrls = controlsRef.current;
      if (!cam || !ctrls) return;

      console.log(`[CamDBG] ${tag}`, {
        enabledProp: controlsEnabled,
        ctrlsEnabled: ctrls.enabled,
        damping: ctrls.enableDamping,
        pos: fmtV3(cam.position),
        zoom: fmt3(cam.zoom),
        target: fmtV3(ctrls.target),
      });
    },
    [controlsEnabled]
  );

  // apply selected shape to all
  const applyShapeToAll = useCallback((nextKey) => {
    setSelectedKey(nextKey);
    setItems((prev) => prev.map((it) => ({ ...it, shapeKey: nextKey })));
  }, []);

  // duplicate/shrink handler (single-source gate here)
  const onDuplicate = useCallback(
    (id) => {
      const now = performance.now();
      if (now - lastDupAtRef.current < 120) return;
      lastDupAtRef.current = now;

      setItems((prev) => {
        const idx = prev.findIndex((x) => x.id === id);
        if (idx === -1) return prev;

        const clicked = prev[idx];
        if (clicked.scale <= 0.2) return prev;

        const nextScale = Number(clamp(clicked.scale - 0.2, 0.2, 1).toFixed(2));

        const updated = [...prev];
        updated[idx] = { ...clicked, scale: nextScale };

        if (updated.length >= maxObjects) return updated;

        const [x, y, z] = clicked.pos;
        const jitter = 0.6;
        const nx = clamp(x + randomInRange(-jitter, jitter), -bounds * 0.7, bounds * 0.7);
        const nz = clamp(z + randomInRange(-jitter, jitter), -bounds * 0.7, bounds * 0.7);

        updated.push({
          id: makeId(),
          shapeKey: clicked.shapeKey,
          scale: nextScale,
          pos: [nx, y, nz],
          vel: randomUnit2D().multiplyScalar(speed).toArray(),
        });

        console.log(`[CamDBG] DUPLICATE id=${id} count ${prev.length} -> ${updated.length}`);
        return updated;
      });
    },
    [bounds, speed, maxObjects]
  );

  
  // If pointerdown hits a mesh, temporarily disable OrbitControls *synchronously* for this event.
  const disableControlsForThisPointerDown = useCallback((e) => {
    const ctrls = controlsRef.current;
    if (!ctrls) return;

    const hit = e?.intersections?.length > 0;
    if (!hit) return;

    // disable immediately so OrbitControls won't start for this pointerdown
    const prev = ctrls.enabled;
    ctrls.enabled = false;

    // restore at end of current call stack (so dragging empty space still works next time)
    queueMicrotask(() => {
      // only restore if user still wants controls on
      ctrls.enabled = prev && controlsEnabled;
    });
  }, [controlsEnabled]);

  return (
    <div className={`relative w-full ${heightClass} ${className}`}>
      <div className="absolute left-3 top-3 z-20 rounded-xl bg-black/60 px-3 py-2 text-white shadow-lg backdrop-blur">
        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-white/90">
          <input
            id="showControlsUI"
            type="checkbox"
            className="h-4 w-4 accent-white"
            checked={showControlsUI}
            onChange={(e) => setShowControlsUI(e.target.checked)}
          />
          <span>{showControlsUI ? "Hide Controls" : "Show Controls"}</span>
        </label>
      </div>

      {showControlsUI && (
        <div className="absolute left-3 top-14 z-10 rounded-xl bg-black/60 p-3 text-white shadow-lg backdrop-blur">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="text-sm font-semibold">Object</div>
              <select
                className="rounded-lg bg-white/10 px-3 py-2 text-sm outline-none ring-1 ring-white/20 hover:bg-white/15 focus:ring-2 focus:ring-white/40"
                value={selectedKey}
                onChange={(e) => applyShapeToAll(e.target.value)}
              >
                {SHAPES.map((s) => (
                  <option key={s.key} value={s.key} className="bg-zinc-900">
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-white/80">
              <input
                id="controlsEnabled"
                type="checkbox"
                className="h-4 w-4 accent-white"
                checked={controlsEnabled}
                onChange={(e) => {
                  const next = e.target.checked;
                  const cam = cameraRef.current;
                  const ctrls = controlsRef.current;
                  if (!cam || !ctrls) return;

                  snapshotPose(`TOGGLE ${next ? "ON" : "OFF"} BEFORE`);

                  if (next) {
                    cam.position.copy(cameraPoseRef.current.position);
                    cam.zoom = cameraPoseRef.current.zoom ?? 1;
                    cam.updateProjectionMatrix();

                    ctrls.target.copy(cameraPoseRef.current.target);
                    ctrls.enabled = true;
                    ctrls.update();
                  } else {
                    // flush pose then disable
                    ctrls.update();
                    cameraPoseRef.current.position.copy(cam.position);
                    cameraPoseRef.current.zoom = cam.zoom;
                    cameraPoseRef.current.target.copy(ctrls.target);

                    ctrls.enabled = false;
                  }

                  setControlsEnabled(next);

                  requestAnimationFrame(() => snapshotPose(`TOGGLE ${next ? "ON" : "OFF"} RAF after`));
                }}
              />
              <label htmlFor="controlsEnabled">Enable camera controls</label>
            </div>

            <div className="text-xs text-white/70">
              Click duplicates + shrinks: <span className="text-white/90">1 → 0.8 → 0.6 → 0.4 → 0.2</span>.
              <br />
              At <span className="text-white/90">0.2</span> it stops.
            </div>

            <div className="flex items-center gap-2 text-[11px] text-white/80">
              <input
                id="useHdr"
                type="checkbox"
                className="h-4 w-4 accent-white"
                checked={useHdr}
                onChange={(e) => setUseHdr(e.target.checked)}
              />
              <label htmlFor="useHdr">Use HDRI</label>
            </div>
          </div>
        </div>
      )}

      <Canvas
        camera={{ fov: 45 }}
        className="h-full w-full rounded-2xl bg-zinc-800"
        onPointerDownCapture={(e) => {
          snapshotPose("CANVAS pointerdown capture");
          disableControlsForThisPointerDown(e);
        }}
        onPointerUpCapture={() => snapshotPose("CANVAS pointerup capture")}
      >
        <Suspense fallback={null}>
          <CameraDebugger />
          <CameraRefBinder cameraRef={cameraRef} />
          <FixedCameraStartOnce controlsRef={controlsRef} cameraPoseRef={cameraPoseRef} />

          <ambientLight intensity={0.35} />
          <directionalLight position={[8, 12, 6]} intensity={1.0} />
          <directionalLight position={[-8, 10, -6]} intensity={0.6} />

          {useHdr ? <HdrIfAvailable url={HDR_URL} /> : null}

          <OrbitControls ref={controlsRef} enabled={controlsEnabled} makeDefault />

          <ControlsPoseTracker
            controlsRef={controlsRef}
            cameraRef={cameraRef}
            cameraPoseRef={cameraPoseRef}
            snapshotPose={snapshotPose}
          />

          <Physics gravity={[0, 0, 0]}>
            <BoundsWalls bounds={bounds} thickness={0.3} />
            {items.map((it) => (
              <BouncyItem key={it.id} item={it} onDuplicate={onDuplicate} />
            ))}
          </Physics>
        </Suspense>
      </Canvas>
    </div>
  );
}
