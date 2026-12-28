import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './foundation.module.css';

export function Button({ href, children, variant = 'primary' }: {
  href: string;
  children: ReactNode;
  variant?: 'primary' | 'secondary';
}) {
  return <Link href={href} className={styles.button} data-variant={variant}>{children}</Link>;
}

export function Card({ children }: { children: ReactNode }) {
  return <div className={styles.card}>{children}</div>;
}

export function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return <h2 id={id} className={styles.sectionHeading}>{children}</h2>;
}
