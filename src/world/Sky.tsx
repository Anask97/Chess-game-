import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { TAU, W, mulberry, tod, updateTod, groundY } from './core';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();

/** Seconds of real time per in-game day. */
const DAY_SECONDS = 420;

export function Sky() {
  const { scene, camera } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const torch = useRef<THREE.PointLight>(null);
  const dome = useRef<THREE.Mesh>(null);
  const stars = useRef<THREE.Points>(null);
  const sunDisc = useRef<THREE.Mesh>(null);
  const moonDisc = useRef<THREE.Mesh>(null);
  const clouds = useRef<THREE.InstancedMesh>(null);
  const wingL = useRef<THREE.InstancedMesh>(null);
  const wingR = useRef<THREE.InstancedMesh>(null);
  const embers = useRef<THREE.Points>(null);

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Color() } },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSun; uniform vec3 uGlow; varying vec3 vDir;
          void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0);
            vec3 col = mix(uHor, uTop, pow(h, 0.55));
            float g = max(dot(d, uSun), 0.0);
            col += uGlow * (pow(g, 8.0) * 0.35 + pow(g, 90.0) * 0.5) * (1.0 - h * 0.6);
            col = mix(col, uHor * 0.9, smoothstep(0.0, -0.25, d.y));
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );

  const starGeo = useMemo(() => {
    const rnd = mulberry(77);
    const n = 700;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU;
      const y = 0.08 + rnd() * 0.92;
      const r = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(a) * r * 360;
      pos[i * 3 + 1] = y * 360;
      pos[i * 3 + 2] = Math.sin(a) * r * 360;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  const cloudData = useMemo(() => {
    const rnd = mulberry(5);
    const list: { x: number; y: number; z: number; sx: number; sy: number; sz: number; v: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const cx = (rnd() - 0.5) * 420;
      const cz = (rnd() - 0.5) * 420;
      const cy = 58 + rnd() * 26;
      const v = 1.2 + rnd() * 1.4;
      const puffs = 3 + Math.floor(rnd() * 3);
      for (let k = 0; k < puffs; k++) {
        const s = 9 + rnd() * 10;
        list.push({ x: cx + (k - puffs / 2) * 9 + rnd() * 4, y: cy + rnd() * 3, z: cz + (rnd() - 0.5) * 9, sx: s * 1.5, sy: s * 0.42, sz: s, v });
      }
    }
    return list;
  }, []);

  const birds = useMemo(() => {
    const rnd = mulberry(9);
    const centres: [number, number][] = [[0, 80], [28, 56], [-60, 14], [10, 20], [0, -84], [60, -34], [-30, -8], [-10, 46]];
    return Array.from({ length: 22 }, (_, i) => {
      const c = centres[i % centres.length];
      return { cx: c[0], cz: c[1], r: 7 + rnd() * 16, h: 14 + rnd() * 14, sp: (0.25 + rnd() * 0.3) * (rnd() < 0.5 ? -1 : 1), ph: rnd() * TAU, dark: c[1] < -20 };
    });
  }, []);

  const emberData = useMemo(() => {
    const rnd = mulberry(15);
    const n = 260;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      // most embers drift over the Black Throne, the rest over the ash lands
      const overThrone = rnd() < 0.55;
      const a = rnd() * TAU;
      const r = Math.sqrt(rnd()) * (overThrone ? 34 : 40);
      seed[i * 3] = (overThrone ? 0 : 62) + Math.cos(a) * r;
      seed[i * 3 + 1] = (overThrone ? -84 : -44) + Math.sin(a) * r;
      seed[i * 3 + 2] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { g, seed, n };
  }, []);

  const wingGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.16, 0, 0, -0.16, 0.85, 0, -0.1], 3));
    g.computeVertexNormals();
    return g;
  }, []);

  useLayoutEffect(() => {
    scene.fog = new THREE.Fog('#b9d6ee', 55, 230);
    updateTod(W.time);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    if (!W.paused) W.time = (W.time + (dt * 24) / DAY_SECONDS) % 24;
    updateTod(W.time);
    const t = W.clock;
    const hx = W.hero.x;
    const hz = W.hero.z;

    if (scene.fog) {
      const fog = scene.fog as THREE.Fog;
      fog.color.copy(tod.fog);
      fog.near = 55 - tod.night * 20;
      fog.far = 230 - tod.night * 50;
    }
    scene.background = null;
    skyMat.uniforms.uTop.value.copy(tod.skyTop);
    skyMat.uniforms.uHor.value.copy(tod.fog);
    skyMat.uniforms.uSun.value.copy(tod.dir);
    skyMat.uniforms.uGlow.value.copy(tod.sun);
    if (dome.current) dome.current.position.copy(camera.position);

    if (sun.current) {
      const l = sun.current;
      l.color.copy(tod.sun);
      l.intensity = tod.sunIntensity;
      // snap the shadow frustum to texels so shadows do not swim
      const sx = Math.round(hx / 2) * 2;
      const sz = Math.round(hz / 2) * 2;
      l.target.position.set(sx, W.hero.y, sz);
      l.position.set(sx + tod.dir.x * 90, W.hero.y + tod.dir.y * 90, sz + tod.dir.z * 90);
      l.target.updateMatrixWorld();
    }
    if (hemi.current) {
      hemi.current.color.copy(tod.hemiSky);
      hemi.current.groundColor.copy(tod.hemiGround);
      hemi.current.intensity = tod.hemiIntensity;
    }
    if (torch.current) {
      torch.current.position.set(hx, W.hero.y + 3.2, hz);
      torch.current.intensity = tod.night * (26 + Math.sin(t * 9) * 2.5 + Math.sin(t * 23) * 1.5);
    }
    if (stars.current) {
      stars.current.position.copy(camera.position);
      stars.current.rotation.y = t * 0.004;
      (stars.current.material as THREE.PointsMaterial).opacity = Math.max(0, tod.night * 1.25 - 0.25);
      stars.current.visible = tod.night > 0.2;
    }
    if (sunDisc.current) {
      sunDisc.current.position.copy(camera.position).addScaledVector(tod.sunDir, 330);
      sunDisc.current.lookAt(camera.position);
      sunDisc.current.visible = tod.sunDir.y > -0.08;
    }
    if (moonDisc.current) {
      moonDisc.current.position.copy(camera.position).addScaledVector(tod.sunDir, -330);
      moonDisc.current.lookAt(camera.position);
      moonDisc.current.visible = tod.sunDir.y < 0.08;
    }
    if (clouds.current) {
      const m = clouds.current;
      for (let i = 0; i < cloudData.length; i++) {
        const c = cloudData[i];
        const x = ((((c.x + t * c.v + 260) % 520) + 520) % 520) - 260;
        _m.compose(_v.set(x, c.y, c.z), _q.identity(), _s.set(c.sx, c.sy, c.sz));
        m.setMatrixAt(i, _m);
      }
      m.instanceMatrix.needsUpdate = true;
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.copy(tod.hemiSky).lerp(_c.set(1, 1, 1), 0.55 * (1 - tod.night)).lerp(tod.sun, 0.25).multiplyScalar(1 - tod.night * 0.72);
    }
    if (wingL.current && wingR.current) {
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        const a = b.ph + t * b.sp;
        const x = b.cx + Math.cos(a) * b.r;
        const z = b.cz + Math.sin(a) * b.r;
        const y = groundY(b.cx, b.cz) + b.h + Math.sin(a * 2.3 + b.ph) * 1.6;
        const heading = Math.atan2(-Math.sin(a) * b.sp, Math.cos(a) * b.sp);
        const flap = Math.sin(t * 7 + b.ph * 5) * 0.65;
        const sc = b.dark ? 1.5 : 1.1;
        _e.set(0, heading, flap, 'YXZ');
        _m.compose(_v.set(x, y, z), _q.setFromEuler(_e), _s.set(sc, sc, sc));
        wingR.current.setMatrixAt(i, _m);
        _e.set(0, heading, -flap, 'YXZ');
        _m.compose(_v, _q.setFromEuler(_e), _s.set(-sc, sc, sc));
        wingL.current.setMatrixAt(i, _m);
      }
      wingL.current.instanceMatrix.needsUpdate = true;
      wingR.current.instanceMatrix.needsUpdate = true;
    }
    if (embers.current) {
      const pos = emberData.g.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const seed = emberData.seed;
      for (let i = 0; i < emberData.n; i++) {
        const life = (seed[i * 3 + 2] + t * (0.035 + (i % 7) * 0.006)) % 1;
        arr[i * 3] = seed[i * 3] + Math.sin(t * 0.6 + i) * 1.5 + life * 5;
        arr[i * 3 + 1] = 1 + life * 30;
        arr[i * 3 + 2] = seed[i * 3 + 1] + Math.cos(t * 0.5 + i * 1.7) * 1.5;
      }
      pos.needsUpdate = true;
    }
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={['#cfe2ff', '#5a5238', 0.9]} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-46}
        shadow-camera-right={46}
        shadow-camera-top={46}
        shadow-camera-bottom={-46}
        shadow-camera-near={10}
        shadow-camera-far={190}
        shadow-bias={-0.0008}
        shadow-normalBias={0.06}
      />
      <pointLight ref={torch} args={['#ffb060', 0, 26, 1.6]} />
      <mesh ref={dome} material={skyMat} frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[380, 24, 14]} />
      </mesh>
      <points ref={stars} geometry={starGeo} frustumCulled={false} renderOrder={-9}>
        <pointsMaterial color="#dfe8ff" size={2.2} sizeAttenuation={false} transparent opacity={0} depthWrite={false} fog={false} />
      </points>
      <mesh ref={sunDisc} frustumCulled={false} renderOrder={-8}>
        <circleGeometry args={[15, 24]} />
        <meshBasicMaterial color="#fff3c4" fog={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={moonDisc} frustumCulled={false} renderOrder={-8}>
        <circleGeometry args={[11, 24]} />
        <meshBasicMaterial color="#dfe6ff" fog={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <instancedMesh ref={clouds} args={[undefined, undefined, cloudData.length]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 1]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.86} depthWrite={false} fog={false} />
      </instancedMesh>
      <instancedMesh ref={wingL} args={[wingGeo, undefined, birds.length]} frustumCulled={false}>
        <meshBasicMaterial color="#1c1a1e" side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={wingR} args={[wingGeo, undefined, birds.length]} frustumCulled={false}>
        <meshBasicMaterial color="#1c1a1e" side={THREE.DoubleSide} />
      </instancedMesh>
      <points ref={embers} geometry={emberData.g} frustumCulled={false}>
        <pointsMaterial color="#ff8a3a" size={0.2} transparent opacity={0.95} depthWrite={false} toneMapped={false} />
      </points>
    </>
  );
}
