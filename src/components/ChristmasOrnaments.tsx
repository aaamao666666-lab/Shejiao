/**
 * Bespoke luxury holiday inline SVG illustrations (Chanel / Ritz-Paris holiday aesthetic).
 */

export function LuxuryChristmasTreeSvg({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Golden star crown */}
      <path
        d="M24 2.5L25.8 7.5L31 8.4L26.8 11.4L28 16.3L24 13.5L20 16.3L21.2 11.4L17 8.4L22.2 7.5L24 2.5Z"
        fill="#F4D078"
      />
      {/* Layered evergreen boughs */}
      <path d="M24 13L13 28H35L24 13Z" fill="#14533E" />
      <path d="M24 21L10 38H38L24 21Z" fill="#0F4231" />
      <path d="M24 29L7 47H41L24 29Z" fill="#0B3225" />
      {/* Gold filigree garland arcs */}
      <path
        d="M16.5 25.5C20 27.6 28 27.6 31.5 25.5"
        stroke="#E8C67A"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.88"
      />
      <path
        d="M13 35.5C18.5 38.2 29.5 38.2 35 35.5"
        stroke="#E8C67A"
        strokeWidth="1.25"
        strokeLinecap="round"
        opacity="0.88"
      />
      <path
        d="M10.5 44.5C17.5 47.2 30.5 47.2 37.5 44.5"
        stroke="#E8C67A"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.85"
      />
      {/* Warm gold & velvet-red baubles */}
      <circle cx="21" cy="23.5" r="1.7" fill="#FDE68A" />
      <circle cx="27.5" cy="26" r="1.6" fill="#C93B3E" />
      <circle cx="18.5" cy="33.5" r="1.7" fill="#C93B3E" />
      <circle cx="25" cy="35" r="1.8" fill="#FDE68A" />
      <circle cx="31" cy="34" r="1.5" fill="#FDE68A" />
      <circle cx="15.5" cy="43" r="1.7" fill="#FDE68A" />
      <circle cx="24" cy="43.5" r="1.8" fill="#C93B3E" />
      <circle cx="32.5" cy="43" r="1.7" fill="#FDE68A" />
      {/* Trunk */}
      <rect x="21.5" y="47" width="5" height="6.5" rx="1.2" fill="#6E472B" />
    </svg>
  );
}

export function SantaClausEmblemSvg({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle golden halo disc */}
      <circle cx="32" cy="32" r="30" fill="#7F1D22" stroke="#E8C67A" strokeWidth="1.6" />
      <circle cx="32" cy="32" r="26.5" fill="url(#santaGlow)" opacity="0.22" />

      {/* Velvet Santa Hat */}
      <path
        d="M17 28C18.5 16.5 27.5 11 36.5 12.2C43 13.1 47.2 17.5 48.5 23.2L44 25.5C41.8 21.5 37.5 19.5 32 19.5C25.5 19.5 20.5 23 17 28Z"
        fill="#C62828"
      />
      {/* Fluffy White Pom-Pom */}
      <circle cx="49" cy="24" r="4.2" fill="#FFFDF8" />
      {/* White Fur Hat Trim */}
      <rect x="15.5" y="24.5" width="32" height="6.5" rx="3.25" fill="#FFFDF8" />

      {/* Warm Face */}
      <ellipse cx="31.5" cy="36" rx="12" ry="10.5" fill="#FCD9BD" />
      {/* Rosy Cheeks */}
      <circle cx="24.5" cy="37.5" r="2.6" fill="#F48B8B" opacity="0.55" />
      <circle cx="38.5" cy="37.5" r="2.6" fill="#F48B8B" opacity="0.55" />
      {/* Cheerful Twinkling Eyes */}
      <circle cx="26.8" cy="34.2" r="1.5" fill="#1F2937" />
      <circle cx="36.2" cy="34.2" r="1.5" fill="#1F2937" />
      <circle cx="27.3" cy="33.7" r="0.45" fill="#FFFFFF" />
      <circle cx="36.7" cy="33.7" r="0.45" fill="#FFFFFF" />
      {/* Cozy Nose */}
      <ellipse cx="31.5" cy="36.8" rx="2.3" ry="1.8" fill="#E97E7E" />

      {/* Sculpted Fluffy White Beard */}
      <path
        d="M18.5 37.5C18.5 47.5 24.5 54 31.5 54C38.5 54 44.5 47.5 44.5 37.5C41.5 40 37 40.5 31.5 40.5C26 40.5 21.5 40 18.5 37.5Z"
        fill="#FFFDF8"
      />
      {/* Mustache */}
      <path
        d="M31.5 39.2C28.8 38.2 25.5 39 24.2 41.2C26.5 42.2 29.5 41.8 31.5 40.4C33.5 41.8 36.5 42.2 38.8 41.2C37.5 39 34.2 38.2 31.5 39.2Z"
        fill="#F3F4F6"
      />
      {/* Gold sparkle accent */}
      <path
        d="M12 16L13 18.5L15.5 19.5L13 20.5L12 23L11 20.5L8.5 19.5L11 18.5L12 16Z"
        fill="#FDE68A"
      />
      <defs>
        <radialGradient id="santaGlow" cx="50%" cy="35%" r="60%">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#7F1D22" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}
