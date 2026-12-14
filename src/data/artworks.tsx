import React from 'react';
import type { ArtworkPresetId } from '../types/project';

interface ArtworkSceneProps {
  presetId: ArtworkPresetId;
  className?: string;
}

/**
 * Deterministic, self-contained atmospheric SVG artworks for project thumbnails.
 * Zero external image network dependencies; crisp scaling from 40px player thumbs to 340px inspector headers.
 */
export const ProjectArtwork: React.FC<ArtworkSceneProps> = ({ presetId, className = '' }) => {
  switch (presetId) {
    case 'moon-clouds':
      return (
        <svg viewBox="0 0 320 180" className={`w-full h-full object-cover ${className}`} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="mc-sky" x1="0" y1="0" x2="0.8" y2="1">
              <stop offset="0%" stopColor="#1e1b4b" />
              <stop offset="55%" stopColor="#5b21b6" />
              <stop offset="100%" stopColor="#db7093" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#mc-sky)" />
          <circle cx="225" cy="52" r="14" fill="#fde68a" opacity="0.92" />
          <circle cx="225" cy="52" r="24" fill="#fde68a" opacity="0.14" />
          <path d="M0 132 Q55 106 115 124 T230 118 T320 128 L320 180 L0 180 Z" fill="#4c1d95" opacity="0.7" />
          <path d="M0 148 Q70 120 145 142 T270 135 T320 145 L320 180 L0 180 Z" fill="#f472b6" opacity="0.32" />
          <path d="M0 158 Q95 140 190 156 T320 152 L320 180 L0 180 Z" fill="#1e1b4b" opacity="0.85" />
        </svg>
      );

    case 'misty-peaks':
      return (
        <svg viewBox="0 0 320 180" className={`w-full h-full object-cover ${className}`} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="mp-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#mp-sky)" />
          <polygon points="0,165 65,78 125,135 190,54 265,128 320,86 320,180 0,180" fill="#334155" />
          <polygon points="40,180 125,92 205,152 275,98 320,145 320,180" fill="#1e293b" opacity="0.92" />
          <rect y="142" width="320" height="38" fill="#0f172a" opacity="0.55" />
          <path d="M0 130 Q110 116 210 132 T320 126 L320 180 L0 180 Z" fill="#cbd5e1" opacity="0.08" />
        </svg>
      );

    case 'palm-twilight':
      return (
        <svg viewBox="0 0 320 180" className={`w-full h-full object-cover ${className}`} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="pt-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4c1d95" />
              <stop offset="52%" stopColor="#be185d" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#pt-sky)" />
          <circle cx="156" cy="128" r="32" fill="#fbbf24" opacity="0.45" />
          <rect y="148" width="320" height="32" fill="#180c1e" />
          <path d="M235 152 Q242 96 250 48" stroke="#180c1e" strokeWidth="6" fill="none" />
          <path d="M250 50 Q218 36 196 54 M250 50 Q278 32 300 48 M250 50 Q222 58 205 78 M250 50 Q282 58 296 78" stroke="#180c1e" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M185 154 Q190 112 195 76" stroke="#180c1e" strokeWidth="4" fill="none" />
          <path d="M195 78 Q170 68 156 80 M195 78 Q216 66 232 78" stroke="#180c1e" strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'pine-forest':
      return (
        <svg viewBox="0 0 320 180" className={`w-full h-full object-cover ${className}`} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="pf-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1f2926" />
              <stop offset="100%" stopColor="#0f1715" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#pf-bg)" />
          <rect y="95" width="320" height="85" fill="#d1fae5" opacity="0.06" />
          <g fill="#0c1512">
            <polygon points="28,180 52,58 76,180" />
            <polygon points="68,180 96,42 124,180" />
            <polygon points="118,180 146,70 174,180" />
            <polygon points="170,180 202,38 234,180" />
            <polygon points="222,180 250,64 278,180" />
            <polygon points="266,180 294,48 320,180" />
          </g>
          <path d="M0 144 Q90 126 175 142 T320 136 L320 180 L0 180 Z" fill="#94a3b8" opacity="0.14" />
        </svg>
      );

    case 'rainy-window':
      return (
        <svg viewBox="0 0 320 180" className={`w-full h-full object-cover ${className}`} preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="180" fill="#140c24" />
          <rect x="195" y="18" width="96" height="132" rx="4" fill="#6d28d9" opacity="0.65" />
          <rect x="206" y="30" width="34" height="50" fill="#a78bfa" opacity="0.55" />
          <rect x="246" y="30" width="34" height="50" fill="#c4b5fd" opacity="0.45" />
          <rect x="206" y="88" width="34" height="50" fill="#8b5cf6" opacity="0.5" />
          <rect x="246" y="88" width="34" height="50" fill="#7c3aed" opacity="0.45" />
          <rect x="0" y="0" width="160" height="180" fill="#090710" opacity="0.7" />
          <circle cx="90" cy="65" r="5" fill="#a78bfa" opacity="0.3" />
          <circle cx="135" cy="112" r="7" fill="#c084fc" opacity="0.22" />
          <circle cx="52" cy="130" r="4" fill="#8b5cf6" opacity="0.25" />
        </svg>
      );

    case 'starry-moon':
      return (
        <svg viewBox="0 0 320 180" className={`w-full h-full object-cover ${className}`} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="sm-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#090d1f" />
              <stop offset="100%" stopColor="#1e294a" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#sm-bg)" />
          <circle cx="48" cy="36" r="1.2" fill="#e2e8f0" opacity="0.8" />
          <circle cx="94" cy="24" r="1" fill="#e2e8f0" opacity="0.6" />
          <circle cx="145" cy="52" r="1.4" fill="#cbd5e1" opacity="0.75" />
          <circle cx="276" cy="38" r="1.2" fill="#e2e8f0" opacity="0.7" />
          <circle cx="294" cy="76" r="1" fill="#e2e8f0" opacity="0.5" />
          <circle cx="212" cy="58" r="16" fill="#f8fafc" opacity="0.92" />
          <circle cx="212" cy="58" r="30" fill="#93c5fd" opacity="0.14" />
          <path d="M0 132 Q70 105 140 128 T260 116 T320 128 L320 180 L0 180 Z" fill="#0f172a" opacity="0.88" />
          <path d="M0 150 Q95 130 190 148 T320 142 L320 180 L0 180 Z" fill="#0b1120" />
        </svg>
      );

    case 'rainy-street':
      return (
        <svg viewBox="0 0 320 180" className={`w-full h-full object-cover ${className}`} preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="180" fill="#0f131c" />
          <rect y="112" width="320" height="68" fill="#171b26" />
          <circle cx="92" cy="48" r="5" fill="#fb923c" />
          <circle cx="92" cy="48" r="22" fill="#f97316" opacity="0.18" />
          <circle cx="192" cy="64" r="4" fill="#fb923c" />
          <circle cx="192" cy="64" r="16" fill="#f97316" opacity="0.15" />
          <circle cx="248" cy="74" r="3" fill="#38bdf8" opacity="0.8" />
          <rect x="88" y="116" width="8" height="58" fill="#fb923c" opacity="0.4" rx="4" />
          <rect x="188" y="120" width="6" height="48" fill="#fb923c" opacity="0.3" rx="3" />
          <rect x="245" y="122" width="5" height="44" fill="#38bdf8" opacity="0.28" rx="2.5" />
        </svg>
      );

    case 'cherry-blossom':
      return (
        <svg viewBox="0 0 320 180" className={`w-full h-full object-cover ${className}`} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="cb-sky" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1e3a5f" />
              <stop offset="100%" stopColor="#60a5fa" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#cb-sky)" />
          <path d="M120 180 Q155 112 225 56 Q262 28 310 14" stroke="#3f2e26" strokeWidth="6" fill="none" />
          <path d="M185 88 Q164 60 140 44" stroke="#3f2e26" strokeWidth="3.5" fill="none" />
          <circle cx="148" cy="44" r="14" fill="#fbcfe8" opacity="0.88" />
          <circle cx="176" cy="56" r="18" fill="#f9a8d4" opacity="0.85" />
          <circle cx="215" cy="42" r="20" fill="#fbcfe8" opacity="0.92" />
          <circle cx="255" cy="28" r="17" fill="#f9a8d4" opacity="0.86" />
          <circle cx="288" cy="24" r="14" fill="#fce7f3" opacity="0.88" />
          <circle cx="228" cy="68" r="14" fill="#f472b6" opacity="0.72" />
        </svg>
      );

    case 'golden-field':
      return (
        <svg viewBox="0 0 320 180" className={`w-full h-full object-cover ${className}`} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="gf-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#312e81" />
              <stop offset="55%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#fbbf24" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#gf-sky)" />
          <circle cx="165" cy="120" r="26" fill="#fef3c7" opacity="0.7" />
          <path d="M0 132 Q80 120 165 130 T320 126 L320 180 L0 180 Z" fill="#1c1917" opacity="0.75" />
          <path d="M24 180 L28 118 M48 180 L44 106 M74 180 L78 122 M104 180 L100 112 M218 180 L224 114 M246 180 L240 104 M276 180 L282 118" stroke="#0c0a09" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'night-studio':
      return (
        <svg viewBox="0 0 320 180" className={`w-full h-full object-cover ${className}`} preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="180" fill="#11131d" />
          <rect x="40" y="34" width="240" height="112" rx="8" fill="#191c2b" stroke="#2c3148" strokeWidth="1.5" />
          <rect x="58" y="54" width="60" height="72" rx="4" fill="#121420" />
          <circle cx="88" cy="78" r="14" fill="#2b3048" />
          <circle cx="88" cy="108" r="9" fill="#8b5cf6" opacity="0.7" />
          <rect x="132" y="58" width="130" height="28" rx="4" fill="#0f111a" />
          <path d="M140 72 L154 64 L168 78 L184 62 L200 76 L216 66 L232 74 L252 70" stroke="#8b5cf6" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <rect x="132" y="98" width="24" height="24" rx="4" fill="#8b5cf6" opacity="0.85" />
          <rect x="164" y="98" width="24" height="24" rx="4" fill="#272b3f" />
          <rect x="196" y="98" width="24" height="24" rx="4" fill="#272b3f" />
          <rect x="228" y="98" width="24" height="24" rx="4" fill="#272b3f" />
        </svg>
      );

    case 'dusk-horizon':
      return (
        <svg viewBox="0 0 320 180" className={`w-full h-full object-cover ${className}`} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="dh-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="65%" stopColor="#3730a3" />
              <stop offset="100%" stopColor="#7c3aed" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#dh-sky)" />
          <rect y="118" width="320" height="62" fill="#090a12" />
          <line x1="0" y1="118" x2="320" y2="118" stroke="#a78bfa" strokeWidth="1" opacity="0.45" />
          <circle cx="160" cy="118" r="24" fill="#c4b5fd" opacity="0.22" />
        </svg>
      );

    case 'violet-mist':
    default:
      return (
        <svg viewBox="0 0 320 180" className={`w-full h-full object-cover ${className}`} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="vm-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#141122" />
              <stop offset="100%" stopColor="#2e1b4b" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#vm-bg)" />
          <path d="M0 120 Q85 88 170 112 T320 98 L320 180 L0 180 Z" fill="#4c1d95" opacity="0.35" />
          <path d="M0 144 Q110 118 220 140 T320 132 L320 180 L0 180 Z" fill="#1e1b2e" opacity="0.85" />
        </svg>
      );
  }
};
