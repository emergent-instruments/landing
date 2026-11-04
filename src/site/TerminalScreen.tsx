import { terminalFont } from "./terminal-font";
import styles from "./terminal.module.css";

// The shared frame of the green-terminal screens.
export default function TerminalScreen({ children }: { children: React.ReactNode }) {
  return (
    <main className={`${terminalFont.variable} ${styles.screen}`}>
      <div className={styles.frame}>{children}</div>
      <div className={styles.scanlines} aria-hidden="true" />
    </main>
  );
}
