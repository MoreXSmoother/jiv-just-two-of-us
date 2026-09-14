import { cn } from "@/lib/utils";

type JivLogoProps = {
  className?: string;
};

export function JivLogo({ className }: JivLogoProps) {
  return (
    <img
      src="/jiv-logo.svg"
      alt="Jiv"
      className={cn("h-20 w-auto object-contain", className)}
      draggable={false}
    />
  );
}
