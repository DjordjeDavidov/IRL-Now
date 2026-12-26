import styles from "./home.module.css";

export function HomePlaceholder({ label, large }: { label: string; large?: boolean }) {
  return (
    <div className={`${styles.placeholder} ${large ? styles.placeholderLarge : ""}`} role="status">
      <span>{label}…</span>
      <span aria-hidden="true" />
    </div>
  );
}
