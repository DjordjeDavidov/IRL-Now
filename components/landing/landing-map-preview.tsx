"use client";

import Image from "next/image";
import { ArrowRight, CalendarDays, Clapperboard, Flag, Gamepad2, Languages, LayoutGrid, LocateFixed, MapPin, Minus, Mountain, Plus, Utensils, X } from "lucide-react";
import { useId, useState } from "react";
import { BasketballIcon } from "./basketball-icon";
import { mapClusters, mapPlans, matchesMapPeriod, type MapCategory, type MapPeriod } from "./preview-data";
import styles from "./landing-extension.module.css";

type CategoryFilter = "All" | MapCategory;
type MapSelection = { type: "plan" | "cluster"; id: string };

const categories = [
  { name: "All", Icon: LayoutGrid },
  { name: "Gaming", Icon: Gamepad2 },
  { name: "Food", Icon: Utensils },
  { name: "Sports", Icon: BasketballIcon },
  { name: "Movies", Icon: Clapperboard },
  { name: "Outdoors", Icon: Mountain },
  { name: "Culture", Icon: Languages },
] as const;
const periods: MapPeriod[] = ["Today", "Tomorrow", "Next 7 days"];
const zoomLevels = [1, 1.14, 1.28];

const mapLabels = [
  { name: "Great War Island", x: 14, y: 28 },
  { name: "Danube", x: 47, y: 19, kind: "water" },
  { name: "Sava", x: 8, y: 58, kind: "water" },
  { name: "Dorćol", x: 33, y: 34 },
  { name: "Stari Grad", x: 46, y: 47 },
  { name: "Belgrade", x: 49, y: 57, kind: "city" },
  { name: "Savski Venac", x: 28, y: 84 },
  { name: "Ada Huja", x: 86, y: 21 },
  { name: "Vračar", x: 78, y: 82 },
];

function mapPosition(x: number, y: number) {
  return { left: `calc(${x / 100} * var(--map-feature-width))`, top: `${y}%` };
}

function PlanPreview({ plan, date }: { plan: (typeof mapPlans)[number]; date: string }) {
  const [open, setOpen] = useState(false);
  const details = useId();
  return (
    <article className={`${styles.mapPanel} ${styles.planPreview}`}>
      <div className={styles.planPhoto}><Image src={plan.image} alt="" fill sizes="(min-width: 68rem) 300px, (min-width: 38rem) 180px, 120px" /><span className={styles.photoTag}>Example</span></div>
      <div className={styles.planCopy}>
        <h3>{plan.title}</h3>
        <p className={styles.meta}><CalendarDays aria-hidden="true" />{date}</p>
        <p className={styles.meta}><MapPin aria-hidden="true" />{plan.venue}</p>
      </div>
      <button className={styles.planAction} type="button" aria-label={open ? "Hide plan preview" : "View plan preview"} aria-expanded={open} aria-controls={details} onClick={() => setOpen(!open)}>
        <span>{open ? "Hide preview" : "View plan preview"}</span><ArrowRight aria-hidden="true" />
      </button>
      <p id={details} className={styles.planDetail} hidden={!open}>{plan.detail}</p>
    </article>
  );
}

