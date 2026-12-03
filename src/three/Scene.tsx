import { Suspense, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { useGame } from '../store/gameStore';
import { Board } from './Board';
import { Pieces } from './Pieces';
import { World } from './World';
import { Effects } from './Effects';
import { cinema } from './cinema';
import { BattleLife } from './battlelife/BattleLife';

function fovFor(aspect: number) {
  return aspect < 0.9 ? 52 : 42;
}

/** Choose a camera pose that frames the whole board for the given aspect ratio. */
function defaultView(aspect: number): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const portrait = aspect < 0.9;
  const vfov = THREE.MathUtils.degToRad(fovFor(aspect));
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
  const halfWidth = 4.85; // board + frame half-width
  const fitWidth = halfWidth / Math.tan(hfov / 2) + 1.2;
  const dist = Math.max(portrait ? 14 : 13.6, fitWidth);
  const elev = portrait ? 1.08 : 0.8; // radians above horizon
  const target = new THREE.Vector3(0, -0.5, portrait ? -0.3 : 1.0);
  return {
    pos: new THREE.Vector3(0, target.y + Math.sin(elev) * dist, target.z + Math.cos(elev) * dist),
    target,
  };
}

/** Width of the War Chronicle column (plus its margin) that covers the right edge on wide screens. */
const SIDE_PANEL = 324;

function CameraRig() {
  const phase = useGame((s) => s.phase);
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const { camera, size } = useThree();
  const intro = useRef({ t: 1, start: 0, from: new THREE.Vector3(), fromTarget: new THREE.Vector3() });
  const titleAngle = useRef(0.6);
  const shift = useRef(0);
  const lastSize = useRef(0);

  useEffect(() => {
    if (phase === 'playing') {
      intro.current.t = 0;
      intro.current.start = performance.now();
      intro.current.from.copy(camera.position);
      intro.current.fromTarget.copy(controls.current?.target ?? new THREE.Vector3());
    }
  }, [phase, camera]);

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = fovFor(size.width / size.height);
    cam.updateProjectionMatrix();
    // re-frame when the window changes shape mid-game
    if (phase === 'playing' && intro.current.t >= 1 && controls.current) {
      intro.current.t = 0;
      intro.current.start = performance.now() - 1300;
      intro.current.from.copy(camera.position);
      intro.current.fromTarget.copy(controls.current.target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.width, size.height, camera]);

  useEffect(
    () => () => {
      (camera as THREE.PerspectiveCamera).clearViewOffset();
    },
    [camera],
  );

  useFrame((_, delta) => {
    const d = Math.min(delta, 0.05);
    const c = controls.current;
    // In battle on a wide screen the chronicle hides the right edge: slide the picture left so the whole board is clear.
    const wantShift = phase !== 'title' && size.width > 900 ? SIDE_PANEL / 2 : 0;
    if (shift.current !== wantShift || lastSize.current !== size.width * 10000 + size.height) {
      const next = shift.current + (wantShift - shift.current) * Math.min(1, d * 3);
      shift.current = Math.abs(next - wantShift) < 0.5 ? wantShift : next;
      lastSize.current = size.width * 10000 + size.height;
      const cam = camera as THREE.PerspectiveCamera;
      if (shift.current === 0) cam.clearViewOffset();
      else cam.setViewOffset(size.width, size.height, shift.current, 0, size.width, size.height);
    }
    const view = defaultView((size.width - 2 * wantShift) / size.height);
    if (phase === 'title') {
      titleAngle.current += d * 0.08;
      const r = 15;
      camera.position.set(Math.sin(titleAngle.current) * r, 5.2 + Math.sin(titleAngle.current * 0.7) * 0.8, Math.cos(titleAngle.current) * r);
      if (c) {
        c.enabled = false;
        c.target.set(0, 0, 0);
      }
      camera.lookAt(0, 0, 0);
      return;
    }
    const it = intro.current;
    if (it.t < 1 && c) {
      it.t = Math.min(1, (performance.now() - it.start) / 2600);
      const e = 1 - Math.pow(1 - it.t, 3);
      // swoop: arc upward through the middle of the transition
      camera.position.lerpVectors(it.from, view.pos, e);
      camera.position.y += Math.sin(Math.PI * e) * 3;
      c.target.lerpVectors(it.fromTarget, view.target, e);
      c.enabled = it.t >= 1;
      c.update();
    }
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.55}
      zoomSpeed={0.7}
      minDistance={7}
      maxDistance={36}
      minPolarAngle={0.2}
      maxPolarAngle={1.18}
      minAzimuthAngle={-1.05}
      maxAzimuthAngle={1.05}
    />
  );
}

/** Wraps the world so captures can shake it without fighting OrbitControls. */
function Shaker({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const s = cinema.shake;
    const t = clock.elapsedTime * 60;
    g.position.set(Math.sin(t * 1.3) * s * 0.25, Math.sin(t * 1.7) * s * 0.18, Math.cos(t * 1.1) * s * 0.25);
  });
  return <group ref={ref}>{children}</group>;
}

export function Scene() {
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, 9, 12], fov: 42, near: 0.1, far: 400 }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        scene.fog = new THREE.FogExp2('#1a0d10', 0.022);
        scene.background = new THREE.Color('#0b0709');
      }}
      onPointerMissed={() => useGame.getState().hover(null)}
    >
      <Suspense fallback={null}>
        <Shaker>
          <World />
          <Board />
          <Pieces />
          <Effects />
          <BattleLife />
        </Shaker>
        <CameraRig />
      </Suspense>
    </Canvas>
  );
}
