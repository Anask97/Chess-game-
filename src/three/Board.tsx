import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useGame } from '../store/gameStore';
import { ALL_SQUARES, FILES, fileIdx, rankNum, squareWorld } from '../game/rules';
import type { Side, Square } from '../game/types';
import { darkMarble, dotMarker, glowSquare, labelTex, lightMarble, softDot, stoneTex } from './textures';
import { sdt } from './cinema';

const SQ_H = 0.14;

function useSquareGeometries() {
  return useMemo(() => {
    const map = new Map<Square, THREE.BufferGeometry>();
    for (const sq of ALL_SQUARES) {
      const g = new THREE.BoxGeometry(1, SQ_H, 1);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      const ox = Math.random();
      const oy = Math.random();
      const rot = Math.random() < 0.5;
      for (let i = 0; i < uv.count; i++) {
        let u = uv.getX(i) * 0.33;
        let v = uv.getY(i) * 0.33;
        if (rot) [u, v] = [v, u];
        uv.setXY(i, u + ox, v + oy);
      }
      map.set(sq, g);
    }
    return map;
  }, []);
}

function Squares() {
  const geos = useSquareGeometries();
  const light = useMemo(() => new THREE.MeshStandardMaterial({ map: lightMarble(), roughness: 0.32, metalness: 0.05 }), []);
  const dark = useMemo(() => new THREE.MeshStandardMaterial({ map: darkMarble(), roughness: 0.28, metalness: 0.1 }), []);
  const onClick = (sq: Square) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 8) return;
    useGame.getState().clickSquare(sq);
  };
  return (
    <group>
      {ALL_SQUARES.map((sq) => {
        const [x, z] = squareWorld(sq);
        const isLight = (fileIdx(sq) + rankNum(sq)) % 2 === 1;
        return (
          <mesh key={sq} geometry={geos.get(sq)} material={isLight ? light : dark} position={[x, -SQ_H / 2, z]} receiveShadow onClick={onClick(sq)} />
        );
      })}
    </group>
  );
}

