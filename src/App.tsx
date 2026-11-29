import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ScrollRoot, TabBar, type Tab } from './components/Screen';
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
  const mainRef = useRef<HTMLElement>(null);
  const scrolls = useRef<Record<Tab, number>>({ today: 0, program: 0, progress: 0, settings: 0 });
  const prevTab = useRef<Tab>('today');

  useEffect(() => {
    clampRootFontSize();
    const vis = () => { if (document.visibilityState === 'visible') clampRootFontSize(); };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, []);

  const select = useCallback((t: Tab) => {
    const el = mainRef.current;
    if (t === tab) { el?.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (el) scrolls.current[tab] = el.scrollTop;
    setTab(t);
  }, [tab]);

  // each tab keeps its own scroll position
  useLayoutEffect(() => {
    if (prevTab.current !== tab && mainRef.current) mainRef.current.scrollTop = scrolls.current[tab];
    prevTab.current = tab;
  }, [tab]);

  const open = playerOpen && active !== null;
  const openPlayer = useCallback(() => setPlayerOpen(true), []);
  const closePlayer = useCallback(() => { setPlayerOpen(false); setActive(null); }, [setActive]);

  return (
    <DataFlows onReset={() => { setTab('today'); scrolls.current = { today: 0, program: 0, progress: 0, settings: 0 }; }}>
      <div className="mx-auto h-[100dvh] max-w-[480px] bg-bg" aria-hidden={open || undefined} {...(open ? { inert: true } : {})}>
        <main
          ref={mainRef} id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`}
          className="h-full overflow-y-auto overscroll-y-none"
        >
          <ScrollRoot.Provider value={mainRef}>
            {tab === 'today' && <TodayScreen goto={select} openPlayer={openPlayer} />}
            {tab === 'program' && <ProgramScreen openPlayer={openPlayer} />}
            {tab === 'progress' && <ProgressScreen goto={select} />}
            {tab === 'settings' && <SettingsScreen />}
          </ScrollRoot.Provider>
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
