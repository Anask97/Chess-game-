import type { CardId } from '../game/types';

const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export function CardIcon({ id }: { id: CardId }) {
  switch (id) {
    case 'ransom':
      return (
        <svg viewBox="0 0 64 64">
          <path {...common} d="M14 26 L20 14 L27 22 L32 10 L37 22 L44 14 L50 26 Z" />
          <ellipse {...common} cx="32" cy="36" rx="16" ry="5" />
          <path {...common} d="M16 36 v6 c0 3 7 5 16 5 s16-2 16-5 v-6" />
          <path {...common} d="M16 42 v6 c0 3 7 5 16 5 s16-2 16-5 v-6" />
        </svg>
      );
    case 'ambush':
      return (
        <svg viewBox="0 0 64 64">
          <path {...common} d="M12 12 L42 42 M12 12 l10 2 M12 12 l2 10" />
          <path {...common} d="M52 12 L22 42 M52 12 l-10 2 M52 12 l-2 10" />
          <path {...common} d="M38 46 l8 -8 M26 46 l-8 -8 M44 44 l8 8 M20 44 l-8 8" />
        </svg>
      );
    case 'fortify':
      return (
        <svg viewBox="0 0 64 64">
          <path {...common} d="M32 8 L52 16 V30 C52 44 42 52 32 56 C22 52 12 44 12 30 V16 Z" />
          <path {...common} d="M32 16 V48 M20 28 H44" />
        </svg>
      );
    case 'rally':
      return (
        <svg viewBox="0 0 64 64">
          <path {...common} d="M16 56 V8" />
          <path {...common} d="M16 10 C26 6 34 16 48 10 V32 C34 38 26 28 16 32" />
          <path {...common} d="M40 44 l8 4 l-8 4 M30 44 l8 4 l-8 4" />
        </svg>
      );
    case 'firestorm':
      return (
        <svg viewBox="0 0 64 64">
          <path {...common} d="M32 58 C18 58 12 48 14 38 C16 30 22 26 22 18 C28 22 30 28 30 32 C34 26 36 16 32 6 C44 12 52 26 50 40 C48 52 42 58 32 58 Z" />
          <path {...common} d="M32 52 C26 52 24 46 26 42 C28 38 32 36 32 32 C38 36 40 42 38 46 C37 50 35 52 32 52 Z" />
        </svg>
      );
    case 'freeze':
      return (
        <svg viewBox="0 0 64 64">
          {[0, 60, 120].map((r) => (
            <g key={r} transform={`rotate(${r} 32 32)`}>
              <path {...common} d="M32 6 V58 M24 12 L32 20 L40 12 M24 52 L32 44 L40 52" />
            </g>
          ))}
        </svg>
      );
    case 'summon':
      return (
        <svg viewBox="0 0 64 64">
          <circle {...common} cx="32" cy="32" r="26" strokeDasharray="4 5" />
          <text x="32" y="45" textAnchor="middle" fontSize="38" fill="currentColor" fontFamily="serif">♞</text>
        </svg>
      );
    case 'teleport':
      return (
        <svg viewBox="0 0 64 64">
          <path {...common} d="M32 32 m0 -3 a3 3 0 1 1 -3 3 a7 7 0 0 1 7 -7 a11 11 0 0 1 11 11 a15 15 0 0 1 -15 15 a19 19 0 0 1 -19 -19 a23 23 0 0 1 23 -23" />
        </svg>
      );
    case 'divine':
      return (
        <svg viewBox="0 0 64 64">
          <circle {...common} cx="32" cy="26" r="8" />
          {Array.from({ length: 12 }).map((_, i) => (
            <path key={i} {...common} strokeWidth={2} d="M32 12 V6" transform={`rotate(${i * 30} 32 26)`} />
          ))}
          <path {...common} d="M10 40 C18 36 24 40 32 46 C40 40 46 36 54 40 C48 50 40 56 32 58 C24 56 16 50 10 40 Z" />
        </svg>
      );
  }
}
