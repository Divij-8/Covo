import { cn } from "@/lib/utils";
export function Logo({
  tone = "dark",
  className,
}: {
  tone?: "dark" | "light";
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg aria-hidden viewBox="0 0 48 48" className="size-9 shrink-0">
        <rect width="48" height="48" fill="#dcfa48" rx="15" />
        <path
          d="M35 14a15 15 0 1 0 0 20"
          fill="none"
          stroke="#151712"
          strokeLinecap="round"
          strokeWidth="6"
        />
        <circle cx="32" cy="24" r="4" fill="#151712" />
      </svg>
      <span
        className={cn(
          "font-sans text-3xl leading-none tracking-[-.075em] font-extrabold",
          tone === "light" ? "text-white" : "text-foreground",
        )}
      >
        covo
      </span>
    </span>
  );
}
