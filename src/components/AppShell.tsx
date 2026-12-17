import { useApp } from '../store/app';
import Home from '../pages/Home';
import Payments from '../pages/Payments';
import Analytics from '../pages/Analytics';
import More from '../pages/More';
import TabButton from './TabButton';
import { HomeIcon, CalendarIcon, ChartIcon, DotsIcon, PlusIcon, EyeIcon, EyeOffIcon, BellIcon, BellOffIcon, WifiOffIcon } from './icons';

const TITLES: Record<string, string> = {
  home: 'Buckly',
  payments: 'Платежи',
  analytics: 'Аналитика',
  more: 'Ещё',
};

export default function AppShell() {
  const tab = useApp((s) => s.tab);
  const setTab = useApp((s) => s.setTab);
  const openSheet = useApp((s) => s.openSheet);
  const settings = useApp((s) => s.snapshot.settings);
  const patchSettings = useApp((s) => s.patchSettings);
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;

  return (
    <div className="app-shell">
      <div className="app-frame buckly-scroll">
        {/* Шапка */}
        <header className="sticky top-0 z-30 flex items-center justify-between px-5 py-3 bg-bg/85 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span className="text-xl font-black tracking-tight text-ink">{TITLES[tab]}</span>
            {!online && (
              <span className="flex items-center gap-1 rounded-pill bg-warn/15 px-2 py-0.5 text-[10px] font-bold text-warn">
                <WifiOffIcon size={13} /> офлайн
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              aria-label={settings.sound ? 'Выключить звук' : 'Включить звук'}
              onClick={() => patchSettings({ sound: !settings.sound })}
              className={`grid h-9 w-9 place-items-center rounded-full transition-colors ${
                settings.sound ? 'bg-primary/10 text-primary' : 'bg-line text-muted'
              }`}
            >
              {settings.sound ? <BellIcon size={19} /> : <BellOffIcon size={19} />}
            </button>
            <button
              aria-label={settings.privacy ? 'Показать суммы' : 'Скрыть суммы'}
              onClick={() => patchSettings({ privacy: !settings.privacy })}
              className={`grid h-9 w-9 place-items-center rounded-full transition-colors ${
                settings.privacy ? 'bg-primary text-white' : 'bg-surface text-muted shadow-card'
              }`}
            >
              {settings.privacy ? <EyeOffIcon size={19} /> : <EyeIcon size={19} />}
            </button>
          </div>
        </header>

        {/* Контент таба */}
        <main className="flex-1 overflow-x-hidden pb-[110px]" key={tab}>
          {tab === 'home' && <Home />}
          {tab === 'payments' && <Payments />}
          {tab === 'analytics' && <Analytics />}
          {tab === 'more' && <More />}
        </main>

        {/* Таббар с FAB по центру */}
        <nav className="fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2 px-3 pb-[max(10px,env(safe-area-inset-bottom))]">
          <div className="relative mx-1 rounded-[26px] bg-surface/95 backdrop-blur px-2 py-1.5 shadow-pop border border-line">
            <div className="grid grid-cols-5 items-center">
              <TabButton active={tab === 'home'} label="Главная" icon={<HomeIcon />} onClick={() => setTab('home')} />
              <TabButton active={tab === 'payments'} label="Платежи" icon={<CalendarIcon />} onClick={() => setTab('payments')} />
              <div className="flex justify-center">
                <button
                  aria-label="Добавить операцию"
                  onClick={() => openSheet('fab')}
                  className="-mt-8 grid h-16 w-16 place-items-center rounded-full bg-hero text-white shadow-pop ring-4 ring-bg transition-transform active:scale-95"
                  style={{ backgroundImage: 'linear-gradient(135deg,#A855F7 0%,#7C3AED 55%,#6D28D9 100%)' }}
                >
                  <PlusIcon size={30} className="text-white" />
                </button>
              </div>
              <TabButton active={tab === 'analytics'} label="Аналитика" icon={<ChartIcon />} onClick={() => setTab('analytics')} />
              <TabButton active={tab === 'more'} label="Ещё" icon={<DotsIcon />} onClick={() => setTab('more')} />
            </div>
          </div>
        </nav>
      </div>
    </div>
  );
}
