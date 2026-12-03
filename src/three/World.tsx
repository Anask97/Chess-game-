import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { bannerTex, groundTex, softDot, stoneTex } from './textures';
import { cinema, tickCinema } from './cinema';
import { play } from '../audio/sound';
import { useLook } from './battlelife/useLook';

function Sky() {
  const look = useLook();
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uFlash: { value: 0 },
          uTime: { value: 0 },
          uHorizon: { value: new THREE.Color() },
          uMid: { value: new THREE.Color() },
          uZenith: { value: new THREE.Color() },
          uStars: { value: 0.6 },
        },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec3 vDir; uniform float uFlash; uniform float uTime; uniform vec3 uHorizon; uniform vec3 uMid; uniform vec3 uZenith; uniform float uStars;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
            return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
          void main(){
            float h = vDir.y;
            vec3 horizon = uHorizon;
            vec3 mid = uMid;
            vec3 zenith = uZenith;
            vec3 col = mix(horizon, mid, smoothstep(-0.05, 0.18, h));
            col = mix(col, zenith, smoothstep(0.15, 0.7, h));
            vec2 uv = vDir.xz / (h + 0.35) * 2.0;
            float clouds = noise(uv + uTime*0.01) * 0.6 + noise(uv*2.3 - uTime*0.015) * 0.4;
            col *= 0.75 + clouds * 0.45;
            float stars = step(0.997, hash(floor(vDir.xz * 300.0 + vDir.y * 200.0))) * smoothstep(0.25, 0.6, h);
            col += stars * uStars;
            col += vec3(0.55, 0.6, 0.85) * uFlash * (0.4 + clouds);
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    [],
  );
  useEffect(() => {
    // the shader works in raw (sRGB-looking) values, as the original constants did
    (mat.uniforms.uHorizon.value as THREE.Color).set(look.skyHorizon).convertLinearToSRGB();
    (mat.uniforms.uMid.value as THREE.Color).set(look.skyMid).convertLinearToSRGB();
    (mat.uniforms.uZenith.value as THREE.Color).set(look.skyZenith).convertLinearToSRGB();
    mat.uniforms.uStars.value = look.stars;
  }, [look, mat]);
  useFrame(({ clock }) => {
    mat.uniforms.uFlash.value = cinema.lightning;
    mat.uniforms.uTime.value = clock.elapsedTime;
  });
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[150, 32, 16]} />
    </mesh>
  );
}

function Mountains() {
  const look = useLook();
  const ref = useRef<THREE.InstancedMesh>(null);
  const N = 46;
  const geo = useMemo(() => new THREE.ConeGeometry(1, 1, 5), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#120c10', roughness: 1, flatShading: true }), []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + Math.random() * 0.1;
      const d = 55 + Math.random() * 35;
      const h = 10 + Math.random() * 22;
      const r = 8 + Math.random() * 10;
      m.compose(new THREE.Vector3(Math.cos(a) * d, h / 2 - 1.5, Math.sin(a) * d), q, new THREE.Vector3(r, h, r));
      ref.current?.setMatrixAt(i, m);
    }
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, []);
  useEffect(() => {
    mat.color.set(look.mountains);
  }, [look, mat]);
  return <instancedMesh ref={ref} args={[geo, mat, N]} frustumCulled={false} raycast={() => null} />;
}

function Platform() {
  const look = useLook();
  const stone = useMemo(() => {
    const t = stoneTex().clone();
    t.needsUpdate = true;
    t.repeat.set(3, 3);
    return new THREE.MeshStandardMaterial({ map: t, color: '#9c928a', roughness: 0.9 });
  }, []);
  const stone2 = useMemo(() => {
    const t = stoneTex().clone();
    t.needsUpdate = true;
    t.repeat.set(4, 1);
    return new THREE.MeshStandardMaterial({ map: t, color: '#7a706a', roughness: 0.95 });
  }, []);
  const ground = useMemo(() => new THREE.MeshStandardMaterial({ map: groundTex(), color: '#7a6a66', roughness: 1 }), []);
  useEffect(() => {
    ground.color.set(look.ground);
    stone.color.set(look.stone);
    stone2.color.set(look.stone).multiplyScalar(0.78);
  }, [look, ground, stone, stone2]);
  return (
    <group>
      <mesh position={[0, -1.05, 0]} rotation={[0, Math.PI / 8, 0]} material={stone} receiveShadow castShadow>
        <cylinderGeometry args={[8.3, 8.6, 0.9, 8]} />
      </mesh>
      <mesh position={[0, -1.7, 0]} rotation={[0, Math.PI / 8, 0]} material={stone2} receiveShadow>
        <cylinderGeometry args={[9.6, 10.2, 0.6, 8]} />
      </mesh>
      <mesh position={[0, -2.0, 0]} rotation={[-Math.PI / 2, 0, 0]} material={ground} receiveShadow>
        <planeGeometry args={[400, 400]} />
      </mesh>
    </group>
  );
}

