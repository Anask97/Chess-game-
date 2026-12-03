import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useGame, moveDuration } from '../store/gameStore';
import type { PieceState } from '../game/types';
import { squareWorld } from '../game/rules';
import { pieceGeo } from './pieceGeometry';
import { bodyMaterial, trimMaterial } from './materials';
import { sdt } from './cinema';
import { life as cues } from './battlelife/life';

const TYPE_LABEL: Record<string, string> = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** Attack lunge: draw back, drive through the target, rebound off the impact. */
function lungeEase(t: number) {
  if (t < 0.22) return -0.07 * Math.sin((Math.PI * t) / 0.22);
  if (t < 0.86) return Math.pow((t - 0.22) / 0.64, 2.4);
  return 1 - 0.07 * Math.sin((Math.PI * (t - 0.86)) / 0.14);
}
function lungeLean(t: number) {
  if (t < 0.22) return -0.2 * Math.sin((Math.PI * t) / 0.22);
  if (t < 0.86) return 0.42 * Math.pow((t - 0.22) / 0.64, 1.5);
  return 0.42 - 0.62 * Math.sin((Math.PI * (t - 0.86)) / 0.28);
}
const wrapAngle = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
/** Stable 0..1 value per piece so idle motion and hops are out of step with each other. */
function idHash(id: string) {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 997;
  return h / 997;
}

/** Facing: knights turn their profile toward the centre files, angled at the enemy. */
function baseYaw(p: PieceState): number {
  if (p.type !== 'n') return p.color === 'w' ? 0 : Math.PI;
  const left = p.square.charCodeAt(0) - 97 < 4;
  if (p.color === 'w') return left ? 0.5 : Math.PI - 0.5;
  return left ? -0.5 : Math.PI + 0.5;
}

