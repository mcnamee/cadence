import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TabBar, type Tab } from './components/Screen';
import { clampRootFontSize } from './lib/platform';
import { Player } from './player/Player';
import { DataFlows } from './screens/DataFlows';
import { ProgramScreen } from './screens/Program';
import { ProgressScreen } from './screens/Progress';
import { SettingsScreen } from './screens/Settings';
import { TodayScreen } from './screens/Today';
import { StoreProvider, useStore } from './state/store';

function Shell() {
  const { active, setActive } = useStore();
  const [tab, setTab] = useState<Tab>('today');
  const [playerOpen, setPlayerOpen] = useState(false);
  const scrolls = useRef<Record<Tab, number>>({ today: 0, program: 0, progress: 0, settings: 0 });
  const prevTab = useRef<Tab>('today');

  useEffect(() => {
    clampRootFontSize();
    const vis = () => { if (document.visibilityState === 'visible') clampRootFontSize(); };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, []);

  const select = useCallback((t: Tab) => {
    if (t === tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    scrolls.current[tab] = window.scrollY;
    setTab(t);
  }, [tab]);

  // each tab keeps its own scroll position
  useLayoutEffect(() => {
    if (prevTab.current !== tab) window.scrollTo(0, scrolls.current[tab]);
    prevTab.current = tab;
  }, [tab]);

  const open = playerOpen && active !== null;
  useEffect(() => {
    document.documentElement.toggleAttribute('data-player-open', open);
  }, [open]);
  const openPlayer = useCallback(() => setPlayerOpen(true), []);
  const closePlayer = useCallback(() => { setPlayerOpen(false); setActive(null); }, [setActive]);

  return (
    <DataFlows onReset={() => { setTab('today'); scrolls.current = { today: 0, program: 0, progress: 0, settings: 0 }; }}>
      {/* The document itself scrolls (native iOS rubber-band); nav bar is sticky and the tab bar fixed. */}
      <div className="mx-auto min-h-[100dvh] max-w-[480px]" aria-hidden={open || undefined} {...(open ? { inert: true } : {})}>
        <main id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === 'today' && <TodayScreen goto={select} openPlayer={openPlayer} />}
          {tab === 'program' && <ProgramScreen openPlayer={openPlayer} />}
          {tab === 'progress' && <ProgressScreen goto={select} />}
          {tab === 'settings' && <SettingsScreen />}
        </main>
        {!open && <TabBar tab={tab} onSelect={select} />}
      </div>
      {open && active && (
        <Player state={active} setState={(s) => setActive(s)} onClose={closePlayer} />
      )}
    </DataFlows>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