/** Flickering flame made of additive sprites. */
function Fire({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const N = 26;
  const pts = useRef<THREE.Points>(null);
  const light = useRef<THREE.PointLight>(null);
  const data = useMemo(() => {
    const pos = new Float32Array(N * 3);
    const life = new Float32Array(N).map(() => Math.random());
    const seed = new Float32Array(N).map(() => Math.random());
    return { pos, life, seed };
  }, []);
  const mat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: softDot(),
        size: 0.9 * scale,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
        toneMapped: false,
      }),
    [scale],
  );
  const colors = useMemo(() => new Float32Array(N * 3), []);
  useFrame(({ clock }, delta) => {
    const d = Math.min(delta, 0.05);
    for (let i = 0; i < N; i++) {
      data.life[i] += d * (1.2 + data.seed[i]);
      if (data.life[i] > 1) data.life[i] -= 1;
      const l = data.life[i];
      const ang = data.seed[i] * 40 + clock.elapsedTime * 2;
      const r = (1 - l) * 0.22 * scale;
      data.pos[i * 3] = Math.cos(ang) * r;
      data.pos[i * 3 + 1] = l * 1.1 * scale;
      data.pos[i * 3 + 2] = Math.sin(ang) * r;
      const k = (1 - l) * (1 - l);
      colors[i * 3] = 1 * k + 0.1;
      colors[i * 3 + 1] = (0.55 - l * 0.4) * k;
      colors[i * 3 + 2] = 0.1 * k;
    }
    if (pts.current) {
      pts.current.geometry.attributes.position.needsUpdate = true;
      pts.current.geometry.attributes.color.needsUpdate = true;
    }
    if (light.current) light.current.intensity = (14 + Math.sin(clock.elapsedTime * 13 + position[0]) * 3 + Math.random() * 3) * scale;
  });
  return (
    <group position={position}>
      <points ref={pts} material={mat}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[data.pos, 3]} />
          <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        </bufferGeometry>
      </points>
      <pointLight ref={light} color="#ff8c3a" intensity={14} distance={13} decay={1.6} position={[0, 0.6, 0]} />
    </group>
  );
}

function Brazier({ position }: { position: [number, number, number] }) {
  const iron = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a2622', metalness: 0.8, roughness: 0.5 }), []);
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ map: stoneTex(), color: '#8f857c', roughness: 0.9 }), []);
  return (
    <group position={position}>
      <mesh position={[0, 0.2, 0]} material={stone} castShadow receiveShadow>
        <cylinderGeometry args={[0.45, 0.6, 1.6, 8]} />
      </mesh>
      <mesh position={[0, 1.1, 0]} material={iron} castShadow>
        <cylinderGeometry args={[0.55, 0.3, 0.35, 12, 1, true]} />
      </mesh>
      <mesh position={[0, 1.12, 0]}>
        <cylinderGeometry args={[0.48, 0.48, 0.05, 12]} />
        <meshBasicMaterial color="#ff6a1a" toneMapped={false} />
      </mesh>
      <Fire position={[0, 1.15, 0]} />
    </group>
  );
}

function Banner({ position, side }: { position: [number, number, number]; side: 'w' | 'b' }) {
  const cloth = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => new THREE.PlaneGeometry(1.3, 2.6, 12, 20), []);
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array as Float32Array), [geo]);
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: bannerTex(side), side: THREE.DoubleSide, roughness: 0.8, transparent: true, alphaTest: 0.5 }),
    [side],
  );
  const pole = useMemo(() => new THREE.MeshStandardMaterial({ color: side === 'w' ? '#c9a24a' : '#3a3a40', metalness: 0.9, roughness: 0.35 }), [side]);
  useFrame(({ clock }) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const t = clock.elapsedTime;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      const y = base[i * 3 + 1];
      const k = (x + 0.65) / 1.3;
      pos.setZ(i, Math.sin(x * 3 + t * 2.2 + y * 0.8 + position[0]) * 0.12 * k + Math.sin(t * 1.3 + y * 2) * 0.04 * k);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  });
  const facing = side === 'w' ? 0 : Math.PI;
  return (
    <group position={position} rotation={[0, facing, 0]}>
      <mesh position={[0, 1.6, 0]} material={pole} castShadow>
        <cylinderGeometry args={[0.05, 0.06, 5.2, 8]} />
      </mesh>
      <mesh position={[0, 4.25, 0]} material={pole}>
        <sphereGeometry args={[0.12, 12, 8]} />
      </mesh>
      <mesh position={[0.68, 4.0, 0]} rotation={[0, 0, Math.PI / 2]} material={pole}>
        <cylinderGeometry args={[0.03, 0.03, 1.5, 6]} />
      </mesh>
      <mesh ref={cloth} geometry={geo} material={mat} position={[0.7, 2.7, 0]} castShadow />
    </group>
  );
}

