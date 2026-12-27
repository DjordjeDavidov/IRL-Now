import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import { PlanCover } from "@/components/plans/plan-media";
import { formatPlanDate } from "@/lib/plans";
import type { ChatPlanPreview } from "@/server/chat-queries";
import styles from "./chat.module.css";

export function ChatPlanCard({ plan, compact = false }: { plan: ChatPlanPreview; compact?: boolean }) {
  return <div className={styles.planCard} data-compact={compact}>
    {!compact && <PlanCover url={plan.image} className={styles.planImage} />}
    <div><strong>{plan.title}</strong>
      <p><CalendarDays aria-hidden />{formatPlanDate(new Date(plan.start))}</p>
      {plan.location && <p><MapPin aria-hidden />{plan.location}</p>}
    </div>
    <Link aria-label={`View plan: ${plan.title}`} href={`/activity/${plan.id}`}>View plan</Link>
  </div>;
}
