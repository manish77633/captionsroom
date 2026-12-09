'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CircleHelp, Film, GraduationCap, LayoutDashboard, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { Brand } from '../brand';
import '../../src/styles/tokens.css';
import './workbench.css';

const navigation=[
  {href:'/workbench',label:'Local workspace',icon:Film},
  {href:'/tutorials',label:'Tutorials',icon:GraduationCap},
  {href:'/studio',label:'Cloud projects',icon:LayoutDashboard},
  {href:'/account',label:'Account & usage',icon:UserRound},
  {href:'/support',label:'Help & support',icon:CircleHelp},
];

export function WorkbenchShell({children}:{children:ReactNode}){
  const path=usePathname();
  return <div className="studio-shell">
    <aside><Brand/>
      <nav aria-label="Workspace">
        {navigation.map(({href,label,icon:Icon})=><Link key={href} href={href} aria-current={path===href?'page':undefined}>
          <Icon size={17} aria-hidden="true"/>{label}
        </Link>)}
      </nav>
      <Link className="studio-rail-link" href="/login">Sign in to cloud</Link>
    </aside>
    <main className="studio-content">{children}</main>
  </div>;
}
