import { useReducedMotion } from 'motion/react';

const FLOATING_PARTICLES = [
  { id: 'p1', left: '12%', top: '18%', size: 6, color: 'bg-iris/25', duration: '11s', delay: '0s' },
  { id: 'p2', left: '84%', top: '16%', size: 8, color: 'bg-citrus/45', duration: '13s', delay: '1.5s' },
  { id: 'p3', left: '68%', top: '54%', size: 5, color: 'bg-iris/20', duration: '10s', delay: '0.8s' },
  { id: 'p4', left: '22%', top: '72%', size: 7, color: 'bg-coral/25', duration: '14s', delay: '2.2s' },
  { id: 'p5', left: '90%', top: '78%', size: 6, color: 'bg-iris-deep/20', duration: '12s', delay: '3s' },
  { id: 'p6', left: '46%', top: '28%', size: 4, color: 'bg-iris/25', duration: '9s', delay: '1.1s' },
];

/**
 * AmbientBackground — Lightweight Violet Clarity atmospheric canvas.
 * Pure CSS gradients + minimal inline SVG orbital geometry + 6 low-opacity dots.
 * Strictly pointer-events-none and aria-hidden so it never blocks UI or harms contrast.
 */
export default function AmbientBackground() {
  const prefersReduced = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      data-reduced-motion={prefersReduced ? 'true' : 'false'}
      className="ambient-bg pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Base soft violet & lavender radial gradients */}
      <div className="ambient-gradient-base absolute inset-0" />

      {/* Subtle aurora-like translucent lighting layer (desktop/tablet) */}
      <div className="ambient-aurora hidden sm:block absolute -inset-[12%]" />

      {/* Faint orbital curves & geometric blueprint marks */}
      <svg
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full opacity-[0.42] sm:opacity-[0.58]"
      >
        {/* Primary diagonal orbital arc */}
        <path
          d="M -120 620 C 260 410, 680 180, 1540 240"
          stroke="url(#infera-arc-a)"
          strokeWidth="1.2"
        />
        {/* Secondary delicate ellipse */}
        <ellipse
          cx="1140"
          cy="250"
          rx="360"
          ry="165"
          transform="rotate(-14 1140 250)"
          stroke="#6652D9"
          strokeOpacity="0.14"
          strokeWidth="1"
          strokeDasharray="5 8"
          className="hidden sm:block"
        />
        {/* Lower-left balancing curve */}
        <path
          d="M -80 180 C 310 520, 760 760, 1520 680"
          stroke="url(#infera-arc-b)"
          strokeWidth="1"
          className="hidden md:block"
        />
        {/* Subtle geometric reticle node */}
        <g transform="translate(1060 190)" className="hidden md:block">
          <circle cx="0" cy="0" r="14" stroke="#6652D9" strokeOpacity="0.16" strokeWidth="1" />
          <circle cx="0" cy="0" r="3" fill="#D9ED79" fillOpacity="0.7" />
        </g>
        <g transform="translate(210 560)" className="hidden lg:block">
          <rect
            x="-7"
            y="-7"
            width="14"
            height="14"
            rx="3"
            transform="rotate(45)"
            stroke="#4D3BB3"
            strokeOpacity="0.18"
            strokeWidth="1"
          />
        </g>
        <defs>
          <linearGradient id="infera-arc-a" x1="0" y1="620" x2="1440" y2="240" gradientUnits="userSpaceOnUse">
            <stop stopColor="#6652D9" stopOpacity="0" />
            <stop offset="0.35" stopColor="#6652D9" stopOpacity="0.18" />
            <stop offset="0.7" stopColor="#D9ED79" stopOpacity="0.28" />
            <stop offset="1" stopColor="#6652D9" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="infera-arc-b" x1="0" y1="180" x2="1440" y2="680" gradientUnits="userSpaceOnUse">
            <stop stopColor="#4D3BB3" stopOpacity="0" />
            <stop offset="0.45" stopColor="#4D3BB3" stopOpacity="0.12" />
            <stop offset="0.8" stopColor="#FF786B" stopOpacity="0.1" />
            <stop offset="1" stopColor="#4D3BB3" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      {/* Low-opacity floating ambient particles (desktop only, paused under reduced motion) */}
      <div className="hidden md:block">
        {FLOATING_PARTICLES.map((particle) => (
          <span
            key={particle.id}
            style={{
              left: particle.left,
              top: particle.top,
              width: `${particle.size}px`,
              height: `${particle.size}px`,
              animationDuration: particle.duration,
              animationDelay: particle.delay,
            }}
            className={`ambient-particle absolute rounded-full ${particle.color}`}
          />
        ))}
      </div>
    </div>
  );
}
