import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { LOCATIONS, NPCS } from '../campaign/worldData';
import { useCampaign } from '../campaign/store';
import {
  HALF, W, angDiff, cutUniforms, duckUniforms, biomeAt, clamp, feedTrail, groundY, inWater, resetTrail, resolveCollision, roadDist, terrainH, timeUniform,
} from './core';

const WALK = 6.5;
const GALLOP = 11.5;

const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _p = new THREE.Vector3();
const _look = new THREE.Vector3();

export function teleportHero(x: number, z: number, heading?: number) {
  const h = W.hero;
  h.x = clamp(x, -HALF, HALF);
  h.z = clamp(z, -HALF, HALF);
  const r = resolveCollision(h.x, h.z, 0.7);
  h.x = r.x;
  h.z = r.z;
  if (heading !== undefined) h.heading = heading;
  h.y = groundY(h.x, h.z);
  h.speed = 0;
  W.input.target = null;
  W.cam.yaw = h.heading + Math.PI;
  resetTrail();
  camTarget.set(h.x, h.y + 2.5, h.z);
  camReady = false;
}

const camTarget = new THREE.Vector3();
let camReady = false;


function stepHero(dt: number) {
  const inp = W.input;
  const h = W.hero;
  let mx = 0;
  let mz = 0;
  let mag = 0;
  let far = false;
  const ix = clamp(inp.kx + inp.jx, -1, 1);
  const iz = clamp(inp.kz + inp.jz, -1, 1);
  if (ix !== 0 || iz !== 0) {
    const yaw = W.cam.yaw;
    mx = -Math.sin(yaw) * iz + Math.cos(yaw) * ix;
    mz = -Math.cos(yaw) * iz - Math.sin(yaw) * ix;
    mag = Math.min(1, Math.hypot(ix, iz));
    const l = Math.hypot(mx, mz) || 1;
    mx /= l;
    mz /= l;
    inp.target = null;
  } else if (inp.target) {
    const dx = inp.target.x - h.x;
    const dz = inp.target.z - h.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.9) inp.target = null;
    else {
      mx = dx / d;
      mz = dz / d;
      mag = Math.min(1, d / 3 + 0.3);
      far = d > 16;
    }
  }
  const gallop = mag > 0 && (inp.run || inp.runToggle || far || Math.hypot(inp.jx, inp.jz) > 0.93);
  h.wet = inWater(h.x, h.z);
  let top = (gallop ? GALLOP : WALK) * mag;
  if (h.wet) top *= 0.5;
  else if (roadDist(h.x, h.z) < 2.2) top *= 1.15;
  let diff = 0;
  if (mag > 0) {
    diff = angDiff(h.heading, Math.atan2(mx, mz));
    const rate = 3.4 + (1 - clamp(h.speed / GALLOP, 0, 1)) * 2.6;
    h.heading += clamp(diff, -rate * dt, rate * dt);
    top *= Math.max(0.22, Math.cos(diff));
    W.moved = true;
  }
  h.gallop = gallop;
  h.speed += (top - h.speed) * Math.min(1, dt * (top > h.speed ? 2.6 : 5));
  if (h.speed < 0.02) h.speed = 0;
  h.lean += (clamp(diff * 1.3, -1, 1) * clamp(h.speed / WALK, 0, 1) - h.lean) * Math.min(1, dt * 5);
  if (h.speed > 0) {
    let nx = h.x + Math.sin(h.heading) * h.speed * dt;
    let nz = h.z + Math.cos(h.heading) * h.speed * dt;
    const r = resolveCollision(nx, nz, 0.7);
    nx = clamp(r.x, -HALF, HALF);
    nz = clamp(r.z, -HALF, HALF);
    const moved = Math.hypot(nx - h.x, nz - h.z);
    // blocked by a wall: do not keep running on the spot
    if (moved < h.speed * dt * 0.25) h.speed *= 0.8;
    h.x = nx;
    h.z = nz;
    h.phase += moved * (1.5 - 0.35 * clamp((h.speed - WALK) / (GALLOP - WALK), 0, 1));
  }
  const gy = groundY(h.x, h.z);
  h.y += (gy - h.y) * Math.min(1, dt * 14);
  feedTrail();
}

function findNear() {
  const h = W.hero;
  let best = '';
  let bd = 4.2;
  for (let i = 0; i < NPCS.length; i++) {
    const n = NPCS[i];
    const d = Math.hypot(h.x - n.pos[0], h.z - n.pos[1]);
    if (d < bd) {
      bd = d;
      best = 'npc:' + n.id;
    }
  }
  if (best) return best;
  let ld = 1e9;
  for (let i = 0; i < LOCATIONS.length; i++) {
    const l = LOCATIONS[i];
    const d = Math.hypot(h.x - l.pos[0], h.z - l.pos[1]) - l.radius - 4;
    if (d < 0 && d < ld) {
      ld = d;
      best = 'loc:' + l.id;
    }
  }
  return best;
}

