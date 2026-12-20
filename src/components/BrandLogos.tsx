import React from 'react';

export type PartnerLogoKind = 'flight' | 'hotel' | 'restaurant' | 'sight' | 'gift' | 'outfit';

interface UrbanCompanionLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Refined bespoke monogram crest for City Life (同城生活).
 * Architectural obsidian square with hairline champagne-gold border and interlocking CL crest.
 */
export function UrbanCompanionLogo({ size = 'md', className = '' }: UrbanCompanionLogoProps) {
  const dim =
    size === 'sm' ? 'w-6 h-6' : size === 'lg' ? 'w-9 h-9' : 'w-7 h-7 sm:w-8 sm:h-8';

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${dim} shrink-0 ${className}`}
    >
      <rect x="1" y="1" width="34" height="34" rx="9" fill="#171614" />
      <rect
        x="3.25"
        y="3.25"
        width="29.5"
        height="29.5"
        rx="6.75"
        stroke="#C5AE87"
        strokeOpacity="0.45"
        strokeWidth="0.9"
      />
      {/* Stylized Ivory C */}
      <path
        d="M18.6 13.7C17.6 12 15.8 11 13.8 11C10.5 11 8.1 13.8 8.1 18C8.1 22.2 10.5 25 13.8 25C15.8 25 17.6 24 18.6 22.3"
        stroke="#F8F7F4"
        strokeWidth="2.15"
        strokeLinecap="round"
      />
      {/* Interlocking Champagne Gold L */}
      <path
        d="M20.3 11.4V24.6H27.4"
        stroke="#C5AE87"
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Subtle diamond accent dot */}
      <circle cx="26.8" cy="12.3" r="1.25" fill="#C5AE87" />
    </svg>
  );
}

interface YouTubeLogoProps {
  showWordmark?: boolean;
  darkText?: boolean;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

/**
 * Clean vector YouTube official icon + optional wordmark.
 */
export function YouTubeLogo({
  showWordmark = false,
  darkText = true,
  size = 'sm',
  className = '',
}: YouTubeLogoProps) {
  const iconClass =
    size === 'xs'
      ? 'w-4 h-3'
      : size === 'md'
        ? 'w-7 h-5'
        : 'w-5 h-3.5';

  const textClass =
    size === 'xs'
      ? 'text-[12px]'
      : size === 'md'
        ? 'text-[16px]'
        : 'text-[13.5px]';

  return (
    <span className={`inline-flex items-center gap-1.5 shrink-0 ${className}`}>
      <svg
        viewBox="0 0 28 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`${iconClass} shrink-0`}
      >
        <path
          d="M27.42 3.12A3.51 3.51 0 0 0 24.95.63C22.77 0 14 0 14 0S5.23 0 3.05.63A3.51 3.51 0 0 0 .58 3.12C0 5.32 0 10 0 10s0 4.68.58 6.88a3.51 3.51 0 0 0 2.47 2.49C5.23 20 14 20 14 20s8.77 0 10.95-.63a3.51 3.51 0 0 0 2.47-2.49C28 14.68 28 10 28 10s0-4.68-.58-6.88Z"
          fill="#FF0000"
        />
        <path d="M11.2 14.28 18.48 10 11.2 5.72v8.56Z" fill="#FFFFFF" />
      </svg>
      {showWordmark && (
        <span
          className={`font-sans font-bold tracking-[-0.03em] leading-none ${textClass} ${
            darkText ? 'text-[#171614]' : 'text-white'
          }`}
        >
          YouTube
        </span>
      )}
    </span>
  );
}

interface TravelPartnerLogoProps {
  kind: PartnerLogoKind;
  showLabel?: boolean;
  darkText?: boolean;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

import type { Lang } from '../catalog/i18n';

export const PARTNER_BRAND_NAMES: Record<PartnerLogoKind, Record<Lang, string>> = {
  flight: {
    en: 'Google Flights',
    zh: 'Google Flights 官方',
    ko: 'Google Flights 공식',
    ja: 'Google Flights 公式',
    fr: 'Google Flights Officiel',
  },
  hotel: {
    en: 'Booking.com',
    zh: 'Booking.com 官方',
    ko: 'Booking.com 공식',
    ja: 'Booking.com 公式',
    fr: 'Booking.com Officiel',
  },
  restaurant: {
    en: 'Yelp',
    zh: 'Yelp 官方',
    ko: 'Yelp 공식',
    ja: 'Yelp 公式',
    fr: 'Yelp Officiel',
  },
  sight: {
    en: 'Google Maps',
    zh: 'Google Maps 官方',
    ko: 'Google Maps 공식',
    ja: 'Google Maps 公式',
    fr: 'Google Maps Officiel',
  },
  gift: {
    en: 'Official Boutique',
    zh: '官方礼赠精品店',
    ko: '공식 기프트 부티크',
    ja: '公式ギフトブティック',
    fr: 'Boutique Officielle',
  },
  outfit: {
    en: 'Official Atelier',
    zh: '官方高定穿搭馆',
    ko: '공식 아틀리에',
    ja: '公式アトリエ',
    fr: 'Atelier Officiel',
  },
};

/**
 * Crisp official partner brand emblem SVGs for Travel Studio tabs, buttons, and storefront header.
 */
export function TravelPartnerLogo({
  kind,
  showLabel = false,
  darkText = true,
  size = 'sm',
  className = '',
}: TravelPartnerLogoProps) {
  const iconDim =
    size === 'xs'
      ? 'w-4 h-4'
      : size === 'md'
        ? 'w-6 h-6'
        : 'w-4.5 h-4.5';

  const labelSize =
    size === 'xs'
      ? 'text-[11.5px]'
      : size === 'md'
        ? 'text-[13.5px]'
        : 'text-[12.5px]';

  return (
    <span className={`inline-flex items-center gap-1.5 shrink-0 ${className}`}>
      {kind === 'flight' && (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className={`${iconDim} shrink-0`}
        >
          <rect width="24" height="24" rx="6" fill="#E8F0FE" />
          <path
            d="M19.2 6.8c.55.55.46 1.54-.21 2.21l-3.05 3.05 1.44 5.95-1.36 1.36-2.83-4.65-2.69 2.69.36 2.13-1.08 1.08-1.41-2.55-2.55-1.41 1.08-1.08 2.13.36 2.69-2.69-4.65-2.83 1.36-1.36 5.95 1.44 3.05-3.05c.67-.67 1.66-.76 2.21-.21Z"
            fill="#1A73E8"
          />
          <circle cx="18.2" cy="6.2" r="1.4" fill="#FBBC04" />
        </svg>
      )}

      {kind === 'hotel' && (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className={`${iconDim} shrink-0`}
        >
          <rect width="24" height="24" rx="6" fill="#003580" />
          <path
            d="M7.2 6.5h4.55c2.25 0 3.65 1.05 3.65 2.75 0 1.15-.65 2.02-1.7 2.38 1.35.33 2.15 1.32 2.15 2.67 0 1.92-1.52 3.2-4.05 3.2H7.2v-11Zm2.4 4.35h1.85c.95 0 1.5-.48 1.5-1.22 0-.75-.55-1.2-1.5-1.2H9.6v2.42Zm0 4.72h2.1c1.1 0 1.72-.52 1.72-1.38 0-.86-.62-1.38-1.72-1.38H9.6v2.76Z"
            fill="#FFFFFF"
          />
          <circle cx="18.2" cy="16.2" r="1.65" fill="#009FE3" />
        </svg>
      )}

      {kind === 'restaurant' && (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className={`${iconDim} shrink-0`}
        >
          <rect width="24" height="24" rx="6" fill="#D32323" />
          {/* Yelp-inspired starburst */}
          <path
            d="M11.6 4.5c.6-.2 1.2.2 1.2.8v5.1c0 .5-.5.9-1 .7l-3.1-1.2c-.6-.2-.7-1-.2-1.4l3.1-4Z"
            fill="#FFFFFF"
          />
          <path
            d="M14.1 12.1c-.4-.3-.3-1 .2-1.2l4.4-1.7c.6-.2 1.2.3 1 1l-1.1 3.1c-.2.5-.8.7-1.3.4l-3.2-1.6Z"
            fill="#FFFFFF"
          />
          <path
            d="M13.5 14.3c.3-.4 1-.4 1.3.1l2.4 4c.3.6-.1 1.3-.8 1.2l-3.2-.5c-.5-.1-.9-.7-.7-1.2l1-3.6Z"
            fill="#FFFFFF"
          />
          <path
            d="M10.4 14.1c.5.1.8.7.5 1.2l-2.3 4c-.3.6-1.2.5-1.4-.1l-.9-3.2c-.1-.5.2-1.1.8-1.2l3.3-.7Z"
            fill="#FFFFFF"
          />
          <path
            d="M9.8 11.4c.4.4.2 1.1-.4 1.2l-4.5.7c-.6.1-1.1-.6-.8-1.2l1.6-2.9c.3-.5.9-.6 1.4-.2l2.7 2.4Z"
            fill="#FFFFFF"
          />
        </svg>
      )}

      {kind === 'sight' && (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className={`${iconDim} shrink-0`}
        >
          <rect width="24" height="24" rx="6" fill="#F1F3F4" />
          <path
            d="M12 4.2c-3.3 0-6 2.65-6 5.95 0 4.25 4.85 8.9 5.65 9.65a.52.52 0 0 0 .7 0c.8-.75 5.65-5.4 5.65-9.65 0-3.3-2.7-5.95-6-5.95Z"
            fill="#EA4335"
          />
          <path
            d="M12 4.2c3.3 0 6 2.65 6 5.95 0 1.4-.5 2.85-1.35 4.25L12 10.15V4.2Z"
            fill="#4285F4"
          />
          <path
            d="M7.35 14.4c1.3 2.15 3.45 4.35 4.3 5.15.2.2.5.2.7 0 .85-.8 3-3 4.3-5.15L12 10.15 7.35 14.4Z"
            fill="#34A853"
          />
          <path d="M6 10.15c0 1.4.5 2.85 1.35 4.25L12 10.15H6Z" fill="#FBBC04" />
          <circle cx="12" cy="10.1" r="2.55" fill="#FFFFFF" />
        </svg>
      )}

      {kind === 'gift' && (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className={`${iconDim} shrink-0`}
        >
          <rect width="24" height="24" rx="6" fill="#171614" />
          <rect x="6" y="10.2" width="12" height="8.3" rx="1.4" stroke="#C5AE87" strokeWidth="1.5" />
          <path d="M12 10.2v8.3M5.5 10.2h13" stroke="#C5AE87" strokeWidth="1.5" strokeLinecap="round" />
          <path
            d="M12 10.2c0-2.1-1.3-3.5-2.8-3.5-1.1 0-1.9.7-1.9 1.6 0 1.2 1.4 1.9 4.7 1.9Zm0 0c0-2.1 1.3-3.5 2.8-3.5 1.1 0 1.9.7 1.9 1.6 0 1.2-1.4 1.9-4.7 1.9Z"
            stroke="#F8F7F4"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {kind === 'outfit' && (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className={`${iconDim} shrink-0`}
        >
          <rect width="24" height="24" rx="6" fill="#8A7452" />
          <path
            d="M12 6.2a1.7 1.7 0 0 1 1.7 1.7c0 .8-.5 1.3-1.2 1.6l-.5.25v1.05l5.9 3.6c.75.45.43 1.6-.45 1.6H6.55c-.88 0-1.2-1.15-.45-1.6l5.9-3.6"
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {showLabel && (
        <span
          className={`font-semibold tracking-tight leading-none whitespace-nowrap ${labelSize} ${
            darkText ? 'text-[#171614]' : 'text-white'
          }`}
        >
          {PARTNER_BRAND_NAMES[kind].en}
        </span>
      )}
    </span>
  );
}

interface TelegramLogoProps {
  size?: 'xs' | 'sm' | 'md';
  showWordmark?: boolean;
  darkText?: boolean;
  className?: string;
}

/**
 * Crisp Telegram official paper-plane vector logo.
 */
export function TelegramLogo({
  size = 'sm',
  showWordmark = false,
  darkText = true,
  className = '',
}: TelegramLogoProps) {
  const iconDim =
    size === 'xs' ? 'w-4 h-4' : size === 'md' ? 'w-6 h-6' : 'w-5 h-5';
  const textSize =
    size === 'xs' ? 'text-[12px]' : size === 'md' ? 'text-[15px]' : 'text-[13.5px]';

  return (
    <span className={`inline-flex items-center gap-1.5 shrink-0 ${className}`}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`${iconDim} shrink-0`}
      >
        <circle cx="12" cy="12" r="12" fill="#26A5E4" />
        <path
          d="M17.65 7.42c.2-.84-.28-1.17-.92-.93L5.64 10.76c-.76.3-.75.73-.14.92l2.84.89 6.6-4.16c.31-.2.6-.09.36.12l-5.35 4.83-.2 3.01c.29 0 .42-.13.59-.29l1.42-1.38 2.95 2.18c.54.3.93.15 1.07-.5l1.87-8.96Z"
          fill="#FFFFFF"
        />
      </svg>
      {showWordmark && (
        <span
          className={`font-semibold tracking-tight leading-none whitespace-nowrap ${textSize} ${
            darkText ? 'text-[#171614]' : 'text-white'
          }`}
        >
          Telegram
        </span>
      )}
    </span>
  );
}

