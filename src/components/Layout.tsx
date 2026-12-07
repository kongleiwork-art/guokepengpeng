import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  BookOpen,
  ChevronLeft,
  Compass,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { haptic } from '../lib/haptics';
import { DollCabinetDrawer } from './DollCabinetDrawer';
import { AcornCraftEmblem } from './ScrapbookPrimitives';
import { WorkshopMusic } from './WorkshopMusic';

interface LayoutProps {
  children: ReactNode;
}

const NAV_ITEMS = [
  { label: '广场', to: '/', icon: Compass },
  { label: '图鉴', to: '/plaza', icon: BookOpen },
  { label: '定制', to: '/create', icon: Sparkles },
  { label: '我的', to: '/me', icon: UserRound },
] as const;

function getRouteMeta(pathname: string, myDollBackPath?: string, fromCodex?: boolean): {
  isRootTab: boolean;
  title: string;
  backTo: string;
  backLabel: string;
  hideBottomTab: boolean;
} {
  if (pathname === '/') {
    return { isRootTab: true, title: '碰碰广场', backTo: '/', backLabel: '', hideBottomTab: false };
  }
  if (pathname === '/plaza') {
    return { isRootTab: true, title: '果壳图鉴', backTo: '/', backLabel: '', hideBottomTab: false };
  }
  if (pathname === '/create') {
    return { isRootTab: true, title: '定制角色', backTo: '/', backLabel: '', hideBottomTab: false };
  }
  if (pathname === '/me') {
    return { isRootTab: true, title: '我的', backTo: '/', backLabel: '', hideBottomTab: false };
  }
  if (pathname === '/dev') {
    return { isRootTab: true, title: '控制台', backTo: '/', backLabel: '', hideBottomTab: false };
  }
  if (pathname === '/pickup') {
    return { isRootTab: true, title: '机械臂取料台', backTo: '/', backLabel: '', hideBottomTab: true };
  }
  if (pathname.startsWith('/nfc/')) {
    return { isRootTab: false, title: 'NFC 唤醒', backTo: '/me', backLabel: '我的', hideBottomTab: false };
  }
  if (pathname.startsWith('/activate/')) {
    return { isRootTab: false, title: '唤醒新果壳', backTo: '/', backLabel: '广场', hideBottomTab: true };
  }
  if (pathname.startsWith('/d/') && pathname.endsWith('/chat')) {
    const dollId = pathname.split('/')[2];
    return {
      isRootTab: false,
      title: '角色对话',
      backTo: myDollBackPath ?? (dollId ? `/d/${dollId}` : '/me'),
      backLabel: myDollBackPath ? '我的' : '档案',
      hideBottomTab: true,
    };
  }
  if (pathname.startsWith('/d/')) {
    return {
      isRootTab: false,
      title: '角色档案',
      backTo: myDollBackPath ?? (fromCodex ? '/plaza?tab=resident' : '/me'),
      backLabel: fromCodex ? '图鉴' : '我的',
      hideBottomTab: false,
    };
  }
  if (pathname.startsWith('/create/processing')) {
    return {
      isRootTab: false,
      title: '正在绘制',
      backTo: '/create',
      backLabel: '定制',
      hideBottomTab: false,
    };
  }
  if (pathname.startsWith('/card/')) {
    return {
      isRootTab: false,
      title: '作品与绑定',
      backTo: '/me?tab=records',
      backLabel: '我的',
      hideBottomTab: false,
    };
  }
  return { isRootTab: true, title: '果壳碰碰', backTo: '/', backLabel: '', hideBottomTab: false };
}

