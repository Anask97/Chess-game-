import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Biome, W, clamp } from './core';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

const HORSE = '#f1ece0';
const HORSE_D = '#cfc8b8';
const MANE = '#e9d9a8';
const GOLD = '#e6b340';
const GOLD_D = '#b98428';
const ROYAL = '#27408f';
const STEEL = '#cfd3da';

const DUST = 18;
const DUST_COLORS: Record<number, string> = {
  [Biome.Farm]: '#c9b48a', [Biome.Meadow]: '#b9ab84', [Biome.Forest]: '#8c8468', [Biome.Moor]: '#a09a88', [Biome.Ash]: '#6a5e58',
  [Biome.Snow]: '#f4f8fc', [Biome.Volcanic]: '#4a4248',
};

interface LegRefs {
  hip: THREE.Group | null;
  knee: THREE.Group | null;
}

function Leg({ x, z, front, store }: { x: number; z: number; front: boolean; store: LegRefs }) {
  return (
    <group position={[x, 1.02, z]} ref={(g) => { store.hip = g; }}>
      <mesh position={[0, -0.27, 0]} castShadow>
        <cylinderGeometry args={[front ? 0.11 : 0.14, 0.08, 0.6, 6]} />
        <meshLambertMaterial color={HORSE} flatShading />
      </mesh>
      <group position={[0, -0.55, 0]} ref={(g) => { store.knee = g; }}>
        <mesh position={[0, -0.22, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.055, 0.46, 6]} />
          <meshLambertMaterial color={HORSE_D} flatShading />
        </mesh>
        <mesh position={[0, -0.47, 0.02]}>
          <cylinderGeometry args={[0.075, 0.09, 0.1, 6]} />
          <meshLambertMaterial color="#3a3028" flatShading />
        </mesh>
      </group>
    </group>
  );
}

