import { ArrowLeft, Search } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { AgentProvider } from '../../src/renderer/src/agentState';
import { DayNight } from '../../src/renderer/src/components/DayNight';
import { IconButton } from '../../src/renderer/src/components/ui';
import { PluginsView, type PluginsTab } from '../../src/renderer/src/views/Plugins';
import { SettingsView } from '../../src/renderer/src/views/Settings';
import { useMilo } from '../../src/renderer/src/state';
import { asBase64 } from '../../src/renderer/src/videoFiles';
import { VideosPage } from '../../src/renderer/src/views/Videos';
import { ConnectButton } from './Away';
import { phoneFiles } from './saveFiles';
import { useComputerNews, usePlace } from './bridge';

/** Out of a page within the page. False when there is none. */
export const goUp = () => !window.dispatchEvent(new Event('milo:up', { cancelable: true }));
type Way = { back: () => void; connect: () => void };
/** The computer's own page, as it is there. How often it asks for the agents' state is slower than on the computer. */
function Same({ title, top, back, connect, className, children }: Way & { title: string; /** At the right of the title. */ top?: ReactNode; className: string; children: ReactNode }) {
  const { host, link } = usePlace();
  return (
    <div className="phone-page">
      <header className="phone-top">
        <IconButton label="Back" onClick={() => goUp() || back()}><ArrowLeft size={20} aria-hidden="true" /></IconButton>
        <h1>{title}</h1>
        {top}
      </header>
      <main className={`phone-scroll phone-same ${className}`}>
        {!host ? <ConnectButton connect={connect} /> : link.at === 'ready' ? <Live>{children}</Live> : <p role="status">This appears once your computer is connected.</p>}
      </main>
    </div>
  );
}
function Live({ children }: { children: ReactNode }) {
  useComputerNews();
  return <AgentProvider every={2500}>{children}</AgentProvider>;
}

export const Computer = ({ section, target, ...way }: Way & { section?: string; target?: string }) => (
  <Same
    title="Settings" className="phone-computer" {...way}
    top={<><IconButton label="Find a setting" onClick={() => window.dispatchEvent(new Event('milo:find-setting'))}><Search size={20} aria-hidden="true" /></IconButton><DayNight /></>}
  ><SettingsView initialSection={section} initialTarget={target} /></Same>
);
export const Plugins = ({ tab, id, ...way }: Way & { tab?: string; id?: string }) => (
  <Same title="Plugins" className="phone-plugins" {...way}><PluginsView initialTab={tab as PluginsTab | undefined} focus={id} /></Same>
);
export function Videos(way: Way) {
  const { notify } = useMilo();
  useEffect(() => {
    const save = (e: Event) => {
      const { name, url } = (e as CustomEvent<{ name: string; url: string }>).detail;
      void (async () => {
        const film = await (await fetch(url)).blob();
        const { id } = await phoneFiles.begin({ name: name.replace(/[\\/:*?"<>|]/g, '-') });
        for (let at = 0; at < film.size; at += 900_000) await phoneFiles.add({ id, data: await asBase64(film.slice(at, at + 900_000)) });
        const { saved } = await phoneFiles.save({ id });
        notify(saved ? 'The film is in your Downloads.' : 'Choose where the film should go.');
      })().catch((e: Error) => notify(e.message, true));
    };
    window.addEventListener('milo:save-file', save);
    return () => window.removeEventListener('milo:save-file', save);
  }, []);
  return <Same title="Videos" className="phone-videos" {...way}><VideosPage /></Same>;
}
