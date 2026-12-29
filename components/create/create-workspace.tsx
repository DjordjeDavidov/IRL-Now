"use client";

import { ArrowLeft, BarChart3, CalendarDays, Camera, ImageIcon, Megaphone, X } from "lucide-react";
import { useState } from "react";
import { publishContentAction } from "@/actions/feed";
import { publishPlanAction } from "@/actions/plans";
import { CreatePostCard } from "@/components/create-post-card";
import { MomentForm, type MomentFormOptions, type MomentInitial } from "@/components/moments/moment-form";
import { PlanForm, type PlanFormProps } from "@/components/plans/plan-form";
import planStyles from "@/components/plans/plans.module.css";
import { createTypes, type CreateCommunity, type CreateType, type LinkablePlan } from "@/lib/create-content";
import { cleanDraft, useDraftGuard } from "./draft-guard";
import styles from "./create.module.css";

const choices = {
  plan: { label: "Plan", icon: CalendarDays },
  post: { label: "Post", icon: ImageIcon },
  moment: { label: "Moment", icon: Camera },
  alert: { label: "Alert", icon: Megaphone },
  poll: { label: "Poll", icon: BarChart3 },
};

function Header({ title, back, close }: { title: string; back: () => void; close: () => void }) {
  return <header className={`${planStyles.heading} ${styles.header}`}>
    <button className={planStyles.iconButton} type="button" aria-label="Back" onClick={back}><ArrowLeft aria-hidden="true" /></button>
    <h1>{title}</h1>
    <button className={planStyles.iconButton} type="button" aria-label="Close" onClick={close}><X aria-hidden="true" /></button>
  </header>;
}

export function CreateWorkspace({ initialType, back, author, community, plans, privatePhotos, planProps, moment }: {
  initialType: CreateType;
  back: string;
  author: { name: string; avatarUrl: string | null; profilePrivate: boolean };
  community: CreateCommunity | null;
  plans: LinkablePlan[];
  privatePhotos: boolean;
  moment?: MomentFormOptions;
  planProps: Pick<PlanFormProps, "initial" | "categories" | "communities" | "pinAvailable" | "linkedBusiness" | "interestOptions">;
}) {
  const [type, setType] = useState(initialType);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(cleanDraft);
  const guard = useDraftGuard(draft, back);
  const exit = () => guard.leave(back);
  function goBack() {
    if (draft.pending) return;
    if (type === "plan" && step > 0) setStep(step - 1);
    else exit();
  }

  return (
    <div className={styles.workspace}>
      <Header title={type === "moment" ? "Create Moment" : "Create"} back={goBack} close={exit} />
      <div className={styles.selector} role="group" aria-label="Content type">
        {createTypes.filter((choice) => choice !== "moment" || moment || initialType === "moment").map((choice) => {
          const { label, icon: Icon } = choices[choice];
          return <button key={choice} type="button" aria-pressed={type === choice} disabled={draft.pending} onClick={() => {
            if (choice === type) return;
            guard.request(() => {
              setDraft(cleanDraft);
              setStep(0);
              setType(choice);
            });
          }}><Icon aria-hidden="true" />{label}</button>;
        })}
      </div>
      {type === "plan"
        ? <>
            {community && <p className={styles.context}>Creating a plan in <strong>{community.name}</strong></p>}
            <PlanForm {...planProps} action={publishPlanAction} back={back} wizardStep={step} onStepChange={setStep}
              onStatusChange={setDraft} onExit={exit} communityContext={community} />
          </>
        : type === "moment" ? moment ? <MomentForm options={moment} onStatus={setDraft} onCancel={exit} />
          : <p role="status">Moments publishing is temporarily unavailable.</p>
        : <CreatePostCard key={type} type={type} action={publishContentAction} author={author} tagging={Boolean(moment)}
          community={community} plans={plans} privatePhotos={privatePhotos} onStatusChange={setDraft} />}
      {guard.discardDialog}
    </div>
  );
}

export function EditMomentWorkspace({ options, initial }: { options: MomentFormOptions; initial: MomentInitial }) {
  const [draft, setDraft] = useState(cleanDraft);
  const back = `/posts/${initial.id}`;
  const guard = useDraftGuard(draft, back);
  const exit = () => guard.leave(back);
  return <div className={styles.workspace}>
    <Header title="Edit Moment" back={exit} close={exit} />
    <MomentForm options={options} initial={initial} onStatus={setDraft} onCancel={exit} />
    {guard.discardDialog}
  </div>;
}

export function EditPlanWorkspace(props: PlanFormProps) {
  const [draft, setDraft] = useState(cleanDraft);
  const guard = useDraftGuard(draft, props.back);
  const exit = () => guard.leave(props.back);
  return <>
    <Header title="Edit plan" back={exit} close={exit} />
    <PlanForm {...props} onStatusChange={setDraft} onExit={exit} />
    {guard.discardDialog}
  </>;
}
