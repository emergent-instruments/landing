import styles from "./terminal.module.css";

const links = [
  { href: "https://github.com/emergent-instruments", label: "GITHUB" },
  { href: "https://twitter.com/emergentinstr", label: "X" },
];

export default function Footer() {
  return (
    <footer className={`${styles.footer} ${styles.dim}`}>
      <span className={styles.row}>© {new Date().getFullYear()} EMERGENT INSTRUMENTS</span>
      {links.map((link) => (
        <a key={link.href} className={styles.inline} href={link.href} aria-describedby="external-site">
          {link.label}
          <span aria-hidden="true"> ↗</span>
        </a>
      ))}
    </footer>
  );
}