/** Drives the hero, the camera and time. Mounted first so every view reads fresh state. */
export function Sim() {
  const { camera, gl } = useThree();
  const save = useRef({ t: 0, x: NaN, z: NaN });

  useEffect(() => {
    const st = useCampaign.getState();
    const hero = st.hero ?? { x: 0, z: 78, heading: Math.PI };
    const fresh = Math.abs(hero.x) < 0.01 && Math.abs(hero.z - 78) < 0.01 && hero.heading === 0;
    W.age = 0;
    W.moved = false;
    W.input.kx = W.input.kz = W.input.jx = W.input.jz = 0;
    W.input.run = false;
    W.cam.lastDrag = -10;
    teleportHero(Number.isFinite(hero.x) ? hero.x : 0, Number.isFinite(hero.z) ? hero.z : 78, fresh ? Math.PI : hero.heading || 0);
    W.hero.biome = biomeAt(W.hero.x, W.hero.z);

    W.stats = () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles });
    W.pick = (cx, cy) => {
      const rect = gl.domElement.getBoundingClientRect();
      _ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
      _ray.setFromCamera(_ndc, camera);
      const o = _ray.ray.origin;
      const d = _ray.ray.direction;
      let prev = 0;
      for (let t = 1; t < 260; t += 1) {
        _p.copy(o).addScaledVector(d, t);
        if (_p.y < terrainH(_p.x, _p.z)) {
          let a = prev;
          let b = t;
          for (let k = 0; k < 7; k++) {
            const m = (a + b) / 2;
            _p.copy(o).addScaledVector(d, m);
            if (_p.y < terrainH(_p.x, _p.z)) b = m;
            else a = m;
          }
          const x = clamp(_p.x, -HALF, HALF);
          const z = clamp(_p.z, -HALF, HALF);
          W.input.target = { x, y: groundY(x, z), z };
          return;
        }
        prev = t;
      }
    };
    return () => {
      W.pick = null;
      W.stats = null;
      const h = W.hero;
      useCampaign.getState().setHero(h.x, h.z, h.heading);
    };
  }, [camera, gl]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const h = W.hero;
    if (!W.paused) {
      W.clock += dt;
      W.age += dt;
      timeUniform.value = W.clock;
      stepHero(dt);
      W.near = findNear();
      const s = save.current;
      s.t += dt;
      if (s.t > 0.5) {
        s.t = 0;
        h.biome = biomeAt(h.x, h.z);
        if (h.x !== s.x || h.z !== s.z) {
          s.x = h.x;
          s.z = h.z;
          useCampaign.getState().setHero(h.x, h.z, h.heading);
        }
      }
    }

    // chase camera
    const cam = W.cam;
    const inp = W.input;
    if (!W.paused && h.speed > 1.5 && W.clock - cam.lastDrag > 2.5 && inp.kz + inp.jz >= -0.2) {
      const want = h.heading + Math.PI;
      cam.yaw += angDiff(cam.yaw, want) * Math.min(1, dt * 0.9);
    }
    _look.set(h.x, h.y + 2.5, h.z);
    if (!camReady) {
      camTarget.copy(_look);
      camReady = true;
    } else camTarget.lerp(_look, 1 - Math.exp(-dt * 9));
    const cp = Math.cos(cam.pitch);
    const camDist = cam.dist;
    let cx = camTarget.x + Math.sin(cam.yaw) * cp * camDist;
    let cz = camTarget.z + Math.cos(cam.yaw) * cp * camDist;
    let cy = camTarget.y + Math.sin(cam.pitch) * camDist;
    const floor = terrainH(cx, cz) + 1.2;
    if (cy < floor) cy = floor;
    cx = clamp(cx, -150, 150);
    cz = clamp(cz, -150, 150);
    camera.position.set(cx, cy, cz);
    // trees between the camera and the King duck out of the way (see Terrain)
    const dl = Math.hypot(cx - h.x, cz - h.z) || 1;
    cutUniforms.uCutA.value.set(cx, cy, cz);
    cutUniforms.uCutB.value.set(h.x, h.y + 1.4, h.z);
    duckUniforms.uSegA.value.set(cx, cz);
    duckUniforms.uSegB.value.set(h.x + ((cx - h.x) / dl) * 2.2, h.z + ((cz - h.z) / dl) * 2.2);
    camera.lookAt(camTarget);
  }, -2);
  return null;
}
