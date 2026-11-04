import type { MenuSection } from "@/lib/menu";
import styles from "./terminal.module.css";

// A list of terminal menu lines. Each line is one link holding the key, label and detail.
export default function Menu({ sections }: { sections: MenuSection[] }) {
  return (
    <nav aria-label="Main menu">
      {sections.map((section) => (
        <section key={section.title} className={styles.gap}>
          <h2 className={styles.dim}>{section.title}</h2>
          <ul className={styles.menu}>
            {section.entries.map((entry) => (
              <li key={entry.key}>
                <a
                  className={styles.line}
                  href={entry.href}
                  aria-describedby={entry.external ? "external-site" : undefined}
                >
                  <span className={styles.key}>
                    <span aria-hidden="true">[</span>
                    {entry.key}
                    <span aria-hidden="true">]</span>
                  </span>
                  <span className={styles.label}>{entry.label}</span>
                  <span className={styles.leader} aria-hidden="true" />
                  <span className={styles.detail}>
                    {entry.detail}
                    {entry.external && <span aria-hidden="true"> ↗</span>}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <span id="external-site" hidden>
        external site
      </span>
    </nav>
  );
}
