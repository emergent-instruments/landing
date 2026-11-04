import styles from "./terminal.module.css";

// The SELECT prompt with its blinking cursor and the key hint for wide and narrow screens.
export default function Prompt({ keys }: { keys: string }) {
  return (
    <>
      <p className={styles.gap}>
        SELECT&gt;{" "}
        <span className={styles.cursor} aria-hidden="true">
          █
        </span>
      </p>
      <p className={styles.dim}>
        <span className={styles.wide}>PRESS {keys}.</span>
        <span className={styles.narrow}>TAP A LINE.</span>
      </p>
    </>
  );
}
