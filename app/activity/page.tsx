import { submitMeetupFeedbackAction } from "@/actions/meetup-feedback";
import { ActivityFeed } from "@/components/activity/activity-feed";
import { BusinessInvitations } from "@/components/business/business-invitations";
import { NowInvitations } from "@/components/now/now-workspace";
import { PlanShell } from "@/components/plans/plan-shell";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getBusinessInvites } from "@/server/business-access";
import { pendingNowInvites } from "@/server/now-view";
import { getActivityPageData } from "@/server/queries";

export default async function ActivityPage() {
  const viewer = await getCurrentUserOrRedirect();
  const [data, businessInvitations, nowInvitations] = await Promise.all([
    getActivityPageData(viewer.id),
    viewer.profile?.full_name ? getBusinessInvites(viewer.id) : [],
    viewer.profile?.full_name ? pendingNowInvites(viewer.id) : [],
  ]);

  return <PlanShell viewer={viewer}>
    <ActivityFeed notifications={data.notifications} feedbackPrompts={data.feedbackPrompts}
      businessInvitations={<><BusinessInvitations invitations={businessInvitations} notificationCenter /><NowInvitations invitations={nowInvitations} /></>}
      submitFeedbackAction={submitMeetupFeedbackAction} />
  </PlanShell>;
}
