import { homeMatchTone } from "@/lib/home-feed";
import { cn } from "@/lib/utils";
import styles from "./match-badge.module.css";

export function MatchBadge({ score, compact = false, className }: { score: number; compact?: boolean; className?: string }) {
  return <span className={cn(styles.badge, compact && styles.compact, className)} data-tone={homeMatchTone(score)}>{score}% match</span>;
}
