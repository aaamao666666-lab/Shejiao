import { useState } from 'react';
import type { CompanionProfile } from '../catalog/profiles';
import { useCompanionOverrides } from '../lib/companionOverrides';

interface EditorialPortraitProps {
  profile: CompanionProfile;
  srcOverride?: string;
  alt?: string;
  className?: string;
  focalClass?: string;
  compact?: boolean;
}

export function EditorialPortrait({
  profile,
  srcOverride,
  alt,
  className = 'w-full h-full',
  focalClass = 'object-[50%_22%]',
  compact = false,
}: EditorialPortraitProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const overrides = useCompanionOverrides();
  const imageSrc = srcOverride ?? overrides[profile.id]?.avatarUrl ?? profile.img;
  const showImage = Boolean(imageSrc) && failedSrc !== imageSrc;

  if (showImage && imageSrc) {
    return (
      <img
        src={imageSrc}
        alt={alt ?? profile.name}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(imageSrc)}
        className={`object-cover ${focalClass} ${className}`}
      />
    );
  }

  const initial = profile.firstName.charAt(0).toUpperCase();

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden bg-gradient-to-br ${profile.atelierTone} text-[#171614] select-none ${
        compact ? 'p-2 items-center justify-center' : 'p-6'
      } ${className}`}
      aria-label={alt ?? profile.name}
    >
      {/* Subtle architectural hairline frame */}
      {!compact && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 border border-[#171614]/10 rounded-lg"
        />
      )}

      {compact ? (
        <span className="font-display text-lg font-medium tracking-wide text-[#171614]/80">
          {initial}
        </span>
      ) : (
        <>
          <div className="relative z-10 flex items-center justify-between text-[11px] font-mono-tabular text-[#4D4943]/80">
            <span>{profile.city}</span>
            <span>{profile.state}</span>
          </div>

          <div className="relative z-10 flex flex-col items-center justify-center my-auto py-6">
            <div className="w-20 h-20 rounded-full border border-[#8A7452]/40 bg-[#FFFFFF]/50 flex items-center justify-center">
              <span className="font-display text-4xl font-normal italic text-[#171614]">
                {initial}
              </span>
            </div>
            <span className="mt-4 font-display text-xl tracking-wide text-[#171614]">
              {profile.firstName}
            </span>
          </div>

          <div className="relative z-10 text-center text-[10px] font-mono-tabular tracking-wider text-[#7C766D]">
            {profile.coordinates}
          </div>
        </>
      )}
    </div>
  );
}
