// 線條圖示（取代表情符號）。全部用同一種線條粗細，看起來比較一致、安靜。
// 每個圖示都是裝飾用（aria-hidden），旁邊一定有文字說明。

import type { ReactNode } from "react";
import type { ScenarioId } from "@/lib/scenarios";

function Svg({ className = "h-6 w-6", children }: { className?: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

type P = { className?: string };

export const PhoneIcon = ({ className }: P) => (
  <Svg className={className}>
    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
  </Svg>
);

export const ClipboardCheckIcon = ({ className }: P) => (
  <Svg className={className}>
    <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
    <rect x="9" y="3" width="6" height="4" rx="1.5" />
    <path d="M9 14l2 2 4-4" />
  </Svg>
);

export const BriefcaseIcon = ({ className }: P) => (
  <Svg className={className}>
    <rect x="3" y="7" width="18" height="13" rx="2" />
    <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" />
  </Svg>
);

export const ChevronRightIcon = ({ className }: P) => (
  <Svg className={className}>
    <path d="M9 6l6 6-6 6" />
  </Svg>
);

export const ChevronDownIcon = ({ className }: P) => (
  <Svg className={className}>
    <path d="M6 9l6 6 6-6" />
  </Svg>
);

export const HeadphonesIcon = ({ className }: P) => (
  <Svg className={className}>
    <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
    <rect x="4" y="14" width="4" height="6" rx="1.5" />
    <rect x="16" y="14" width="4" height="6" rx="1.5" />
  </Svg>
);

export const MicIcon = ({ className }: P) => (
  <Svg className={className}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </Svg>
);

export const ClockIcon = ({ className }: P) => (
  <Svg className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Svg>
);

export const HandStopIcon = ({ className }: P) => (
  <Svg className={className}>
    <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11.5V4a1.5 1.5 0 0 1 3 0v8M14 6.5a1.5 1.5 0 0 1 3 0V12M17 8.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.5-2.7L3.6 15.4a1.5 1.5 0 0 1 2.3-1.9L8 15.5" />
  </Svg>
);

export const CardIcon = ({ className }: P) => (
  <Svg className={className}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M7 10h10M7 14h6" />
  </Svg>
);

export const ChatIcon = ({ className }: P) => (
  <Svg className={className}>
    <path d="M5 18l-1.5 3L8 19.5A9 9 0 1 0 5 18z" />
  </Svg>
);

/** 每個情境用哪個圖示 */
export function ScenarioIcon({ id, className }: { id: ScenarioId | string | undefined; className?: string }) {
  if (id === "restaurant") return <PhoneIcon className={className} />;
  if (id === "client-call") return <ClipboardCheckIcon className={className} />;
  if (id === "interview") return <BriefcaseIcon className={className} />;
  return <ChatIcon className={className} />;
}
