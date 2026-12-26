import { ClubId, KitColors } from '../game/types';
import { CLUBS_BY_ID, resolveKitForSide } from '../game/teams';

interface JerseySwatchProps {
  kit: KitColors;
  size?: number;
  number?: number;
  title?: string;
}

export function JerseySwatch({ kit, size = 44, number, title }: JerseySwatchProps) {
  const clipId = `jersey-${kit.pattern}-${kit.primary.replace('#', '')}-${kit.secondary.replace('#', '')}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-label={title ?? kit.label}
      className="shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M22 10 L42 10 L56 18 L51 31 L44 27 L44 55 L20 55 L20 27 L13 31 L8 18 Z" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="64" height="64" fill={kit.primary} />

        {kit.pattern === 'stripes' && (
          <>
            <rect x="19" y="8" width="6" height="50" fill={kit.secondary} />
            <rect x="29" y="8" width="6" height="50" fill={kit.secondary} />
            <rect x="39" y="8" width="6" height="50" fill={kit.secondary} />
            <rect x="8" y="10" width="8" height="24" fill={kit.secondary} />
            <rect x="48" y="10" width="8" height="24" fill={kit.secondary} />
          </>
        )}

        {kit.pattern === 'half-and-half' && (
          <rect x="32" y="8" width="32" height="52" fill={kit.secondary} />
        )}

        {kit.pattern === 'sash' && (
          <polygon points="10,56 22,56 54,10 42,10" fill={kit.secondary} />
        )}

        {kit.pattern === 'split-shoulders' && (
          <>
            <rect x="6" y="8" width="26" height="16" fill={kit.secondary} />
            <rect x="32" y="8" width="26" height="16" fill={kit.trim} />
          </>
        )}

        {kit.pattern === 'solid-trim' && (
          <>
            <path d="M12 16 L22 10" stroke={kit.secondary} strokeWidth="4" />
            <path d="M52 16 L42 10" stroke={kit.secondary} strokeWidth="4" />
            <path d="M10 21 L20 15" stroke={kit.trim} strokeWidth="2" />
            <path d="M54 21 L44 15" stroke={kit.trim} strokeWidth="2" />
            <rect x="20" y="51" width="24" height="4" fill={kit.secondary} />
          </>
        )}

        {/* subtle shading */}
        <rect x="0" y="0" width="64" height="64" fill="rgba(0,0,0,0.08)" opacity="0.2" />
      </g>

      {/* Collar & outline */}
      <path
        d="M25 10 Q32 18 39 10"
        stroke={kit.collar}
        strokeWidth="2.8"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M22 10 L42 10 L56 18 L51 31 L44 27 L44 55 L20 55 L20 27 L13 31 L8 18 Z"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {number !== undefined && (
        <text
          x="32"
          y="39"
          textAnchor="middle"
          fontFamily="Barlow Condensed, sans-serif"
          fontWeight="800"
          fontSize="17"
          fill={kit.numberColor}
          stroke={kit.numberStroke}
          strokeWidth="2.4"
          paintOrder="stroke"
        >
          {number}
        </text>
      )}
    </svg>
  );
}

interface ClubCrestProps {
  clubId: ClubId;
  useAwayKit?: boolean;
  size?: number;
}

export function ClubCrest({ clubId, useAwayKit = false, size = 26 }: ClubCrestProps) {
  const club = CLUBS_BY_ID[clubId];
  const kit = resolveKitForSide(clubId, useAwayKit, false);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 40"
      fill="none"
      aria-label={club.name}
      className="shrink-0"
    >
      <defs>
        <clipPath id={`crest-${clubId}-${useAwayKit ? 'a' : 'h'}`}>
          <path d="M18 3 L32 8 V20 C32 28.5 25.5 34.5 18 37 C10.5 34.5 4 28.5 4 20 V8 L18 3 Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#crest-${clubId}-${useAwayKit ? 'a' : 'h'})`}>
        <rect x="0" y="0" width="36" height="40" fill={kit.primary} />
        {kit.pattern === 'stripes' && (
          <>
            <rect x="8" y="0" width="5" height="40" fill={kit.secondary} />
            <rect x="18" y="0" width="5" height="40" fill={kit.secondary} />
            <rect x="28" y="0" width="5" height="40" fill={kit.secondary} />
          </>
        )}
        {kit.pattern === 'half-and-half' && (
          <rect x="18" y="0" width="18" height="40" fill={kit.secondary} />
        )}
        {kit.pattern === 'sash' && (
          <polygon points="0,36 10,36 36,4 26,4" fill={kit.secondary} />
        )}
        {kit.pattern === 'split-shoulders' && (
          <>
            <rect x="0" y="0" width="18" height="14" fill={kit.secondary} />
            <rect x="18" y="0" width="18" height="14" fill={kit.trim} />
          </>
        )}
        {kit.pattern === 'solid-trim' && (
          <path d="M4 13 H32" stroke={kit.secondary} strokeWidth="4" />
        )}
      </g>
      <path
        d="M18 3 L32 8 V20 C32 28.5 25.5 34.5 18 37 C10.5 34.5 4 28.5 4 20 V8 L18 3 Z"
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="1.8"
      />
    </svg>
  );
}
