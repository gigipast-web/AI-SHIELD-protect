interface BrandLogoProps {
  size?: number;
  variant?: 'default' | 'light' | 'mono-dark' | 'mono-light';
  className?: string;
}

export function BrandLogo({ size = 28, variant = 'default', className = '' }: BrandLogoProps) {
  const leftFill =
    variant === 'light'
      ? '#F1F5F9'
      : variant === 'mono-light'
        ? '#FFFFFF'
        : variant === 'mono-dark'
          ? '#0F172A'
          : 'currentColor';

  const rightFill =
    variant === 'mono-light'
      ? '#E2E8F0'
      : variant === 'mono-dark'
        ? '#1E293B'
        : '#2563EB';

  const rightInnerShadow =
    variant === 'mono-light'
      ? '#CBD5E1'
      : variant === 'mono-dark'
        ? '#0F172A'
        : '#1D4ED8';

  const leftInnerShadow =
    variant === 'light'
      ? '#CBD5E1'
      : variant === 'mono-light'
        ? '#E2E8F0'
        : variant === 'mono-dark'
          ? '#334155'
          : '#020617';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Left shield half */}
      <path
        d="M30.4 7L11 13.4V28.6C11 42.1 19 52.8 30.4 57.5V48.8C23.5 44.8 18.9 37.3 18.9 28.6V19.1L30.4 15.3V7Z"
        fill={leftFill}
      />
      <path d="M11 19.8L18.9 19.1V23.4L11 21.8V19.8Z" fill={leftInnerShadow} opacity="0.35" />

      {/* Right shield half */}
      <path
        d="M33.6 7L53 13.4V28.6C53 42.1 45 52.8 33.6 57.5V48.8C40.5 44.8 45.1 37.3 45.1 28.6V19.1L33.6 15.3V7Z"
        fill={rightFill}
      />
      <path d="M53 19.8L45.1 19.1V23.4L53 21.8V19.8Z" fill={rightInnerShadow} opacity="0.45" />

      {/* Central protective chevron */}
      <path d="M30.8 25.5L20.5 31.3L22.9 38.4L30.8 34V25.5Z" fill={leftFill} />
      <path d="M33.2 25.5L43.5 31.3L41.1 38.4L33.2 34V25.5Z" fill={rightFill} />
    </svg>
  );
}

export function getLogoSvgMarkup(variant: 'default' | 'light' | 'horizontal-light' | 'horizontal-dark'): string {
  if (variant === 'horizontal-light' || variant === 'horizontal-dark') {
    const isDark = variant === 'horizontal-dark';
    const bg = isDark ? '#0B101B' : '#FFFFFF';
    const left = isDark ? '#F1F5F9' : '#0F172A';
    const text = isDark ? '#F8FAFC' : '#0F172A';
    return `<svg width="320" height="80" viewBox="0 0 320 80" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="320" height="80" rx="12" fill="${bg}"/>
  <g transform="translate(20, 8)">
    <path d="M30.4 7L11 13.4V28.6C11 42.1 19 52.8 30.4 57.5V48.8C23.5 44.8 18.9 37.3 18.9 28.6V19.1L30.4 15.3V7Z" fill="${left}"/>
    <path d="M33.6 7L53 13.4V28.6C53 42.1 45 52.8 33.6 57.5V48.8C40.5 44.8 45.1 37.3 45.1 28.6V19.1L33.6 15.3V7Z" fill="#2563EB"/>
    <path d="M30.8 25.5L20.5 31.3L22.9 38.4L30.8 34V25.5Z" fill="${left}"/>
    <path d="M33.2 25.5L43.5 31.3L41.1 38.4L33.2 34V25.5Z" fill="#2563EB"/>
  </g>
  <text x="96" y="49" font-family="Outfit, Arial, sans-serif" font-size="30" font-weight="700" letter-spacing="-0.5" fill="${text}">AI SHIELD</text>
</svg>`;
  }

  const left = variant === 'light' ? '#F1F5F9' : '#0F172A';
  return `<svg width="256" height="256" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M30.4 7L11 13.4V28.6C11 42.1 19 52.8 30.4 57.5V48.8C23.5 44.8 18.9 37.3 18.9 28.6V19.1L30.4 15.3V7Z" fill="${left}"/>
  <path d="M33.6 7L53 13.4V28.6C53 42.1 45 52.8 33.6 57.5V48.8C40.5 44.8 45.1 37.3 45.1 28.6V19.1L33.6 15.3V7Z" fill="#2563EB"/>
  <path d="M30.8 25.5L20.5 31.3L22.9 38.4L30.8 34V25.5Z" fill="${left}"/>
  <path d="M33.2 25.5L43.5 31.3L41.1 38.4L33.2 34V25.5Z" fill="#2563EB"/>
</svg>`;
}