function Embers() {
  const look = useLook();
  const N = 220;
  const ref = useRef<THREE.Points>(null);
  const data = useMemo(() => {
    const pos = new Float32Array(N * 3);
    const vel = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 1] = Math.random() * 10 - 1;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 30;
      vel[i] = 0.2 + Math.random() * 0.5;
    }
    return { pos, vel };
  }, []);
  const mat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: softDot(),
        size: 0.12,
        color: '#ff9a4a',
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => {
    mat.color.set(look.ember);
    mat.opacity = look.emberOpacity;
  }, [look, mat]);
  useFrame(({ clock }, delta) => {
    const d = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    for (let i = 0; i < N; i++) {
      data.pos[i * 3 + 1] += data.vel[i] * d;
      data.pos[i * 3] += Math.sin(t * 0.7 + i) * d * 0.3 + d * 0.15;
      if (data.pos[i * 3 + 1] > 10) {
        data.pos[i * 3 + 1] = -1;
        data.pos[i * 3] = (Math.random() - 0.5) * 30;
        data.pos[i * 3 + 2] = (Math.random() - 0.5) * 30;
      }
    }
    if (ref.current) ref.current.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref} material={mat}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.pos, 3]} />
      </bufferGeometry>
    </points>
  );
}

function Lights() {
  const hemi = useRef<THREE.HemisphereLight>(null);
  const amb = useRef<THREE.AmbientLight>(null);
  const key = useRef<THREE.DirectionalLight>(null);
  const rim = useRef<THREE.DirectionalLight>(null);
  const look = useLook();
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    hemi.current?.color.set(look.hemiSky);
    hemi.current?.groundColor.set(look.hemiGround);
    amb.current?.color.set(look.ambient);
    if (key.current) {
      key.current.color.set(look.keyColor);
      key.current.intensity = look.keyI;
    }
    if (rim.current) {
      rim.current.color.set(look.rimColor);
      rim.current.intensity = look.rimI;
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.set(look.fog);
      scene.fog.density = look.fogDensity;
    }
    if (scene.background instanceof THREE.Color) scene.background.set(look.bg);
  }, [look, scene]);
  const nextBolt = useRef(performance.now() + 9000);
  const { size } = useThree();
  const mobile = Math.min(size.width, size.height) < 600;
  useFrame((_, delta) => {
    tickCinema(delta);
    const now = performance.now();
    if (now > nextBolt.current) {
      nextBolt.current = now + 14000 + Math.random() * 22000;
      cinema.lightning = 1;
      setTimeout(() => (cinema.lightning = Math.max(cinema.lightning, 0.7)), 140);
      setTimeout(() => play('thunder', 0.7), 400 + Math.random() * 900);
    }
    if (hemi.current) hemi.current.intensity = look.hemiI + cinema.lightning * 2.2;
    if (amb.current) amb.current.intensity = 0.22 + cinema.flash * 0.9;
  });
  return (
    <>
      <ambientLight ref={amb} intensity={0.22} color="#b0a0c0" />
      <hemisphereLight ref={hemi} args={['#5a6aa0', '#2a1210', 0.55]} />
      <directionalLight
        ref={key}
        position={[6, 13, 7]}
        intensity={2.6}
        color="#ffd7a0"
        castShadow
        shadow-mapSize-width={mobile ? 1024 : 2048}
        shadow-mapSize-height={mobile ? 1024 : 2048}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <directionalLight ref={rim} position={[-9, 6, -9]} intensity={1.6} color="#6a8cff" />
      <directionalLight position={[0, 3, 12]} intensity={0.35} color="#ffb070" />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2.2} color="#ffcf8a" position={[5, 6, 5]} scale={[8, 4, 1]} form="rect" target={[0, 0, 0]} />
        <Lightformer intensity={1.4} color="#7f98ff" position={[-6, 4, -6]} scale={[8, 3, 1]} form="rect" target={[0, 0, 0]} />
        <Lightformer intensity={0.45} color="#ff6a4a" position={[0, -3, 6]} scale={[10, 2, 1]} form="rect" target={[0, 0, 0]} />
        <Lightformer intensity={0.8} color="#ffe6c0" position={[0, 2, 9]} scale={[16, 5, 1]} form="rect" target={[0, 0, 0]} />
        <Lightformer intensity={0.6} color="#c0c8ff" position={[-9, 2, 2]} scale={[6, 6, 1]} form="rect" target={[0, 0, 0]} />
        <Lightformer intensity={0.6} color="#ffd8a0" position={[9, 2, -2]} scale={[6, 6, 1]} form="rect" target={[0, 0, 0]} />
        <Lightformer intensity={0.7} color="#ffffff" position={[0, 9, 0]} scale={[6, 6, 1]} form="circle" target={[0, 0, 0]} />
      </Environment>
    </>
  );
}

export function World() {
  return (
    <group>
      <Lights />
      <Sky />
      <Mountains />
      <Platform />
      {(
        [
          [-6.4, -1.4, 6.4],
          [6.4, -1.4, 6.4],
          [-6.4, -1.4, -6.4],
          [6.4, -1.4, -6.4],
        ] as [number, number, number][]
      ).map((p, i) => (
        <Brazier key={i} position={p} />
      ))}
      {/* Aurelia's standards flank the board so a low camera never looks through them */}
      <Banner position={[-8.0, -1.5, 4.6]} side="w" />
      <Banner position={[6.7, -1.5, 4.6]} side="w" />
      <Banner position={[3.2, -1.5, -7.6]} side="b" />
      <Banner position={[-2.0, -1.5, -7.6]} side="b" />
      <Embers />
    </group>
  );
}
