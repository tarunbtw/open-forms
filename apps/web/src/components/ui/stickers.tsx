import { cn } from "../../lib/config";

export function FormsyMascot({
  className,
  peeking = false,
}: {
  className?: string;
  peeking?: boolean;
}) {
  if (peeking) {
    return (
      <svg viewBox="0 0 120 72" fill="none" className={cn("h-14 w-auto", className)}>
        <path
          d="M10 72c-3-16-2-42 6-57 6-11 16-12 24-4 7 7 11 19 16 24h8c5-5 9-17 16-24 8-8 18-7 24 4 8 15 9 41 6 57H10Z"
          fill="#e84c25"
        />
        <ellipse cx="48" cy="48" rx="10" ry="12" fill="#fff9ef" />
        <ellipse cx="72" cy="48" rx="10" ry="12" fill="#fff9ef" />
        <circle cx="50" cy="49" r="5.5" fill="#242320" />
        <circle cx="70" cy="49" r="5.5" fill="#242320" />
        <circle cx="51.8" cy="46.8" r="1.8" fill="#ffffff" />
        <circle cx="71.8" cy="46.8" r="1.8" fill="#ffffff" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" fill="none" className={cn("h-6 w-6", className)}>
      <path
        d="M5.5 23.5c-2.2-1.8-2.9-5.8-1.9-10.7C4.4 8.7 6.7 6.2 9.1 6.7c2.1.4 3.5 3.4 4.6 5.8h4.6c1.1-2.4 2.5-5.4 4.6-5.8 2.4-.5 4.7 2 5.5 6.1 1 4.9.3 8.9-1.9 10.7-2.4 2-6.6 2.5-10.5 2.5s-8.1-.5-10.5-2.5Z"
        fill="#e84c25"
      />
      <ellipse cx="12.5" cy="18.2" rx="2.7" ry="3.2" fill="#fff9ef" />
      <ellipse cx="19.5" cy="18.2" rx="2.7" ry="3.2" fill="#fff9ef" />
      <circle cx="13" cy="18.6" r="1.45" fill="#242320" />
      <circle cx="19" cy="18.6" r="1.45" fill="#242320" />
    </svg>
  );
}

export function GlobeEyeSticker({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 56" fill="none" className={cn("inline-block h-10 w-10", className)}>
      <circle cx="28" cy="28" r="22" fill="#ffffff" stroke="#0074c9" strokeWidth="3.5" />
      <ellipse cx="28" cy="28" rx="11" ry="22" stroke="#0074c9" strokeWidth="3" />
      <path d="M7 22h42M8 35h40" stroke="#0074c9" strokeWidth="3" />
      <ellipse cx="22.5" cy="28" rx="6.2" ry="7.4" fill="#fff9ef" stroke="#242320" strokeWidth="2.6" />
      <ellipse cx="33.5" cy="28" rx="6.2" ry="7.4" fill="#fff9ef" stroke="#242320" strokeWidth="2.6" />
      <circle cx="24" cy="28.5" r="2.8" fill="#242320" />
      <circle cx="32" cy="28.5" r="2.8" fill="#242320" />
    </svg>
  );
}

export function CursorSticker({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={cn("inline-block h-9 w-9", className)}>
      <path
        d="M11 7l28 19-12 2.5 5 11.5-5.5 2.5-5-11.5L13 40V7Z"
        fill="#a7d79b"
        stroke="#242320"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShieldHeartSticker({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 56" fill="none" className={cn("inline-block h-10 w-10", className)}>
      <path
        d="M28 49C13 38 7 30 7 20.5 7 13.5 12.2 8 19 8c3.9 0 7.1 2 9 5 1.9-3 5.1-5 9-5 6.8 0 12 5.5 12 12.5C49 30 43 38 28 49Z"
        fill="#d946a8"
        stroke="#ffffff"
        strokeWidth="2"
      />
      <path d="M28 20v12M22 26h12" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function EyesPillSticker({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 40" fill="none" className={cn("inline-block h-8 w-auto", className)}>
      <rect x="4" y="4" width="56" height="32" rx="16" fill="#fff9ef" stroke="#242320" strokeWidth="3.2" />
      <ellipse cx="22" cy="20" rx="6" ry="7.5" fill="#ffffff" stroke="#242320" strokeWidth="2.6" />
      <ellipse cx="42" cy="20" rx="6" ry="7.5" fill="#ffffff" stroke="#242320" strokeWidth="2.6" />
      <circle cx="24" cy="20.5" r="2.8" fill="#242320" />
      <circle cx="40" cy="20.5" r="2.8" fill="#242320" />
    </svg>
  );
}

export function BubbleSmileSticker({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 88 76" fill="none" className={cn("h-16 w-auto", className)}>
      <path
        d="M16 14h56c7 0 12 5 12 12v24c0 7-5 12-12 12H36L20 72v-10h-4C9 62 4 57 4 50V26c0-7 5-12 12-12Z"
        fill="#d5c2f7"
        stroke="#242320"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <circle cx="34" cy="35" r="3.4" fill="#242320" />
      <circle cx="54" cy="35" r="3.4" fill="#242320" />
      <path
        d="M33 45c3.5 5 18.5 5 22 0"
        stroke="#242320"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CodeTagsSticker({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 88 64" fill="none" className={cn("h-14 w-auto text-[#242320] dark:text-[#fafafa]", className)}>
      <path
        d="M27 16L10 32l17 16M61 16l17 16-17 16"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M49 10L39 54"
        stroke="#d0268c"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BoltSticker({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 42" fill="none" className={cn("h-8 w-8", className)}>
      <path
        d="M21 3L6 24h11l-2 15 15-21H19l2-15Z"
        fill="#ff8b1a"
        stroke="#c53c00"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CheckSealSticker({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={cn("h-8 w-8", className)}>
      <path
        d="M20 3l4.2 3.2 5.3-.3 1.9 4.9 4.9 1.9-.3 5.3L39 20l-3 4.3.3 5.3-4.9 1.9-1.9 4.9-5.3-.3L20 39l-4.2-2.9-5.3.3-1.9-4.9-4.9-1.9.3-5.3L1 20l3-4.3-.3-5.3 4.9-1.9 1.9-4.9 5.3.3L20 3Z"
        fill="#8fc68a"
      />
      <path
        d="M13 20.5l4.8 4.8L27.5 15"
        stroke="#ffffff"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FlameSticker({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 40" fill="none" className={cn("h-8 w-8", className)}>
      <path
        d="M18 3c2 6 8 9 10 16 1.7 6.3-1.8 14-10 17-8.2-3-11.7-10.7-10-17 1.1-4 4-7 6-10 0 3 2 5 4 5-1-3-1-7 0-11Z"
        fill="#e84c25"
      />
      <path
        d="M18 19c1.5 2.5 4 4.5 4 8 0 2.8-1.8 5-4 6-2.2-1-4-3.2-4-6 0-3.5 2.5-5.5 4-8Z"
        fill="#ffb96d"
      />
    </svg>
  );
}

export function SearchOrbSticker({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={cn("h-7 w-7 text-[#242320] dark:text-[#fafafa]", className)}>
      <circle cx="15" cy="15" r="9" fill="#f3e8ff" stroke="currentColor" strokeWidth="2.8" />
      <path d="M22 22l9 9" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

export function EmptySocketSticker({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 72" fill="none" className={cn("h-16 w-auto", className)}>
      <rect x="20" y="14" width="56" height="44" rx="16" fill="#f4f4f5" stroke="#242320" strokeWidth="2.8" />
      <ellipse cx="38" cy="34" rx="5.5" ry="6.5" fill="#fff9ef" stroke="#242320" strokeWidth="2.2" />
      <ellipse cx="58" cy="34" rx="5.5" ry="6.5" fill="#fff9ef" stroke="#242320" strokeWidth="2.2" />
      <circle cx="38" cy="35" r="2.2" fill="#242320" />
      <circle cx="58" cy="35" r="2.2" fill="#242320" />
      <path d="M40 47h16" stroke="#242320" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M12 36h8M76 36h8" stroke="#c53c00" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
