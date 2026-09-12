import { cn } from "@/lib/utils";

type JivLogoProps = {
  className?: string;
};

export function JivLogo({ className }: JivLogoProps) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-20 w-20", className)}
      aria-label="Jiv logo"
    >
      <circle cx="60" cy="60" r="56" stroke="currentColor" strokeWidth="2" opacity="0.25" />
      <path
        d="M42 38v26c0 8-4 14-12 16"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M42 38c6 0 10 4 10 10"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M62 38v28c0 6 4 10 10 10s10-4 10-10"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="82" cy="44" r="3.5" fill="currentColor" />
    </svg>
  );
}
