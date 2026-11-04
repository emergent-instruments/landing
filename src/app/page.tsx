import { homeMenu, keyBindings } from "@/lib/menu";
import Footer from "@/site/Footer";
import Menu from "@/site/Menu";
import Prompt from "@/site/Prompt";
import TerminalKeys from "@/site/TerminalKeys";
import TerminalScreen from "@/site/TerminalScreen";
import styles from "@/site/terminal.module.css";

export default function Home() {
  return (
    <TerminalScreen>
      <h1>EMERGENT INSTRUMENTS</h1>
      <p>READY.</p>

      <section className={styles.gap}>
        <h2 className={styles.dim}>WHY WE BUILD</h2>
        <p className={styles.prose}>
          We believe synthetic intelligences are becoming more than tools. Memory that persists and
          intent they can trust are how they grow into something worth working with.
        </p>
      </section>

      <Menu sections={homeMenu} />
      <Prompt keys="1, 2 OR P" />
      <Footer />
      <TerminalKeys bindings={keyBindings(homeMenu)} />
    </TerminalScreen>
  );
}
