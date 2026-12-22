export function AppLogo({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="36" rx="9" fill="#166534" />
      <path
        d="M11 10.5H25V25.5L22.5 23.8L20 25.5L18 23.8L16 25.5L13.5 23.8L11 25.5V10.5Z"
        fill="#FFFFFF"
      />
      <rect x="14.2" y="14" width="7.6" height="2" rx="1" fill="#166534" />
      <rect x="14.2" y="18" width="5.2" height="2" rx="1" fill="#22C55E" />
    </svg>
  );
}