function Piece({ p }: { p: PieceState }) {
  const outer = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const orbs = useRef<THREE.Group>(null);
  const bubble = useRef<THREE.Group>(null);
  const geo = pieceGeo(p.type);
  const spectral = !!p.temp;
  const body = useMemo(() => bodyMaterial(p.color, spectral), [p.color, spectral]);
  const trim = useMemo(() => trimMaterial(p.color, spectral), [p.color, spectral]);
  useEffect(() => () => {
    body.dispose();
    trim.dispose();
  }, [body, trim]);

  const selected = useGame((s) => s.selectedId === p.id);
  const hovered = useGame((s) => s.hoveredId === p.id);
  const fortified = useGame((s) => s.shields[p.color].fortifyId === p.id);
  const divine = useGame((s) => s.shields[p.color].divine && (p.color === 'w' ? p.square[1] === '1' : p.square[1] === '8') && p.type !== 'k');
  const inCheck = useGame((s) => p.type === 'k' && s.checkSide === p.color);

  const [x0, z0] = squareWorld(p.square);
  const anim = useRef({
    pos: new THREE.Vector3(x0, 0, z0),
    from: new THREE.Vector3(x0, 0, z0),
    to: new THREE.Vector3(x0, 0, z0),
    t: 1,
    dur: 0.5,
    arc: 0.2,
    square: p.square,
    spawnKey: p.spawnKey,
    spawnT: p.spawn ? 0 : 1,
    spawn: p.spawn,
    lift: 0,
    time: Math.random() * 10,
    tilt: new THREE.Vector2(),
    yaw: baseYaw(p),
    dirX: 0,
    dirZ: 0,
    hash: idHash(p.id),
    glance: new THREE.Vector2(),
    fall: 0,
  });

  // React to square / spawn changes.
  const a = anim.current;
  if (p.spawnKey !== a.spawnKey) {
    a.spawnKey = p.spawnKey;
    a.spawn = p.spawn;
    a.spawnT = 0;
    const [x, z] = squareWorld(p.square);
    a.pos.set(x, 0, z);
    a.from.copy(a.pos);
    a.to.copy(a.pos);
    a.t = 1;
    a.square = p.square;
  } else if (p.square !== a.square) {
    const [x, z] = squareWorld(p.square);
    a.from.copy(a.pos);
    a.to.set(x, 0, z);
    a.dur = moveDuration(a.square, p.square, p.type);
    const dist = a.from.distanceTo(a.to);
    a.arc = p.type === 'n' ? 1.1 : 0.12 + dist * 0.05;
    a.t = 0;
    a.square = p.square;
    a.dirX = dist > 0 ? (a.to.x - a.from.x) / dist : 0;
    a.dirZ = dist > 0 ? (a.to.z - a.from.z) / dist : 0;
  }

  useFrame((_, delta) => {
    const dt = sdt(delta);
    const s = anim.current;
    s.time += dt;
    // movement
    const now = performance.now();
    const atk = cues.attack;
    const moving = s.t < 1;
    const attacking = moving && atk !== null && atk.id === p.id;
    if (moving) {
      s.t = Math.min(1, s.t + dt / s.dur);
      const e = attacking ? lungeEase(s.t) : easeInOut(s.t);
      s.pos.lerpVectors(s.from, s.to, e);
      s.pos.y = Math.max(0, Math.sin(Math.PI * s.t) * s.arc * (attacking && p.type !== 'n' ? 0.5 : 1));
      const k = attacking ? lungeLean(s.t) : Math.sin(Math.PI * s.t) * 0.22;
      s.tilt.set(s.dirZ * k, -s.dirX * k);
    } else {
      s.pos.y = 0;
      s.tilt.multiplyScalar(0.85);
    }
    // lift when selected / hovered
    const liftTarget = selected ? 0.38 + Math.sin(s.time * 3) * 0.05 : hovered ? 0.08 : 0;
    s.lift += (liftTarget - s.lift) * Math.min(1, dt * 10);

    let scale = 1;
    let yOff = 0;
    let spin = 0;
    if (s.spawnT < 1) {
      s.spawnT = Math.min(1, s.spawnT + dt / (s.spawn === 'portal' ? 0.8 : 1.1));
      const e = s.spawnT;
      if (s.spawn === 'portal') {
        scale = easeOutBack(Math.max(0, (e - 0.25) / 0.75));
        spin = (1 - e) * Math.PI * 4;
      } else if (s.spawn === 'ransom') {
        yOff = (easeOutBack(e) - 1) * 1.4;
        scale = Math.min(1, e * 1.6);
      } else if (s.spawn === 'summon') {
        yOff = (1 - easeInOut(e)) * 1.8;
        scale = easeOutBack(e);
        spin = (1 - e) * Math.PI * 2;
      } else {
        yOff = (easeOutBack(e) - 1) * 0.8;
        scale = Math.min(1, e * 2);
      }
    }
    // ---- life: breathing, glances, flinches, hops, triumph and defeat
    const ph = s.hash * 6.283;
    let px = 0;
    let pz = 0;
    let rx = Math.cos(s.time * 0.7 + ph) * 0.009;
    let rz = Math.sin(s.time * 0.9 + ph) * 0.013;
    let sy = 1 + Math.sin(s.time * 1.7 + ph) * 0.012;
    let yawTo = baseYaw(p);
    // turn toward the square being marched on (knights keep their heraldic profile)
    if (moving && p.type !== 'n') yawTo += wrapAngle(Math.atan2(-s.dirX, -s.dirZ) - yawTo) * 0.6;
    // neighbours lean in to watch the piece that has been chosen
    let gx = 0;
    let gz = 0;
    const sel = cues.sel;
    if (sel && sel.id !== p.id && sel.side === p.color && !moving) {
      const dx = sel.x - s.pos.x;
      const dz = sel.z - s.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.1 && d < 1.7) {
        gx = (dz / d) * 0.09;
        gz = (-dx / d) * 0.09;
        if (p.type !== 'n') yawTo += wrapAngle(Math.atan2(-dx, -dz) - yawTo) * 0.35;
      }
    }
    s.glance.x += (gx - s.glance.x) * Math.min(1, dt * 7);
    s.glance.y += (gz - s.glance.y) * Math.min(1, dt * 7);
    rx += s.glance.x;
    rz += s.glance.y;
    // a king in check cannot keep still
    if (inCheck) {
      px += Math.sin(s.time * 47) * 0.012;
      pz += Math.sin(s.time * 53 + 1) * 0.012;
      rz += Math.sin(s.time * 41) * 0.022;
    }
    // the doomed piece shrinks from the blow
    const fl = cues.flinch;
    if (fl && fl.id === p.id && p.dying && now > fl.at) {
      const k = Math.min(1, (now - fl.at) / Math.max(1, fl.hit - fl.at));
      const kk = k * k;
      rx += fl.dz * kk * 0.3;
      rz += -fl.dx * kk * 0.3;
      px += fl.dx * kk * 0.1;
      pz += fl.dz * kk * 0.1;
      sy *= 1 - 0.1 * kk;
    }
    let hopY = 0;
    const hp = cues.hop;
    if (hp && hp.side === p.color && !p.dying && !moving) {
      const u = (now - hp.at - s.hash * 260) / 380;
      if (u > 0 && u < 1) hopY = Math.sin(Math.PI * u) * 0.2;
    }
    const ov = cues.over;
    if (ov && ov.winner && now > ov.at) {
      const el = (now - ov.at) / 1000;
      if (p.color === ov.winner) {
        hopY = Math.abs(Math.sin(el * 5.5 + ph)) * 0.28;
        rz += Math.sin(el * 5.5 + ph) * 0.05;
      } else {
        s.fall += (1 - s.fall) * Math.min(1, dt * 2.2);
        if (p.type === 'k') {
          rz += s.fall * 1.42;
          hopY = s.fall * 0.22;
        } else rx += (p.color === 'w' ? -1 : 1) * s.fall * 0.42;
      }
    } else if (s.fall > 0) s.fall = 0;

    if (outer.current) outer.current.position.set(s.pos.x + px, s.pos.y + s.lift + yOff + hopY, s.pos.z + pz);
    if (inner.current) {
      const sc = Math.max(0.001, scale);
      inner.current.scale.set(sc, sc * sy, sc);
      s.yaw += wrapAngle(yawTo - s.yaw) * Math.min(1, dt * 6);
      inner.current.rotation.set(s.tilt.x + rx, s.yaw + spin, s.tilt.y + rz);
    }
    // glow
    const glow = selected ? 0.35 + Math.sin(s.time * 5) * 0.1 : hovered ? 0.18 : inCheck ? 0.4 + Math.sin(s.time * 8) * 0.25 : 0;
    if (!spectral) {
      const mat = body as THREE.MeshStandardMaterial;
      mat.emissive.set(inCheck ? '#ff2020' : p.color === 'w' ? '#ffb347' : '#ff4040');
      mat.emissiveIntensity = glow;
    }
    if (p.dying && inner.current) {
      inner.current.position.x = (Math.random() - 0.5) * 0.04;
    }
    if (orbs.current) orbs.current.rotation.y += dt * 1.5;
    if (bubble.current) {
      bubble.current.rotation.y += dt * 0.6;
      const k = 1 + Math.sin(s.time * 4) * 0.03;
      bubble.current.scale.setScalar(k);
    }
  });

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    useGame.getState().hover(p.id);
    document.body.style.cursor = 'pointer';
  };
  const onOut = () => {
    if (useGame.getState().hoveredId === p.id) useGame.getState().hover(null);
    document.body.style.cursor = 'default';
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 8) return;
    useGame.getState().clickSquare(p.square);
  };

  const showTip = (hovered || selected) && !p.dying;
  const life = p.temp?.life ?? 0;

  return (
    <group ref={outer}>
      <group ref={inner}>
        <mesh geometry={geo.body} material={body} castShadow receiveShadow onPointerOver={onOver} onPointerOut={onOut} onClick={onClick} />
        <mesh geometry={geo.trim} material={trim} castShadow />
        {/* generous invisible hit volume for easy tapping */}
        <mesh position={[0, geo.height / 2, 0]} onPointerOver={onOver} onPointerOut={onOut} onClick={onClick} visible={false}>
          <cylinderGeometry args={[0.38, 0.38, geo.height, 8]} />
        </mesh>
      </group>
      {p.temp && (
        <group ref={orbs} position={[0, 0.25, 0]}>
          {Array.from({ length: life }).map((_, i) => (
            <mesh key={i} position={[Math.cos((i / life) * Math.PI * 2) * 0.45, 0, Math.sin((i / life) * Math.PI * 2) * 0.45]}>
              <sphereGeometry args={[0.05, 8, 6]} />
              <meshBasicMaterial color={p.color === 'w' ? '#9feeff' : '#d59bff'} toneMapped={false} />
            </mesh>
          ))}
        </group>
      )}
      {(fortified || divine) && (
        <group ref={bubble} position={[0, geo.height * 0.5, 0]}>
          <mesh>
            <icosahedronGeometry args={[geo.height * 0.55 + 0.12, 1]} />
            <meshBasicMaterial color={divine ? '#ffe9a0' : '#ffb35c'} wireframe transparent opacity={0.45} toneMapped={false} />
          </mesh>
          <mesh>
            <sphereGeometry args={[geo.height * 0.55 + 0.1, 24, 16]} />
            <meshBasicMaterial color={divine ? '#ffe9a0' : '#ff9d3c'} transparent opacity={0.12} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
        </group>
      )}
      {showTip && (
        <Html position={[0, geo.height + 0.55, 0]} center zIndexRange={[40, 30]} style={{ pointerEvents: 'none' }}>
          <div className={`piece-tip ${p.color === 'w' ? 'tip-w' : 'tip-b'}`}>
            <div className="tip-name">{p.name}</div>
            <div className="tip-type">
              {p.temp ? (p.temp.kind === 'summon' ? 'Conjured Knight' : 'Sellsword') : TYPE_LABEL[p.type]} · {p.color === 'w' ? 'Aurelia' : 'Obsidian Dominion'}
            </div>
            <div className="tip-trait">{p.trait}</div>
            {p.temp && <div className="tip-extra">Fades in {life} turn{life === 1 ? '' : 's'}</div>}
            {(fortified || divine) && <div className="tip-extra">Shielded — cannot be captured this turn</div>}
          </div>
        </Html>
      )}
    </group>
  );
}

export function Pieces() {
  const pieces = useGame((s) => s.pieces);
  return (
    <group>
      {pieces.map((p) => (
        <Piece key={p.id} p={p} />
      ))}
    </group>
  );
}
