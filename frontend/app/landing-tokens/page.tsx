import type { Metadata } from 'next';
import '@fontsource/noto-sans-devanagari/400.css';
import { Button, Card, SectionHeading } from './foundation';
import styles from './foundation.module.css';

export const metadata: Metadata = {
  title: 'Landing design tokens | Captionroom',
  robots: { index: false, follow: false },
};

const colors = [
  ['Base', 'base', '#0B0E15', 'Page background'],
  ['Surface', 'surface', '#141926', 'Cards'],
  ['Border', 'border', '#252D40', 'Dividers'],
  ['Blue', 'blue', '#4C7DFF', 'Primary actions'],
  ['Sky', 'sky', '#8FB4FF', 'Heading highlights'],
  ['Amber', 'amber', '#FFB547', 'Playhead and current word'],
  ['Text', 'text', '#EEF1F8', 'Primary text'],
  ['Muted', 'muted', '#9AA4BC', 'Secondary text'],
] as const;

export default function LandingTokensPage() {
  return <main className={styles.foundation}>
    <div className={styles.container}>
      <header className={styles.header}>
        <p>Captionroom landing design tokens</p>
        <h1>Words that move <em>with the voice.</em></h1>
        <p>Bricolage Grotesque for headings, Inter for body copy, and Noto Sans Devanagari for Hindi.</p>
        <div className={styles.actions}>
          <Button href="/studio">Start captioning</Button>
          <Button href="/preview" variant="secondary">Try sample editor</Button>
        </div>
      </header>
      <section aria-labelledby="palette">
        <SectionHeading id="palette">Color palette</SectionHeading>
        <ul className={styles.palette}>
          {colors.map(([name, token, value, role]) => <li key={token}>
            <Card>
              <div className={styles.swatch} data-color={token} aria-hidden="true"/>
              <strong>{name}</strong> <code>{value}</code>
              <p>{role}</p>
            </Card>
          </li>)}
        </ul>
      </section>
      <section aria-labelledby="type-layout">
        <SectionHeading id="type-layout">Type and layout</SectionHeading>
        <div className={styles.samples}>
          <Card>
            <h3>Caption sample</h3>
            <p>Good captions change the cut.</p>
            <p className={styles.hindi} lang="hi">हर शब्द सही समय पर।</p>
          </Card>
          <Card>
            <h3>Dimensions</h3>
            <p>8 px spacing grid, 1200 px container, 16 px cards, 10 px buttons.</p>
            <p>72 px hero, 48 px section heading, 17 px body at desktop sizes.</p>
          </Card>
        </div>
      </section>
    </div>
  </main>;
}
