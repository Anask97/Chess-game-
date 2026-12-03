import * as THREE from 'three';
import type { Side } from '../game/types';

export function bodyMaterial(side: Side, spectral: boolean) {
  if (spectral) {
    return new THREE.MeshStandardMaterial({
      color: side === 'w' ? '#9feeff' : '#c58bff',
      emissive: side === 'w' ? '#2fb8e6' : '#8a2be2',
      emissiveIntensity: 0.9,
      metalness: 0.2,
      roughness: 0.3,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
  }
  return side === 'w'
    ? new THREE.MeshStandardMaterial({ color: '#f2c766', metalness: 1, roughness: 0.3, emissive: '#000000' })
    : new THREE.MeshStandardMaterial({ color: '#34343c', metalness: 0.92, roughness: 0.36, emissive: '#000000' });
}

export function trimMaterial(side: Side, spectral: boolean) {
  if (spectral) {
    return new THREE.MeshBasicMaterial({ color: side === 'w' ? '#e6fbff' : '#f0d4ff', transparent: true, opacity: 0.9 });
  }
  return side === 'w'
    ? new THREE.MeshStandardMaterial({ color: '#f3ead6', metalness: 0.15, roughness: 0.35 })
    : new THREE.MeshStandardMaterial({ color: '#5a0505', emissive: '#ff1e1e', emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.4 });
}

export const SIDE_COLORS: Record<Side, { spark: string; spark2: string; frag: string }> = {
  w: { spark: '#ffd27a', spark2: '#fff1c4', frag: '#e8b65c' },
  b: { spark: '#ff3b2f', spark2: '#ff9a6b', frag: '#3a3a44' },
};
