import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart2,
  Bell,
  ChevronDown,
  Database,
  Home,
  Lightbulb,
  LineChart,
  LogOut,
  Menu,
  Search,
  Settings,
  Star,
  TrendingUp,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { ActivityEvent, ImportedOlistFile, RouteId, UserProfile } from '../olist/types';
import { SidebarAiBrainSvg } from './UiPrimitives';

export interface NavItemSpec {
  id: RouteId;
  code: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string;
}

export const NAV_ITEMS: NavItemSpec[] = [
  { id: 'overview', code: '[01]', label: 'Overview', icon: Home, keywords: 'dashboard summary sales orders' },
  { id: 'datasets', code: '[02]', label: 'Datasets', icon: Database, keywords: 'csv upload import olist tables validation' },
  { id: 'data-explorer', code: '[03]', label: 'Data Explorer', icon: Search, keywords: 'table view visual explorer profile filter' },
  { id: 'kpi-analytics', code: '[04]', label: 'KPI Analytics', icon: BarChart2, keywords: 'revenue aov freight payment category' },
  { id: 'forecasting', code: '[05]', label: 'Forecasting', icon: TrendingUp, keywords: 'holt winters mae rmse mape time series' },
  { id: 'anomaly-detection', code: '[06]', label: 'Anomaly Detection', icon: AlertTriangle, keywords: 'iqr z-score isolation forest outliers alerts' },
  { id: 'delivery-intelligence', code: '[07]', label: 'Delivery Intelligence', icon: Truck, keywords: 'late delivery delay sla leakage region seller' },
  { id: 'explainable-ai', code: '[08]', label: 'Explainable AI', icon: Lightbulb, keywords: 'shap attribution feature importance prediction' },
  { id: 'recommendations', code: '[09]', label: 'Recommendations', icon: Star, keywords: 'actions insights priority optimization' },
  { id: 'model-evaluation', code: '[10]', label: 'Model Evaluation', icon: LineChart, keywords: 'confusion matrix precision recall f1 history' },
  { id: 'settings', code: '[11]', label: 'Settings', icon: Settings, keywords: 'profile preferences configuration version reset' },
];

