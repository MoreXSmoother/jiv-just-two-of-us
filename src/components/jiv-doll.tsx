import { useMemo } from "react";

type DollState = "sleeping" | "online" | "typing" | "seen" | "message";

type JivDollProps = {
  id: number;
  gender: "male" | "female" | null;
  state?: DollState;
  size?: "sm" | "md" | "lg";
  className?: string;
};

const palettes = [
  ["#e9d8cc", "#7a6258", "#b9c7b0"],
  ["#dce5d4", "#4f5149", "#d0aa98"],
  ["#ead8df", "#694f56", "#b8a2bd"],
  ["#e7dfc9", "#514940", "#c3a46d"],
  ["#dce7e8", "#4c5558", "#9ab4b4"],
  ["#edd8cc", "#624e43", "#c89a8f"],
  ["#e4ddd4", "#57504a", "#aebda7"],
  ["#eadfe9", "#66536a", "#c3a5bb"],
  ["#e5e0cb", "#514d40", "#d1b27b"],
  ["#dbe5dd", "#48554b", "#a7bca9"],
] as const;

const sizeMap = { sm: "size-12", md: "size-20", lg: "size-28" } as const;

export function JivDoll({
  id,
  gender,
  state = "online",
  size = "md",
  className = "",
}: JivDollProps) {
  const safeId = Math.min(10, Math.max(1, Math.round(id || 1)));
  const female = gender === "female";
  const [skinBg, hair, outfit] = palettes[safeId - 1] ?? palettes[0];
  const style = female
    ? safeId % 3 === 0
      ? "bob"
      : safeId % 3 === 1
        ? "long"
        : "ponytail"
    : safeId % 3 === 0
      ? "curly"
      : safeId % 3 === 1
        ? "short"
        : "wave";
  const actionClass = `jiv-doll jiv-doll-${state}`;
  const hairPath = useMemo(() => {
    if (style === "long")
      return "M31 47c-2-24 11-37 29-37 20 0 31 16 28 39l-7 24c-2 7-8 12-13 14l-2-32c-4-7-12-11-21-10-7 1-11 4-14 9Z";
    if (style === "ponytail")
      return "M33 49c-1-22 11-36 27-36 17 0 28 13 27 34-7-8-14-12-26-12-11 0-20 5-28 14Zm52-20c13 4 16 13 10 23-4-6-8-9-13-10Z";
    if (style === "curly")
      return "M32 51c-2-23 10-39 28-39 19 0 31 15 28 39-8-9-17-14-28-14-11 0-20 5-28 14Zm-2-9c-4-3-4-9 1-12m57 7c5-2 7-7 4-11";
    if (style === "wave")
      return "M32 49c-2-23 12-37 28-37 18 0 29 13 28 35-5-6-10-11-17-14-10 12-22 17-39 16Z";
    return "M33 48c0-23 12-35 28-35 16 0 27 11 27 32-8-7-16-11-28-11-10 0-19 5-27 14Z";
  }, [style]);

  return (
    <div
      className={`${sizeMap[size]} relative shrink-0 ${className}`}
      aria-label={`${female ? "Girl" : "Boy"} Jiv doll ${safeId}`}
    >
      <svg viewBox="0 0 120 120" className={`${actionClass} size-full overflow-visible`} role="img">
        <defs>
          <linearGradient id={`doll-bg-${safeId}`} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor={skinBg} />
            <stop offset="1" stopColor="#f8efe6" />
          </linearGradient>
        </defs>
        <ellipse
          cx="60"
          cy="112"
          rx="30"
          ry="5"
          fill="#6e5b50"
          opacity=".12"
          className="jiv-doll-shadow"
        />
        <g className="jiv-doll-body">
          <circle cx="60" cy="60" r="54" fill={`url(#doll-bg-${safeId})`} />
          <path d="M31 108c4-23 15-33 29-33s25 10 29 33Z" fill={outfit} />
          <path d="M47 80c3 7 23 7 26 0v-9H47Z" fill="#f3c7a9" />
          <circle cx="60" cy="51" r="24" fill="#f3c7a9" />
          <path d={hairPath} fill={hair} />
          <g className="jiv-doll-face">
            <ellipse cx="51" cy="52" rx="2.2" ry="2.8" fill="#4b403b" />
            <ellipse cx="69" cy="52" rx="2.2" ry="2.8" fill="#4b403b" />
            <path
              d="M55 62c3 3 7 3 10 0"
              fill="none"
              stroke="#8d5f51"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="45" cy="60" r="4" fill="#e7a9a2" opacity=".18" />
            <circle cx="75" cy="60" r="4" fill="#e7a9a2" opacity=".18" />
          </g>
          {female && (
            <path
              d="M83 36c6 3 9 8 9 14"
              fill="none"
              stroke={hair}
              strokeWidth="3"
              strokeLinecap="round"
              opacity=".8"
            />
          )}
          <path
            d="M45 87c5 6 25 6 30 0"
            fill="none"
            stroke="#fff"
            strokeOpacity=".45"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
        {state === "typing" && (
          <g className="jiv-doll-typing" transform="translate(72 80)">
            <rect
              width="34"
              height="22"
              rx="8"
              fill="#fffaf1"
              stroke="#bda99b"
              strokeOpacity=".55"
            />
            <circle cx="10" cy="11" r="2" fill="#8f7569" />
            <circle cx="17" cy="11" r="2" fill="#8f7569" />
            <circle cx="24" cy="11" r="2" fill="#8f7569" />
          </g>
        )}
        {(state === "seen" || state === "message") && (
          <g className="jiv-doll-heart" transform="translate(82 13)">
            <path d="M10 18S0 12 0 6a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-8 12-8 12Z" fill="#b8786d" />
          </g>
        )}
        {state === "online" && (
          <circle
            cx="99"
            cy="96"
            r="7"
            fill="#b8786d"
            stroke="#fffaf1"
            strokeWidth="3"
            className="jiv-doll-online"
          />
        )}
      </svg>
    </div>
  );
}