function Frame() {
  const bronze = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a2f1c', metalness: 0.6, roughness: 0.45 }), []);
  const gold = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c99a45', metalness: 1, roughness: 0.3 }), []);
  const stone = useMemo(() => {
    const t = stoneTex().clone();
    t.needsUpdate = true;
    t.repeat.set(2, 2);
    return new THREE.MeshStandardMaterial({ map: t, color: '#8a8078', roughness: 0.85 });
  }, []);
  const W = 8;
  const B = 0.55;
  return (
    <group>
      {[
        [0, -(W / 2 + B / 2), W + 2 * B, B],
        [0, W / 2 + B / 2, W + 2 * B, B],
        [-(W / 2 + B / 2), 0, B, W],
        [W / 2 + B / 2, 0, B, W],
      ].map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, -0.1, z]} material={bronze} castShadow receiveShadow>
          <boxGeometry args={[w, 0.26, d]} />
        </mesh>
      ))}
      {/* gilded inner lip */}
      {[
        [0, -(W / 2 + 0.03), W + 0.12, 0.06],
        [0, W / 2 + 0.03, W + 0.12, 0.06],
        [-(W / 2 + 0.03), 0, 0.06, W],
        [W / 2 + 0.03, 0, 0.06, W],
      ].map(([x, z, w, d], i) => (
        <mesh key={'g' + i} position={[x, 0.035, z]} material={gold}>
          <boxGeometry args={[w, 0.05, d]} />
        </mesh>
      ))}
      {/* plinth under the board */}
      <mesh position={[0, -0.45, 0]} material={stone} castShadow receiveShadow>
        <boxGeometry args={[W + 2 * B + 0.5, 0.5, W + 2 * B + 0.5]} />
      </mesh>
      {/* coordinates */}
      {Array.from({ length: 8 }).map((_, i) => (
        <group key={i}>
          <mesh position={[i - 3.5, 0.031, W / 2 + B / 2]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.4, 0.4]} />
            <meshBasicMaterial map={labelTex(FILES[i])} transparent depthWrite={false} />
          </mesh>
          <mesh position={[-(W / 2 + B / 2), 0.031, 3.5 - i]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.4, 0.4]} />
            <meshBasicMaterial map={labelTex(String(i + 1))} transparent depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

type Mark = { sq: Square; color: string; kind: 'ring' | 'dot' };

function Highlights() {
  const moveTargets = useGame((s) => s.moveTargets);
  const pending = useGame((s) => s.pending);
  const selectedId = useGame((s) => s.selectedId);
  const pieces = useGame((s) => s.pieces);
  const lastMove = useGame((s) => s.lastMove);
  const group = useRef<THREE.Group>(null);
  const time = useRef(0);

  const marks: Mark[] = useMemo(() => {
    const out: Mark[] = [];
    if (pending) {
      const magic = ['firestorm', 'freeze', 'summon', 'teleport', 'divine'].includes(pending.card);
      const color = magic ? '#b06cff' : '#ffb347';
      if (pending.step !== 'confirm') for (const sq of pending.targets) out.push({ sq, color, kind: 'ring' });
      if (pending.card === 'firestorm') for (const sq of pending.targets) out.push({ sq, color: '#ff5a1f', kind: 'ring' });
    } else {
      for (const t of moveTargets) out.push({ sq: t.square, color: t.capture ? '#ff2a2a' : '#ffd66b', kind: t.capture ? 'ring' : 'dot' });
    }
    const sel = pieces.find((p) => p.id === selectedId);
    if (sel) out.push({ sq: sel.square, color: '#fff0b0', kind: 'ring' });
    return out;
  }, [moveTargets, pending, selectedId, pieces]);

  const ringTex = glowSquare();
  const dotTex = dotMarker();

  useFrame((_, delta) => {
    time.current += sdt(delta);
    const g = group.current;
    if (!g) return;
    const pulse = 0.82 + Math.sin(time.current * 5) * 0.18;
    g.children.forEach((c) => {
      const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
      if (m && c.userData.pulse) m.opacity = pulse * (c.userData.base ?? 1);
    });
  });

  return (
    <group>
      {lastMove &&
        [lastMove.from, lastMove.to].map((sq) => {
          const [x, z] = squareWorld(sq);
          return (
            <mesh key={'lm' + sq} position={[x, 0.004, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.98, 0.98]} />
              <meshBasicMaterial color="#e08a1a" transparent opacity={0.28} depthWrite={false} />
            </mesh>
          );
        })}
      <group ref={group}>
        {marks.map((m, i) => {
          const [x, z] = squareWorld(m.sq);
          return (
            <mesh
              key={m.sq + i + m.kind}
              position={[x, 0.008 + i * 0.0001, z]}
              rotation={[-Math.PI / 2, 0, 0]}
              userData={{ pulse: true, base: 1 }}
              onClick={(e) => {
                e.stopPropagation();
                if (e.delta > 8) return;
                useGame.getState().clickSquare(m.sq);
              }}
            >
              <planeGeometry args={m.kind === 'dot' ? [0.62, 0.62] : [1, 1]} />
              <meshBasicMaterial map={m.kind === 'dot' ? dotTex : ringTex} color={m.color} transparent depthWrite={false} toneMapped={false} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

function CheckGlow() {
  const checkSide = useGame((s) => s.checkSide);
  const king = useGame((s) => (s.checkSide ? s.pieces.find((p) => p.type === 'k' && p.color === s.checkSide) : null));
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) (ref.current.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(clock.elapsedTime * 8) * 0.35;
  });
  if (!checkSide || !king) return null;
  const [x, z] = squareWorld(king.square);
  return (
    <mesh ref={ref} position={[x, 0.012, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[1.6, 1.6]} />
      <meshBasicMaterial map={softDot()} color="#ff1a1a" transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </mesh>
  );
}

function DivineWall({ side }: { side: Side }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.children.forEach((c, i) => {
      const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
      m.opacity = (i === 0 ? 0.22 : 0.4) + Math.sin(clock.elapsedTime * 3 + i) * 0.08;
    });
  });
  const z = side === 'w' ? 3.5 : -3.5;
  const edge = side === 'w' ? 4.05 : -4.05;
  return (
    <group ref={ref}>
      <mesh position={[0, 0.7, edge]}>
        <planeGeometry args={[8, 1.4]} />
        <meshBasicMaterial color="#ffd77a" transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.01, z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[8, 1]} />
        <meshBasicMaterial color="#ffe08a" transparent opacity={0.4} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
    </group>
  );
}

function FrostField({ side }: { side: Side }) {
  const crystals = useMemo(
    () =>
      Array.from({ length: 34 }).map(() => ({
        x: (Math.random() - 0.5) * 8.4,
        z: (side === 'b' ? -1 : 1) * (0.2 + Math.random() * 4.1),
        h: 0.15 + Math.random() * 0.45,
        r: Math.random() * Math.PI,
        tilt: (Math.random() - 0.5) * 0.6,
      })),
    [side],
  );
  const ref = useRef<THREE.Group>(null);
  const t = useRef(0);
  useFrame((_, d) => {
    t.current = Math.min(1, t.current + d * 1.5);
    if (ref.current) ref.current.scale.set(1, t.current, 1);
  });
  return (
    <group ref={ref}>
      <mesh position={[0, 0.02, side === 'b' ? -2 : 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[8.2, 4.1]} />
        <meshBasicMaterial color="#9fdcff" transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      {crystals.map((c, i) => (
        <mesh key={i} position={[c.x, c.h / 2, c.z]} rotation={[c.tilt, c.r, -c.tilt]}>
          <coneGeometry args={[0.06, c.h, 5]} />
          <meshStandardMaterial color="#cdefff" emissive="#4fb8ff" emissiveIntensity={0.7} transparent opacity={0.75} roughness={0.1} metalness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

export function Board() {
  const divineW = useGame((s) => s.shields.w.divine);
  const divineB = useGame((s) => s.shields.b.divine);
  const frozenW = useGame((s) => s.frozen.w);
  const frozenB = useGame((s) => s.frozen.b);
  return (
    <group>
      <Squares />
      <Frame />
      <Highlights />
      <CheckGlow />
      {divineW && <DivineWall side="w" />}
      {divineB && <DivineWall side="b" />}
      {frozenW && <FrostField side="w" />}
      {frozenB && <FrostField side="b" />}
    </group>
  );
}