export function LandingMapPreview() {
  const [category, setCategory] = useState<CategoryFilter>("All");
  const [period, setPeriod] = useState<MapPeriod>("Today");
  const [selection, setSelection] = useState<MapSelection | null>(null);
  const [heat, setHeat] = useState(true);
  const [zoom, setZoom] = useState(0);

  const matches = (item: MapCategory) => category === "All" || item === category;
  const plans = mapPlans.flatMap(plan => {
    const date = plan.dates.find(({ day }) => matchesMapPeriod(day, period));
    return matches(plan.category) && date ? [{ plan, date: date.label }] : [];
  });
  const clusters = mapClusters.map(cluster => ({
    ...cluster,
    moments: cluster.moments.filter(moment => matches(moment.category) && matchesMapPeriod(moment.day, period)),
  })).filter(cluster => cluster.moments.length);
  const activeCluster = selection?.type === "cluster" ? clusters.find(cluster => cluster.name === selection.id) : undefined;
  const activePlan = plans.find(({ plan }) => selection?.type === "plan" && plan.id === selection.id) ?? plans[0];

  return (
    <>
      <div className={styles.mapFilters}>
        <div className={styles.categoryFilters} role="group" aria-label="Map categories">
          {categories.map(({ name, Icon }) => <button type="button" className={styles.chip} key={name} aria-pressed={name === category} onClick={() => { setCategory(name); setSelection(null); }}><Icon aria-hidden="true" />{name}</button>)}
        </div>
        <div className={styles.periodFilters} role="group" aria-label="Map date range">
          {periods.map(name => <button type="button" className={styles.chip} key={name} aria-pressed={name === period} onClick={() => { setPeriod(name); setSelection(null); }}>{name === "Today" && <CalendarDays aria-hidden="true" />}{name}</button>)}
        </div>
      </div>
      <p className={styles.visuallyHidden} role="status">{activeCluster ? `${activeCluster.moments.length} example moments in ${activeCluster.name}` : `${plans.length} example plans. ${activePlan ? `Selected plan: ${activePlan.plan.title}` : "No plan selected."}`}</p>
      <div className={styles.mapLayout}>
        <div className={styles.mapCanvas} role="group" aria-label="Illustrative Belgrade map">
          <div className={styles.mapLayer} style={{ transform: `scale(${zoomLevels[zoom]})` }}>
            {heat && <div className={styles.heat} aria-hidden="true" />}
            <div aria-hidden="true" className={styles.mapLabels}>
              {mapLabels.map(label => <span key={label.name} data-kind={label.kind} style={mapPosition(label.x, label.y)}>{label.name}</span>)}
            </div>
            {plans.map(({ plan }) => {
              const selected = !activeCluster && activePlan?.plan.id === plan.id;
              return <button key={plan.id} type="button" className={styles.mapPin} data-align={plan.x > 60 ? "end" : undefined} style={mapPosition(plan.x, plan.y)} aria-label={`Select ${plan.title}`} aria-pressed={selected} onClick={() => setSelection({ type: "plan", id: plan.id })}>
                <span className={styles.pinPhoto}><Image alt="" src={plan.image} fill sizes="56px" /></span>
                <span className={styles.pinLabel}>{plan.id === "karting" && <Flag aria-hidden="true" />}{plan.marker}</span>
              </button>;
            })}
            {clusters.map(cluster => <button type="button" className={styles.cluster} style={mapPosition(cluster.x, cluster.y)} key={cluster.name}
              aria-label={`${cluster.moments.length} example moments in ${cluster.name}`} aria-pressed={cluster.name === activeCluster?.name} onClick={() => { setSelection({ type: "cluster", id: cluster.name }); setZoom(current => Math.max(current, 1)); }}>
              {cluster.moments.length}
            </button>)}
          </div>
          <div className={styles.mapCaption}><MapPin aria-hidden="true" /> Map preview · Belgrade</div>
          <div className={styles.mapControls} role="group" aria-label="Map zoom">
            <button type="button" aria-label="Reset map view" onClick={() => setZoom(0)}><LocateFixed aria-hidden="true" /></button>
            <div>
              <button type="button" aria-label="Zoom in" disabled={zoom === zoomLevels.length - 1} onClick={() => setZoom(current => current + 1)}><Plus aria-hidden="true" /></button>
              <button type="button" aria-label="Zoom out" disabled={zoom === 0} onClick={() => setZoom(current => current - 1)}><Minus aria-hidden="true" /></button>
            </div>
          </div>
          <div className={styles.legend}>
            <span className={styles.heatScale}>Public moments: Low <span aria-hidden="true" /> High</span>
            <button type="button" role="switch" aria-checked={heat} className={styles.switch} onClick={() => setHeat(!heat)}>Activity heat<span aria-hidden="true" /></button>
          </div>
        </div>
        {activeCluster ? <article className={`${styles.mapPanel} ${styles.clusterPreview}`}>
          <button type="button" className={styles.iconAction} aria-label="Close moment cluster" onClick={() => setSelection(null)}><X aria-hidden="true" /></button>
          <h3>{activeCluster.name}</h3>
          <p className={styles.meta}>Example public moments</p>
          <ul>{activeCluster.moments.map(moment => <li key={moment.title}>{moment.title}</li>)}</ul>
        </article> : activePlan ? <PlanPreview key={`${activePlan.plan.id}-${activePlan.date}`} plan={activePlan.plan} date={activePlan.date} /> :
          <div className={`${styles.mapPanel} ${styles.emptyMap}`}><h3>No example plans</h3><p>Try another category or date range.</p></div>}
      </div>
    </>
  );
}
