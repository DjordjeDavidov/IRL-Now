import { redirect } from "next/navigation";
import { chooseOnboardingAction, saveOnboardingAction } from "@/actions/onboarding";
import { authMetadata } from "@/components/auth/auth-shell";
import { IntentChoice, OnboardingStep } from "@/components/onboarding/onboarding-form";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { businessSteps, personalSteps } from "@/lib/onboarding";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { hasOnboardingStorage, readOnboarding } from "@/server/onboarding";
import { hasBusinessTables } from "@/server/sprint-five";
import { hasNowMode, interestCatalog } from "@/server/now-interests";

export const metadata = authMetadata("Get started");

const personalDescriptions = [
  "We use your date of birth to check eligibility. It won’t appear on your profile.",
  "Add a name and username so people can recognize you.",
  "Choose a few interests to get more relevant people, plans and community suggestions. Specific interests make it easier to find people up for the same thing.",
  "Add your city for nearby suggestions.",
  "Choose who can see your personal profile.",
];

const businessDescriptions = [
  "Introduce your business to people on IRL Now.",
  "Choose where people can find your venue and its events.",
  "Choose how people can contact the business and set your update preference.",
];

const popularInterests = ["live-music", "hiking", "coffee", "photography", "basketball", "league-of-legends", "board-games", "horror-movies", "tennis", "sushi"];

export default async function OnboardingPage({ searchParams }: {
  searchParams: Promise<{ step?: string; choose?: string; personal?: string }>;
}) {
  const [user, params, available] = await Promise.all([getCurrentUserOrRedirect(), searchParams, hasOnboardingStorage()]);
  if (user.profile?.full_name) redirect("/home");
  if (!available) return <OnboardingShell title="Onboarding is temporarily unavailable" subtitle="Try again when the database update is ready." />;
  const state = await readOnboarding(user.id);
  if (state?.business_completed_at && state.intent === "BUSINESS" && params.personal !== "1") redirect("/business/manage");
  if (!state || params.choose === "1" || params.personal === "1") {
    const personalOnly = Boolean(state?.business_completed_at) && params.personal === "1";
    return <OnboardingShell title={personalOnly ? "Create a personal profile" : "How do you want to use IRL Now?"}
      back={personalOnly ? "/business/manage" : state ? "/onboarding" : undefined}>
      <IntentChoice action={chooseOnboardingAction} businessReady={await hasBusinessTables()} personalOnly={personalOnly}
        switching={Boolean(state) && !personalOnly} />
    </OnboardingShell>;
  }

  const personal = state.intent === "PERSONAL";
  const titles = personal ? personalSteps : businessSteps;
  const requested = Number(params.step);
  const step = Number.isInteger(requested) && requested > 0 && requested <= state.step ? requested : state.step;
  if (step > titles.length) redirect("/onboarding?choose=1");
  const [choices, canFavorite] = personal && step === 3 ? await Promise.all([interestCatalog(), hasNowMode()]) : [[], false];
  const popular = new Set(popularInterests);
  const orderedChoices = [...choices].sort((a, b) => Number(popular.has(b.key)) - Number(popular.has(a.key)));
  const draft = state.draft;
  const name = personal ? draft.identity?.name : draft.business?.name;
  return <OnboardingShell title={titles[step - 1]} subtitle={(personal ? personalDescriptions : businessDescriptions)[step - 1]}
    progress={{ step, total: titles.length }} back={step === 1 ? "/onboarding?choose=1" : `/onboarding?step=${step - 1}`}>
    <OnboardingStep key={`${state.intent}:${step}:${state.version}`} intent={state.intent} step={step}
      action={saveOnboardingAction.bind(null, state.intent, step, state.version)} choices={orderedChoices} savedAge={Boolean(state.age_confirmed_at)}
      initial={{
        name, username: draft.identity?.username ?? (user.username.startsWith("member_") ? "" : user.username),
        avatar: draft.avatar?.url, interests: draft.interests, favorites: canFavorite ? draft.favorites ?? [] : undefined,
        city: draft.city?.city, country: draft.city?.country,
        category: draft.business?.category, description: draft.business?.description,
        address: draft.venue?.address, logo: draft.logo?.url, cover: draft.cover?.url,
      }} />
  </OnboardingShell>;
}