export function Layout({ children }: LayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const routeState = (location.state as { fromMyDollId?: unknown; fromCodex?: unknown } | null) ?? null;
  const fromMyDollId = routeState?.fromMyDollId;
  const fromCodex = Boolean(routeState?.fromCodex);
  const myDollBackPath = typeof fromMyDollId === 'string' ? `/me?dollId=${encodeURIComponent(fromMyDollId)}` : undefined;
  const [cabinetOpen, setCabinetOpen] = useState(false);

  const showCabinet = location.pathname === '/me';

  useEffect(() => {
    setCabinetOpen(false);
  }, [location.pathname]);

  const isActive = (to: string) => {
    if (to === '/') return location.pathname === '/';
    if (to === '/create') return location.pathname.startsWith('/create');
    if (to === '/plaza') {
      return location.pathname.startsWith('/plaza') || (location.pathname.startsWith('/d/') && fromCodex);
    }
    if (to === '/me') {
      return (
        location.pathname.startsWith('/me') ||
        location.pathname.startsWith('/card/') ||
        (location.pathname.startsWith('/d/') && !fromCodex)
      );
    }
    return location.pathname.startsWith(to);
  };

  const routeMeta = getRouteMeta(location.pathname, myDollBackPath, fromCodex);

  return (
    <div className="min-h-dvh flex flex-col journal-paper text-[#F5EFE4] denim-book-shell">
      {/* Unified Moss-Green Linen Stitched Top Header Bar */}
      <header className="sticky top-0 z-30 ios-glass-bar">
        <div className="mx-auto h-13 max-w-[1160px] grid grid-cols-3 items-center px-3.5 sm:px-8 md:h-14">
          {/* Left: Acorn Brand Mark + Wordmark (or Back affordance on detail pages) */}
          <div className="flex items-center justify-start min-w-0">
            {routeMeta.isRootTab ? (
              <Link
                to="/"
                onClick={() => haptic('selection')}
                className="group inline-flex items-center gap-2 text-[#F6F1E7] active:opacity-70 transition-opacity whitespace-nowrap"
              >
                <AcornCraftEmblem size={22} />
                <span className="font-editorial text-[15px] sm:text-[17px] font-semibold tracking-wide text-[#F6F1E7]">
                  果壳碰碰
                </span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  haptic('light');
                  navigate(routeMeta.backTo);
                }}
                className="inline-flex items-center gap-0.5 text-[14px] font-medium text-[#E8F0E5] hover:text-white active:opacity-60 transition-colors min-h-[40px] pr-2 whitespace-nowrap"
              >
                <ChevronLeft className="w-5 h-5 -ml-1" strokeWidth={2} />
                <span>{routeMeta.backLabel}</span>
              </button>
            )}
          </div>

          {/* Center: Editorial Page Title */}
          <div className="text-center font-editorial text-[16.5px] md:text-[18px] font-semibold tracking-wide text-[#F8F4EC] truncate">
            {routeMeta.title}
          </div>

          {/* Right: Atelier Signature + Cabinet (Home) + Music */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2.5 min-w-0">
            <span className="hidden md:inline font-atelier-num italic text-[13.5px] tracking-[0.06em] text-[#D9E5D8]">
              NutShell Atelier
            </span>
            <span
              className="hidden md:inline-block h-3 w-px bg-[#DFD7C8]/25"
              aria-hidden="true"
            />
            {showCabinet && (
              <button
                type="button"
                onClick={() => {
                  haptic('light');
                  setCabinetOpen(true);
                }}
                aria-label="打开娃娃收藏柜"
                aria-expanded={cabinetOpen}
                className="group inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[7px] border border-[#DFD7C8]/30 bg-white/8 text-[#EFE9DC] hover:bg-white/15 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  className="text-[#DDA959] transition-transform duration-200 group-hover:scale-105"
                >
                  <rect
                    x="3.5"
                    y="3.5"
                    width="17"
                    height="17"
                    rx="3.5"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  />
                  <path d="M3.5 12H20.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  <path d="M12 3.5V12" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.65" />
                  <circle cx="7.8" cy="8.2" r="1.45" fill="#DDA959" />
                  <circle cx="16.2" cy="8.2" r="1.45" fill="currentColor" fillOpacity="0.8" />
                </svg>
                <span className="text-[11.5px]">收藏柜</span>
              </button>
            )}
            <WorkshopMusic />
          </div>
        </div>
      </header>

      {/* Main Content with bottom clearance for Floating Cotton-Paper Tab Strip */}
      <motion.main
        key={location.pathname}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className={`flex-1 ${routeMeta.hideBottomTab ? '' : 'pb-[84px] md:pb-[98px]'}`}
      >
        {children}
      </motion.main>

      {/* Floating Warm Cotton-Paper Bottom Navigation Strip */}
      {!routeMeta.hideBottomTab && (
        <div className="fixed bottom-0 inset-x-0 md:bottom-4 z-40 pointer-events-none flex justify-center">
          <nav
            aria-label="底部导航"
            className="pointer-events-auto w-full md:w-auto md:min-w-[440px] ios-tab-bar md:rounded-[10px]"
          >
            <div className="grid grid-cols-4 items-center h-[62px] md:h-[64px] max-w-lg mx-auto px-2 py-1.5 gap-1">
              {NAV_ITEMS.map((item) => {
                const active = isActive(item.to);
                const Icon = item.icon;

                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    data-pressable="tab"
                    onClick={() => haptic('selection')}
                    aria-current={active ? 'page' : undefined}
                    className="group relative flex flex-col items-center justify-center gap-0.5 h-full rounded-[6px] select-none transition-colors"
                  >
                    {active && (
                      <motion.span
                        layoutId="bottom-tab-active-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 denim-nav-patch"
                      />
                    )}
                    <Icon
                      className={`relative z-10 w-[18px] h-[18px] transition-colors duration-200 ${
                        active
                          ? 'text-[#FAF6EE]'
                          : 'text-[#463B32] group-hover:text-[#28201A]'
                      }`}
                      strokeWidth={active ? 2.1 : 1.75}
                    />
                    <span
                      className={`relative z-10 text-[10.5px] tracking-tight transition-colors ${
                        active
                          ? 'text-[#FAF6EE] font-semibold'
                          : 'text-[#463B32] font-medium group-hover:text-[#28201A]'
                      }`}
                    >
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      {/* Home Page Doll Collection Cabinet Slide-Over Drawer */}
      <DollCabinetDrawer open={cabinetOpen} onClose={() => setCabinetOpen(false)} />
    </div>
  );
}
