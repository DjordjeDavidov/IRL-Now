import { redirect } from "next/navigation";

export default async function CreatePlanRedirect({ searchParams }: {
  searchParams: Promise<{ community?: string }>;
}) {
  const { community } = await searchParams;
  const query = new URLSearchParams({ type: "plan", from: "my-plans" });
  if (typeof community === "string" && community) query.set("community", community);
  redirect(`/create?${query}`);
}
