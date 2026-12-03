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

const TYPE_LABEL: Record<string, string> = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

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
  }

  useFrame((_, delta) => {
    const dt = sdt(delta);
    const s = anim.current;
    s.time += dt;
    // movement
    if (s.t < 1) {
      s.t = Math.min(1, s.t + dt / s.dur);
      const e = easeInOut(s.t);
      s.pos.lerpVectors(s.from, s.to, e);
      s.pos.y = Math.sin(Math.PI * s.t) * s.arc;
      const dir = new THREE.Vector2(s.to.x - s.from.x, s.to.z - s.from.z).normalize();
      const k = Math.sin(Math.PI * s.t) * 0.22;
      s.tilt.set(dir.y * k, -dir.x * k);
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
    if (outer.current) outer.current.position.set(s.pos.x, s.pos.y + s.lift + yOff, s.pos.z);
    if (inner.current) {
      inner.current.scale.setScalar(Math.max(0.001, scale));
      const target = baseYaw(p);
      let dy = target - s.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      s.yaw += dy * Math.min(1, dt * 6);
      inner.current.rotation.set(s.tilt.x, s.yaw + spin, s.tilt.y);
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
