import { notFound } from "next/navigation";
import { saveBusinessEventAction } from "@/actions/business";
import { BusinessEventForm, DeleteBusinessEvent } from "@/components/business/business-forms";
import { BusinessManagementShell } from "@/components/business/business-management-shell";
import { PlanHeading } from "@/components/plans/plan-shell";
import styles from "@/components/profile/profile-sprint.module.css";
import { businessEventLocalTime } from "@/lib/business";
import { prisma } from "@/lib/prisma";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { findManagedBusiness, findManagedBusinessEvent } from "@/server/business";
import { activityIdPattern } from "@/server/plan-queries";

export default async function ManageEventPage({ params }: { params: Promise<{ id: string; eventId: string }> }) {
  const [viewer, { id, eventId }] = await Promise.all([getCurrentUserOrRedirect(), params]);
  const editing = eventId !== "new";
  if (!activityIdPattern.test(id) || (editing && !activityIdPattern.test(eventId))) notFound();
  const [business, event, categories] = await Promise.all([
    findManagedBusiness(viewer.id, id),
    editing ? findManagedBusinessEvent(viewer.id, id, eventId) : null,
    prisma.activity_categories.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  if (!business || (editing && !event)) notFound();
  return <BusinessManagementShell viewer={viewer}><div className={styles.page}>
    <PlanHeading title={editing ? "Edit business event" : "Create business event"} back={`/business/manage/${id}`} />
    <BusinessEventForm action={saveBusinessEventAction.bind(null, id, event?.id ?? null)} categories={categories} venue={business.address} editing={editing} initial={{
      title: event?.title ?? "", categoryId: event?.category.id ?? "", description: event?.description ?? "",
      timezone: event?.timezone ?? "", price: event?.price ?? "", booking: event?.booking_url ?? "",
      ...(event && businessEventLocalTime(event.start_time, event.timezone)),
    }} />
    {event && <DeleteBusinessEvent id={event.id} businessId={id} />}
  </div></BusinessManagementShell>;
}
