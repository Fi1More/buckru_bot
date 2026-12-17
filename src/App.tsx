import React from 'react';
import { useStore, setTab } from './store';
import AppShell from './components/AppShell';
import Home from './pages/Home';
import Payments from './pages/Payments';
import Analytics from './pages/Analytics';
import More from './pages/More';

export default function App() {
  const S = useStore();
  (window as any).__setTab = setTab;
  return (
    <AppShell>
      {S.tab === 'home' ? <Home /> : S.tab === 'pay' ? <Payments /> : S.tab === 'ana' ? <Analytics /> : <More />}
    </AppShell>
  );
}