/** The King of Aurelia on his white charger. Purely a view of W.hero. */
export function Hero() {
  const root = useRef<THREE.Group>(null);
  const lean = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const neck = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const rider = useRef<THREE.Group>(null);
  const swordArm = useRef<THREE.Group>(null);
  const cape = useRef<THREE.Mesh>(null);
  const dust = useRef<THREE.InstancedMesh>(null);
  const marker = useRef<THREE.Group>(null);
  const legs = useMemo<LegRefs[]>(() => [0, 1, 2, 3].map(() => ({ hip: null, knee: null })), []);
  const puffs = useMemo(() => Array.from({ length: DUST }, () => ({ x: 0, y: -99, z: 0, age: 9, s: 1 })), []);
  const state = useRef({ next: 0, emit: 0, gait: 0 });
  const capeGeo = useMemo(() => new THREE.PlaneGeometry(0.7, 1.2, 4, 7), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const h = W.hero;
    const t = W.clock;
    const st = state.current;
    const speedK = clamp(h.speed / 11.5, 0, 1);
    st.gait += ((h.speed > 8.5 ? 1 : 0) - st.gait) * Math.min(1, dt * 5);
    const gallop = st.gait;
    const moving = h.speed > 0.3;
    if (root.current) {
      root.current.position.set(h.x, h.y, h.z);
      root.current.rotation.y = h.heading;
    }
    const ph = h.phase;
    if (lean.current) {
      lean.current.rotation.z = -h.lean * 0.3;
      lean.current.rotation.x = moving ? Math.sin(ph * 2 + 0.6) * 0.035 * (0.4 + gallop) : 0;
    }
    if (body.current) body.current.position.y = moving ? Math.abs(Math.sin(ph)) * (0.05 + 0.13 * gallop) : Math.sin(t * 1.6) * 0.012;

    // legs: a four-beat walk blending into a bounding gallop
    const walkOff = [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5];
    const gallopOff = [0, 0.5, Math.PI * 0.95, Math.PI * 1.35];
    for (let i = 0; i < 4; i++) {
      const L = legs[i];
      if (!L.hip || !L.knee) continue;
      const off = walkOff[i] + (gallopOff[i] - walkOff[i]) * gallop;
      const a = ph + off;
      const amp = moving ? 0.42 + 0.5 * gallop : 0;
      const swing = Math.sin(a) * amp;
      const lift = Math.max(0, -Math.cos(a)) * (moving ? 0.75 + 0.55 * gallop : 0);
      L.hip.rotation.x = swing + (i < 2 ? -0.05 : 0.08) - lift * (i < 2 ? 0.45 : 0.1);
      L.knee.rotation.x = lift * (i < 2 ? 1.25 : 0.85);
    }
    if (!moving && legs[1].hip && legs[1].knee) {
      // paw the ground now and then
      const paw = Math.max(0, Math.sin(t * 0.7)) > 0.97 ? Math.sin(t * 9) * 0.5 + 0.5 : 0;
      legs[1].hip.rotation.x = -paw * 0.5;
      legs[1].knee.rotation.x = paw * 1.0;
    }
    if (neck.current) neck.current.rotation.x = moving ? 0.1 + Math.sin(ph * 2) * 0.07 * (0.5 + gallop) + gallop * 0.22 : Math.sin(t * 0.8) * 0.06 + Math.max(0, Math.sin(t * 0.23)) * 0.12;
    if (tail.current) {
      tail.current.rotation.x = 0.5 + speedK * 0.75 + Math.sin(ph * 2) * 0.08;
      tail.current.rotation.z = Math.sin(t * (moving ? 6 : 2.2)) * (moving ? 0.12 : 0.28);
    }
    if (rider.current) {
      rider.current.position.y = 1.55 + (moving ? Math.sin(ph * 2 + 1.2) * 0.035 * (0.5 + gallop) : 0);
      rider.current.rotation.x = gallop * 0.2 + (moving ? Math.sin(ph * 2) * 0.03 : 0);
    }
    if (swordArm.current) swordArm.current.rotation.x = -0.35 - gallop * 1.5 + Math.sin(ph * 2) * 0.06;

    // cape: rows trail further back the faster we ride
    if (cape.current) {
      const pos = capeGeo.attributes.position as THREE.BufferAttribute;
      const liftA = 0.18 + speedK * 0.62;
      for (let j = 0; j <= 7; j++) {
        const d = j * (1.2 / 7);
        const wave = Math.sin(t * (4 + speedK * 9) - j * 0.9) * (0.02 + speedK * 0.09) * j * 0.45;
        for (let i = 0; i <= 4; i++) {
          const k = j * 5 + i;
          const side = (i - 2) / 2;
          pos.setXYZ(
            k,
            side * (0.31 + j * 0.028) + h.lean * d * 0.25,
            -Math.cos(liftA) * d + wave * 0.6 + Math.abs(side) * -0.03 * j,
            -Math.sin(liftA) * d - 0.02 * j + wave + Math.abs(side) * 0.05 * j * (1 - speedK),
          );
        }
      }
      pos.needsUpdate = true;
      capeGeo.computeVertexNormals();
    }

    // dust puffs kicked up behind the hooves
    st.emit -= dt;
    if (moving && st.emit <= 0) {
      st.emit = 0.16 - 0.09 * gallop;
      const p = puffs[st.next];
      st.next = (st.next + 1) % DUST;
      p.x = h.x - Math.sin(h.heading) * 0.9 + (Math.random() - 0.5) * 0.6;
      p.z = h.z - Math.cos(h.heading) * 0.9 + (Math.random() - 0.5) * 0.6;
      p.y = h.y + 0.15;
      p.age = 0;
      p.s = 0.35 + gallop * 0.35 + Math.random() * 0.2;
    }
    if (dust.current) {
      for (let i = 0; i < DUST; i++) {
        const p = puffs[i];
        p.age += dt;
        const life = p.age / 1.1;
        const sc = life >= 1 ? 0 : p.s * (0.5 + life * 1.6) * (1 - life * life);
        _m.compose(_v.set(p.x, p.y + life * 0.9, p.z), _q.identity(), _s.set(sc, sc * 0.8, sc));
        dust.current.setMatrixAt(i, _m);
      }
      dust.current.instanceMatrix.needsUpdate = true;
      const mat = dust.current.material as THREE.MeshLambertMaterial;
      mat.color.lerp(_c.set(h.wet ? '#d8ecff' : DUST_COLORS[h.biome] ?? '#c9b48a'), 0.1);
    }

    // click-to-ride destination marker
    if (marker.current) {
      const tg = W.input.target;
      marker.current.visible = !!tg;
      if (tg) {
        marker.current.position.set(tg.x, tg.y + 0.15, tg.z);
        marker.current.rotation.y = t * 1.5;
        const s = 1 + Math.sin(t * 5) * 0.12;
        marker.current.scale.set(s, 1, s);
      }
    }
  });

  return (
    <>
      <group ref={root}>
        <group ref={lean}>
          <group ref={body}>
            {/* horse */}
            <mesh position={[0, 1.18, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <capsuleGeometry args={[0.4, 1.05, 4, 10]} />
              <meshLambertMaterial color={HORSE} flatShading />
            </mesh>
            <mesh position={[0, 1.22, 0.62]} castShadow>
              <sphereGeometry args={[0.43, 10, 8]} />
              <meshLambertMaterial color={HORSE} flatShading />
            </mesh>
            {/* golden caparison */}
            <mesh position={[0, 1.08, -0.02]} castShadow>
              <boxGeometry args={[0.9, 0.78, 1.25]} />
              <meshLambertMaterial color={ROYAL} flatShading />
            </mesh>
            <mesh position={[0, 0.66, -0.02]}>
              <boxGeometry args={[0.92, 0.1, 1.27]} />
              <meshLambertMaterial color={GOLD} flatShading />
            </mesh>
            <mesh position={[0, 1.5, -0.05]}>
              <boxGeometry args={[0.5, 0.12, 0.7]} />
              <meshLambertMaterial color="#5a3018" flatShading />
            </mesh>
            <group ref={neck} position={[0, 1.42, 0.78]}>
              <mesh position={[0, 0.36, 0.2]} rotation={[0.5, 0, 0]} castShadow>
                <cylinderGeometry args={[0.2, 0.32, 0.95, 8]} />
                <meshLambertMaterial color={HORSE} flatShading />
              </mesh>
              <mesh position={[0, 0.4, 0.02]} rotation={[0.5, 0, 0]}>
                <boxGeometry args={[0.09, 0.95, 0.3]} />
                <meshLambertMaterial color={MANE} flatShading />
              </mesh>
              <group position={[0, 0.82, 0.44]} rotation={[2.0, 0, 0]}>
                <mesh position={[0, 0.2, 0]} castShadow>
                  <cylinderGeometry args={[0.12, 0.2, 0.62, 7]} />
                  <meshLambertMaterial color={HORSE} flatShading />
                </mesh>
                <mesh position={[0, 0.5, 0]}>
                  <sphereGeometry args={[0.125, 7, 6]} />
                  <meshLambertMaterial color={HORSE_D} flatShading />
                </mesh>
                {/* golden chamfron */}
                <mesh position={[0, 0.14, -0.14]}>
                  <boxGeometry args={[0.2, 0.5, 0.06]} />
                  <meshLambertMaterial color={GOLD} flatShading />
                </mesh>
                <mesh position={[0.1, -0.08, -0.12]} rotation={[-1.4, 0, 0.2]}>
                  <coneGeometry args={[0.05, 0.2, 4]} />
                  <meshLambertMaterial color={HORSE} flatShading />
                </mesh>
                <mesh position={[-0.1, -0.08, -0.12]} rotation={[-1.4, 0, -0.2]}>
                  <coneGeometry args={[0.05, 0.2, 4]} />
                  <meshLambertMaterial color={HORSE} flatShading />
                </mesh>
              </group>
            </group>
            <group ref={tail} position={[0, 1.38, -0.92]}>
              <mesh position={[0, -0.42, 0]} castShadow>
                <coneGeometry args={[0.13, 0.95, 6]} />
                <meshLambertMaterial color={MANE} flatShading />
              </mesh>
            </group>
            <Leg x={0.24} z={0.6} front store={legs[0]} />
            <Leg x={-0.24} z={0.6} front store={legs[1]} />
            <Leg x={0.25} z={-0.62} front={false} store={legs[2]} />
            <Leg x={-0.25} z={-0.62} front={false} store={legs[3]} />

            {/* the king */}
            <group ref={rider} position={[0, 1.55, -0.05]} scale={1.12}>
              {[-1, 1].map((s) => (
                <group key={s} position={[s * 0.36, 0.02, 0.05]} rotation={[-0.35, 0, s * 0.18]}>
                  <mesh position={[0, -0.3, 0]} castShadow>
                    <boxGeometry args={[0.17, 0.7, 0.2]} />
                    <meshLambertMaterial color={STEEL} flatShading />
                  </mesh>
                  <mesh position={[0, -0.68, 0.07]}>
                    <boxGeometry args={[0.16, 0.14, 0.32]} />
                    <meshLambertMaterial color={GOLD_D} flatShading />
                  </mesh>
                </group>
              ))}
              <mesh position={[0, 0.42, 0]} castShadow>
                <cylinderGeometry args={[0.3, 0.24, 0.8, 8]} />
                <meshLambertMaterial color={GOLD} flatShading />
              </mesh>
              <mesh position={[0, 0.42, 0.2]}>
                <boxGeometry args={[0.22, 0.4, 0.14]} />
                <meshLambertMaterial color={ROYAL} flatShading />
              </mesh>
              {/* hair */}
              <mesh position={[0, 1.06, -0.1]}>
                <sphereGeometry args={[0.175, 8, 7]} />
                <meshLambertMaterial color="#4a3020" flatShading />
              </mesh>
              {[-1, 1].map((s) => (
                <mesh key={s} position={[s * 0.38, 0.78, 0]}>
                  <sphereGeometry args={[0.17, 7, 6]} />
                  <meshLambertMaterial color={GOLD_D} flatShading />
                </mesh>
              ))}
              {/* rein arm */}
              <group position={[-0.4, 0.74, 0]} rotation={[-0.9, 0, 0]}>
                <mesh position={[0, -0.28, 0]}>
                  <boxGeometry args={[0.13, 0.6, 0.13]} />
                  <meshLambertMaterial color={STEEL} flatShading />
                </mesh>
              </group>
              {/* sword arm */}
              <group ref={swordArm} position={[0.42, 0.76, 0]}>
                <mesh position={[0, -0.28, 0]}>
                  <boxGeometry args={[0.13, 0.6, 0.13]} />
                  <meshLambertMaterial color={STEEL} flatShading />
                </mesh>
                <group position={[0, -0.58, 0]} rotation={[-1.35, 0, 0]}>
                  <mesh position={[0, -0.75, 0]}>
                    <boxGeometry args={[0.07, 1.3, 0.025]} />
                    <meshStandardMaterial color="#f4f6fa" metalness={0.8} roughness={0.25} emissive="#8a8f9a" emissiveIntensity={0.35} />
                  </mesh>
                  <mesh position={[0, -0.08, 0]}>
                    <boxGeometry args={[0.34, 0.06, 0.07]} />
                    <meshLambertMaterial color={GOLD} flatShading />
                  </mesh>
                </group>
              </group>
              <mesh position={[0, 1.02, 0.01]} castShadow>
                <sphereGeometry args={[0.2, 9, 8]} />
                <meshLambertMaterial color="#e8c4a0" flatShading />
              </mesh>
              <mesh position={[0, 0.94, 0.1]}>
                <boxGeometry args={[0.24, 0.18, 0.2]} />
                <meshLambertMaterial color="#8a6a48" flatShading />
              </mesh>
              {/* crown */}
              <mesh position={[0, 1.2, 0]}>
                <cylinderGeometry args={[0.22, 0.2, 0.14, 10]} />
                <meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.3} emissive="#a06a10" emissiveIntensity={0.5} />
              </mesh>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <mesh key={i} position={[Math.sin((i / 6) * Math.PI * 2) * 0.2, 1.33, Math.cos((i / 6) * Math.PI * 2) * 0.2]}>
                  <coneGeometry args={[0.045, 0.16, 4]} />
                  <meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.3} emissive="#a06a10" emissiveIntensity={0.5} />
                </mesh>
              ))}
              <mesh ref={cape} geometry={capeGeo} position={[0, 0.82, -0.26]} castShadow>
                <meshLambertMaterial color="#d9a531" side={THREE.DoubleSide} emissive="#6a4a08" emissiveIntensity={0.25} />
              </mesh>
            </group>
          </group>
        </group>
      </group>
      <instancedMesh ref={dust} args={[undefined, undefined, DUST]} frustumCulled={false} renderOrder={5}>
        <icosahedronGeometry args={[1, 1]} />
        <meshLambertMaterial color="#c9b48a" transparent opacity={0.5} depthWrite={false} />
      </instancedMesh>
      <group ref={marker} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.75, 1.0, 28]} />
          <meshBasicMaterial color="#ffd66b" transparent opacity={0.9} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh position={[0, 1.3, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.28, 0.8, 4]} />
          <meshBasicMaterial color="#ffd66b" toneMapped={false} />
        </mesh>
      </group>
    </>
  );
}
