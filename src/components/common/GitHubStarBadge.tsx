import { Github, Star } from "lucide-react";
import { OFFICIAL_GITHUB_REPO_URL } from "@/data/community";
import { cn } from "@/lib/utils";

interface GitHubStarBadgeProps {
  compact?: boolean;
  className?: string;
}

export function GitHubStarBadge({
  compact = false,
  className,
}: GitHubStarBadgeProps) {
  return (
    <a
      href={OFFICIAL_GITHUB_REPO_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Star HyperLearningTech on GitHub"
      className={cn(
        "group inline-flex shrink-0 items-center rounded-full border border-white/[0.18] bg-[#16100c]/85 font-sans font-medium text-[#f5efe5] backdrop-blur-md transition-all duration-200 hover:border-[#e0b885]/60 hover:bg-[#221710] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0b885]/70",
        compact
          ? "h-7 px-2 gap-1.5 text-[10.5px]"
          : "h-8 sm:h-9 px-3 gap-2 text-xs",
        className
      )}
    >
      <span className="inline-flex items-center gap-1 leading-none">
        <Star
          size={compact ? 11 : 13}
          strokeWidth={1.9}
          className="shrink-0 text-[#ffd89b] transition-transform duration-200 group-hover:scale-105"
          aria-hidden="true"
        />
        <span
          className={cn(
            "tracking-tight text-[#f5efe5] group-hover:text-white",
            compact && "hidden min-[430px]:inline"
          )}
        >
          Star
        </span>
      </span>

      <span
        aria-hidden="true"
        className={cn(
          "w-px bg-white/20 transition-colors group-hover:bg-[#e0b885]/45",
          compact ? "hidden min-[430px]:inline-block h-3" : "h-3.5"
        )}
      />

      <Github
        size={compact ? 12 : 14}
        strokeWidth={1.9}
        className="shrink-0 text-[#f5efe5] group-hover:text-white"
        aria-hidden="true"
      />
    </a>
  );
}