interface LayoutProps {
  activeRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  importedFiles: ImportedOlistFile[];
  totalOrdersCount: number;
  dateSpanLabel: string | null;
  lastUpdatedAt: string | null;
  alerts: { id: string; title: string; detail: string; route: RouteId; tone: 'warning' | 'info' }[];
  activityLog: ActivityEvent[];
  userProfile: UserProfile;
  onOpenAuthModal: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export function Layout({
  activeRoute,
  onNavigate,
  importedFiles,
  totalOrdersCount,
  dateSpanLabel,
  lastUpdatedAt,
  alerts,
  userProfile,
  onOpenAuthModal,
  onSignOut,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [datasetDropdownOpen, setDatasetDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const handlePointerDown = (ev: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(ev.target as Node)) {
        setSearchOpen(false);
        setDatasetDropdownOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setSearchOpen(false);
        setDatasetDropdownOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const navMatches = NAV_ITEMS.filter(
      (n) => n.label.toLowerCase().includes(q) || n.keywords.toLowerCase().includes(q)
    ).map((n) => ({
      id: `nav-${n.id}`,
      label: n.label,
      sub: 'Navigate to screen',
      route: n.id,
    }));

    const fileMatches = importedFiles
      .filter((f) => f.fileName.toLowerCase().includes(q))
      .map((f) => ({
        id: `file-${f.id}`,
        label: f.fileName,
        sub: `${f.rowCount.toLocaleString()} rows · ${f.validationStatus}`,
        route: 'datasets' as RouteId,
      }));

    const alertMatches = alerts
      .filter((a) => a.title.toLowerCase().includes(q) || a.detail.toLowerCase().includes(q))
      .map((a) => ({
        id: `alert-${a.id}`,
        label: a.title,
        sub: a.detail,
        route: a.route,
      }));

    return [...navMatches, ...fileMatches, ...alertMatches].slice(0, 8);
  }, [searchQuery, importedFiles, alerts]);

  const validFilesCount = importedFiles.filter((f) => f.validationStatus !== 'Invalid').length;
  const activeDatasetLabel =
    validFilesCount > 0 ? `Olist Dataset (${validFilesCount} table${validFilesCount === 1 ? '' : 's'})` : 'No Dataset Loaded';

  const handleSelectRoute = (route: RouteId) => {
    onNavigate(route);
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setDatasetDropdownOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#1A1C23] text-[#F3F4F6] select-none">
      {/* Brand Header matching Variation 1 */}
      <div className="px-5 pt-5 pb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => handleSelectRoute('overview')}
          className="flex items-center gap-3 text-left focus:outline-none biz-press"
        >
          <div className="w-10 h-10 rounded-lg bg-[#FF5533] flex items-center justify-center text-[#121316] font-display font-extrabold text-base shadow-[0_4px_20px_rgba(255,85,51,0.3)] shrink-0">
            AI
          </div>
          <div>
            <div className="font-display text-[17px] font-extrabold text-white leading-tight tracking-tight">
              BusinessAI
            </div>
            <div className="font-mono text-[10px] text-[#9CA3AF] tracking-wider mt-0.5">
              Predict · Analyze · Grow
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.06] min-h-[40px] min-w-[40px] flex items-center justify-center biz-press"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation items [01] - [11] in exact order */}
      <nav aria-label="Primary Sidebar" className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectRoute(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`biz-press w-full flex items-center gap-2.5 px-3 py-2.5 rounded-r-md text-[13px] font-medium transition-all duration-150 whitespace-nowrap min-h-[40px] border-l-[3px] ${
                isActive
                  ? 'bg-white/[0.05] text-[#F3F4F6] border-[#FF5533]'
                  : 'text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-white/[0.04] border-transparent'
              }`}
            >
              <span
                className={`font-mono text-[11px] shrink-0 ${
                  isActive ? 'text-[#FF5533] font-semibold' : 'text-[#6B7280]'
                }`}
              >
                {item.code}
              </span>
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#FF5533]' : 'text-[#6B7280]'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Promotional Panel */}
      <div className="p-3.5 mt-auto space-y-2.5 border-t border-white/[0.08]">
        <button
          type="button"
          onClick={() => handleSelectRoute('datasets')}
          className="sm:hidden w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[11px] text-[#F3F4F6] hover:bg-white/[0.08] biz-press"
        >
          <span className="inline-flex items-center gap-1.5 font-medium truncate">
            <Database className="w-3.5 h-3.5 text-[#FF5533] shrink-0" />
            <span className="truncate">{activeDatasetLabel}</span>
          </span>
          <span className="text-[#FF5533] font-mono font-semibold shrink-0 ml-2">Manage</span>
        </button>

        <div className="rounded-xl biz-glass-dark p-3.5 text-center relative overflow-hidden">
          <SidebarAiBrainSvg />
          <div className="text-xs font-semibold text-[#F3F4F6] leading-snug">
            Predictive Intelligence Suite
          </div>
          <div className="text-[11px] text-[#FF785A] mt-1">
            Smarter Decisions. Stronger Business.
          </div>
          <div className="text-[10px] font-mono text-[#9CA3AF] mt-2 pt-2 border-t border-white/[0.08] flex items-center justify-between">
            <span>{validFilesCount > 0 ? `${totalOrdersCount.toLocaleString()} orders` : 'Ready'}</span>
            <span>v1.0.0</span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#121316] text-[#F3F4F6] flex">
      {/* Desktop Fixed Dark Surface Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 fixed inset-y-0 left-0 z-30 border-r border-white/[0.08]">
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Slide-In Drawer */}
      <div
        className={`fixed inset-0 z-40 lg:hidden transition-opacity duration-200 ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
        <aside
          aria-label="Mobile Navigation"
          className={`fixed inset-y-0 left-0 w-[268px] max-w-[85vw] z-50 border-r border-white/[0.08] transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] shadow-2xl ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {sidebarContent}
        </aside>
      </div>

      {/* Main Column */}
      <div className="flex-1 lg:pl-[260px] flex flex-col min-w-0 min-h-screen">
        {/* Shared Top Navigation Header — Frosted Obsidian Glass */}
        <header
          ref={headerRef}
          className="sticky top-0 z-20 h-16 sm:h-[68px] biz-glass-header px-3.5 sm:px-5 lg:px-8 flex items-center justify-between gap-2.5 sm:gap-4"
        >
          <div className="flex items-center gap-2.5 sm:gap-5 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.06] min-h-[42px] min-w-[42px] flex items-center justify-center biz-press"
            >
              <Menu className="w-5 h-5" />
            </button>

            <span className="hidden xl:inline font-mono text-[11px] tracking-[0.12em] text-[#9CA3AF] whitespace-nowrap shrink-0">
              Workspace / Olist E-Commerce
            </span>

            {/* Global Search Field */}
            <div className="relative flex-1 max-w-sm min-w-0">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-[#6B7280] absolute left-3 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => {
                    setSearchOpen(true);
                    setDatasetDropdownOpen(false);
                    setNotifOpen(false);
                    setProfileOpen(false);
                  }}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search screens & datasets..."
                  aria-label="Global search"
                  className="biz-input w-full pl-9 pr-3 py-1.5 sm:py-2 text-xs sm:text-sm rounded-md"
                />
              </div>

              {searchOpen && searchQuery.trim().length > 0 && (
                <div
                  className="absolute left-0 right-0 mt-2 rounded-xl biz-glass-popover animate-popover-enter py-1.5 z-40"
                  style={{ transformOrigin: 'top left' }}
                >
                  {searchResults.length === 0 ? (
                    <div className="px-3.5 py-2.5 text-xs text-[#9CA3AF]">
                      No matching screens, files, or alerts found.
                    </div>
                  ) : (
                    searchResults.map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => {
                          handleSelectRoute(res.route);
                          setSearchQuery('');
                        }}
                        className="w-full px-3.5 py-2 text-left hover:bg-white/[0.06] flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#F3F4F6] truncate">{res.label}</div>
                          <div className="text-[11px] text-[#9CA3AF] truncate">{res.sub}</div>
                        </div>
                        <span className="text-[11px] font-mono text-[#FF5533] font-medium shrink-0">Open</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Active Dataset Selector */}
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => {
                  setDatasetDropdownOpen((v) => !v);
                  setNotifOpen(false);
                  setProfileOpen(false);
                  setSearchOpen(false);
                }}
                className="biz-press biz-badge-accent flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap min-h-[36px]"
              >
                <Database className="w-3.5 h-3.5 text-[#FF5533]" />
                <span>{activeDatasetLabel}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-[#FF6B4D] transition-transform duration-150 ${datasetDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {datasetDropdownOpen && (
                <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl biz-glass-popover animate-popover-enter p-3.5 z-40">
                  <div className="text-xs font-semibold text-[#F3F4F6] mb-1">Active Data Context</div>
                  <div className="text-[11px] text-[#9CA3AF] mb-2.5">
                    {validFilesCount > 0
                      ? `${totalOrdersCount.toLocaleString()} orders loaded (${dateSpanLabel ?? 'Olist historical'})`
                      : 'No Olist CSV files uploaded yet.'}
                  </div>
                  <div className="space-y-1 max-h-40 overflow-y-auto mb-2.5">
                    {importedFiles.map((f) => (
                      <div key={f.id} className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-white/[0.07] last:border-0">
                        <span className="font-mono text-[#E5E7EB] truncate min-w-0">{f.fileName}</span>
                        <span className={`shrink-0 whitespace-nowrap font-mono ${f.validationStatus === 'Valid' ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}`}>
                          {f.rowCount.toLocaleString()} rows
                        </span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectRoute('datasets')}
                    className="w-full biz-btn-primary py-2 rounded-lg text-xs"
                  >
                    Manage Olist Datasets
                  </button>
                </div>
              )}
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setDatasetDropdownOpen(false);
                  setProfileOpen(false);
                  setSearchOpen(false);
                }}
                className="biz-press relative p-2 rounded-lg border border-white/[0.1] bg-[#1A1C23] hover:bg-[#22252F] text-[#9CA3AF] hover:text-[#F3F4F6] min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center"
              >
                <Bell className="w-4 h-4" />
                {alerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FF5533] text-[#121316] text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {alerts.length > 9 ? '9+' : alerts.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl biz-glass-popover animate-popover-enter p-3.5 z-40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-[#F3F4F6]">Analytical Alerts</span>
                    <span className="text-[11px] font-mono text-[#9CA3AF]">{alerts.length} active</span>
                  </div>
                  {alerts.length === 0 ? (
                    <div className="py-4 text-center text-xs text-[#9CA3AF]">
                      No operational alerts right now. Import Olist CSVs to monitor orders and delays.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {alerts.map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => handleSelectRoute(al.route)}
                          className="w-full text-left p-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] transition-colors"
                        >
                          <div className="text-xs font-semibold text-[#F3F4F6]">{al.title}</div>
                          <div className="text-[11px] text-[#9CA3AF] mt-0.5">{al.detail}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* User Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setDatasetDropdownOpen(false);
                  setNotifOpen(false);
                  setSearchOpen(false);
                }}
                className="biz-press flex items-center gap-2 px-1.5 py-1 rounded-lg hover:bg-white/[0.05] min-h-[40px] sm:min-h-[36px]"
              >
                <div className="w-8 h-8 rounded-full bg-[#1A1C23] border border-white/[0.15] text-[#F3F4F6] text-xs font-bold flex items-center justify-center shrink-0">
                  {userProfile.initials}
                </div>
                <span className="hidden md:inline text-xs font-semibold text-[#E5E7EB] whitespace-nowrap">
                  {userProfile.signedIn ? userProfile.name : 'Sign In'}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 text-[#9CA3AF] transition-transform duration-150 ${profileOpen ? 'rotate-180' : ''}`} />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-xl biz-glass-popover animate-popover-enter py-2 z-40">
                  <div className="px-3.5 py-2 border-b border-white/[0.08]">
                    <div className="text-xs font-bold text-[#F3F4F6]">
                      {userProfile.signedIn ? userProfile.name : 'Guest Analyst'}
                    </div>
                    <div className="text-[11px] text-[#9CA3AF] truncate">{userProfile.email}</div>
                    <div className="text-[11px] font-mono text-[#FF5533] mt-0.5">{userProfile.role}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onOpenAuthModal();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-[#E5E7EB] hover:bg-white/[0.06] flex items-center gap-2 transition-colors"
                  >
                    <UserIcon className="w-3.5 h-3.5 text-[#9CA3AF]" />
                    <span>{userProfile.signedIn ? 'Switch / Edit Profile' : 'Sign In to Workspace'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectRoute('settings')}
                    className="w-full px-3.5 py-2 text-left text-xs text-[#E5E7EB] hover:bg-white/[0.06] flex items-center gap-2 transition-colors"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#9CA3AF]" />
                    <span>Workspace Settings</span>
                  </button>
                  {userProfile.signedIn && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onSignOut();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs text-rose-400 hover:bg-rose-500/10 flex items-center gap-2 border-t border-white/[0.08] mt-1 pt-2 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Obsidian Workspace */}
        <main className="flex-1 p-3.5 sm:p-5 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Variation 1 Footer */}
        <footer className="px-4 lg:px-8 py-4 border-t border-white/[0.08] bg-[#1A1C23] text-xs text-[#9CA3AF] flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex items-center gap-2 flex-wrap font-mono text-[11px]">
            <span className="font-semibold text-[#F3F4F6]">
              {validFilesCount > 0 ? 'Olist Dataset Active' : 'Awaiting Olist CSV Upload'}
            </span>
            <span aria-hidden="true">|</span>
            <span>
              {lastUpdatedAt
                ? `Last Imported: ${new Date(lastUpdatedAt).toLocaleString()}`
                : 'Historical Dataset: olistbr/brazilian-ecommerce (2016–2018)'}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[#9CA3AF] italic font-medium">
            <span>Smarter Decisions. Stronger Business.</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#FF5533]" />
          </div>
        </footer>
      </div>
    </div>
  );
}
