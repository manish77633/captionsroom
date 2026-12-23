import Link from 'next/link';
import { Captions, Scissors } from 'lucide-react';
import styles from './dashboard-switch.module.css';

export function DashboardSwitch({ active }: { active: 'captioner' | 'clipper' }) {
  return <nav className={styles.switch} aria-label="Dashboard mode">
    <Link href="/dashboard" aria-current={active === 'captioner' ? 'page' : undefined}>
      <Captions size={15} aria-hidden="true" /> Captioner
    </Link>
    <Link href="/clipper/dashboard" aria-current={active === 'clipper' ? 'page' : undefined}>
      <Scissors size={15} aria-hidden="true" /> Clipper
    </Link>
  </nav>;
}
