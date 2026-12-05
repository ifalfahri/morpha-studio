import React from 'react';

interface MorphaLogoProps {
  size?: number;
  className?: string;
}

export const MorphaLogo: React.FC<MorphaLogoProps> = ({ size = 24, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <rect width="64" height="64" rx="16" className="fill-kumo-contrast" />
    {/* Receding depth dots */}
    <circle cx="16" cy="18" r="2.2" className="fill-kumo-inverse" fillOpacity="0.28" />
    <circle cx="32" cy="16" r="2.2" className="fill-kumo-inverse" fillOpacity="0.28" />
    <circle cx="48" cy="18" r="2.2" className="fill-kumo-inverse" fillOpacity="0.28" />
    <circle cx="24" cy="46" r="2.2" className="fill-kumo-inverse" fillOpacity="0.28" />
    <circle cx="40" cy="46" r="2.2" className="fill-kumo-inverse" fillOpacity="0.28" />
    {/* Mid-depth M-column dots */}
    <circle cx="16" cy="30" r="3.4" className="fill-kumo-inverse" fillOpacity="0.68" />
    <circle cx="16" cy="44" r="3.6" className="fill-kumo-inverse" />
    <circle cx="48" cy="30" r="3.4" className="fill-kumo-inverse" fillOpacity="0.68" />
    <circle cx="48" cy="44" r="3.6" className="fill-kumo-inverse" />
    {/* Foreground morphing peaks */}
    <circle cx="22.5" cy="22" r="4.4" className="fill-kumo-inverse" />
    <circle cx="41.5" cy="22" r="4.4" className="fill-kumo-inverse" />
    {/* Central morph node */}
    <circle cx="32" cy="34" r="5.2" className="fill-kumo-brand" />
    <circle cx="32" cy="34" r="2.1" fill="#ffffff" />
    <path
      d="M16 44V29L22.5 22L32 34L41.5 22L48 29V44"
      className="stroke-kumo-inverse"
      strokeOpacity="0.22"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
