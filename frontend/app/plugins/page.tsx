import Link from 'next/link';
import { Aperture, Captions, Clapperboard, Film, Layers3 } from 'lucide-react';
import { PublicStudio } from '../studio-ui/account-studio';

const plugins = [
  { name:'Premiere Pro', Icon:Film },
  { name:'DaVinci Resolve', Icon:Aperture },
  { name:'After Effects', Icon:Layers3 },
  { name:'Final Cut Pro', Icon:Clapperboard },
];

export default function Plugins() {
  return <PublicStudio><div className="desk-container">
    <header className="desk-plugin-hero">
      <div><h1>Plugins</h1><p>Captionroom integrations for your editing timeline.</p>
        <Link className="desk-button desk-primary" href="/subscription?tab=plugin">View plugin plans</Link></div>
    </header>
    <div className="desk-grid desk-plugins">{plugins.map(({name,Icon}) => <article className="desk-panel desk-plan" key={name}>
      <header><span className="desk-icon"><Icon /></span><h2>{name}</h2></header>
      <p>Installer and license activation are coming soon.</p>
    </article>)}</div>
    <section className="desk-panel desk-plan desk-plugin-export">
      <header><span className="desk-icon"><Captions /></span><div><h2>Use subtitles in your editor today</h2><p>Export a subtitle file from a Captionroom project and import it into your editor.</p></div></header>
      <Link className="desk-button" href="/studio">Open Captionroom Studio</Link>
    </section>
  </div></PublicStudio>;
}
