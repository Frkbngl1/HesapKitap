import React from 'react';
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  LayoutDashboard,
  PieChart,
  Plus,
  ReceiptText,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import { formatMonthLabel } from '../lib/calculations';

export type AppTab = 'dashboard' | 'transactions' | 'budgets' | 'analytics' | 'settings';

interface LayoutProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  onOpenQuickAdd: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Özet', icon: LayoutDashboard },
  { id: 'transactions', label: 'İşlemler', icon: ReceiptText },
  { id: 'budgets', label: 'Sabitler', icon: CalendarCheck },
  { id: 'analytics', label: 'Analiz', icon: PieChart },
  { id: 'settings', label: 'Araçlar', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onChangeTab,
  onOpenQuickAdd,
  children,
}) => {
  const {
    selectedMonth,
    goPrevMonth,
    goNextMonth,
    syncStatus,
    refreshFromSheets,
    privacyMode,
    togglePrivacyMode,
    toast,
  } = useFinance();

  return (
    <div className="min-h-dvh bg-[#0b1020] text-slate-100 flex flex-col">
      {/* Subtle ambient radial gradient */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[520px] h-[340px] rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute top-64 -right-24 w-[320px] h-[320px] rounded-full bg-cyan-500/8 blur-3xl" />
      </div>

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#0b1020]/85 border-b border-slate-800/80 pt-safe">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          {/* Brand */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/20 shrink-0">
              <span className="text-slate-950 font-extrabold text-sm">₺</span>
            </div>
            <div className="leading-tight hidden sm:block">
              <h1 className="text-sm font-bold tracking-tight text-white">HesapKitap</h1>
              <p className="text-[11px] text-slate-400">
                {syncStatus === 'demo'
                  ? 'Demo / Yerel Mod'
                  : syncStatus === 'synced'
                    ? 'Sheets Senkron'
                    : syncStatus === 'syncing'
                      ? 'Senkronize ediliyor...'
                      : syncStatus === 'error'
                        ? 'Bağlantı Hatası'
                        : 'Google Sheets'}
              </p>
            </div>
          </div>

          {/* Month Switcher */}
          <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-full px-1.5 py-1">
            <button
              type="button"
              onClick={goPrevMonth}
              className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition"
              aria-label="Önceki Ay"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs sm:text-sm font-semibold text-slate-100 min-w-[98px] text-center select-none">
              {formatMonthLabel(selectedMonth)}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition"
              aria-label="Sonraki Ay"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Right Action Icons */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePrivacyMode}
              title={privacyMode ? 'Tutarları Göster' : 'Tutarları Gizle'}
              className={`p-2 rounded-xl border transition ${
                privacyMode
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white'
              }`}
              aria-label="Gizlilik Modu"
            >
              {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => (syncStatus === 'demo' ? onChangeTab('settings') : void refreshFromSheets())}
              title={syncStatus === 'demo' ? 'Google Sheets Bağla' : 'Google Sheets ile Yenile'}
              className={`p-2 rounded-xl border transition ${
                syncStatus === 'error'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : syncStatus === 'synced'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white'
              }`}
              aria-label="Senkronizasyon"
            >
              {syncStatus === 'syncing' ? (
                <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
              ) : syncStatus === 'demo' ? (
                <CloudOff className="w-4 h-4" />
              ) : (
                <Cloud className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-2xl w-full mx-auto px-4 pt-4 pb-28">
        {children}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 w-full max-w-sm pointer-events-none">
          <div
            className={`px-4 py-2.5 rounded-2xl text-xs font-medium shadow-2xl border backdrop-blur-xl text-center ${
              toast.kind === 'error'
                ? 'bg-rose-950/90 border-rose-500/40 text-rose-200'
                : toast.kind === 'info'
                  ? 'bg-slate-900/95 border-slate-700 text-slate-200'
                  : 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* Floating Quick-Add Action Button */}
      <div className="fixed bottom-20 right-4 sm:right-[max(1rem,calc(50%-21rem))] z-30">
        <button
          type="button"
          onClick={onOpenQuickAdd}
          className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-400 via-emerald-500 to-cyan-500 text-slate-950 shadow-xl shadow-emerald-500/30 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer"
          aria-label="Yeni İşlem Ekle"
        >
          <Plus className="w-7 h-7 stroke-[2.6]" />
        </button>
      </div>

      {/* Bottom Tab Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 backdrop-blur-xl bg-[#0b1020]/92 border-t border-slate-800/80 pb-safe">
        <div className="max-w-2xl mx-auto px-2 pt-2 pb-1 grid grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition cursor-pointer ${
                  active
                    ? 'text-emerald-400 bg-emerald-500/10'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`w-5 h-5 mb-0.5 ${active ? 'stroke-[2.3]' : 'stroke-[1.8]'}`} />
                <span className="text-[11px] font-medium">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
