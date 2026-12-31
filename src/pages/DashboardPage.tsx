import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import { computeRunningBalances, formatDateTurkish, formatTRY, normalizeText } from '../lib/calculations';
import { TagIcon } from '../components/TagIcon';
import type { TransactionDraft } from '../components/TransactionModal';
import type { AppTab } from '../components/Layout';

interface DashboardPageProps {
  onOpenTransaction: (draft: TransactionDraft) => void;
  onNavigateTab: (tab: AppTab) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onOpenTransaction,
  onNavigateTab,
}) => {
  const {
    dataset,
    monthConfig,
    monthSummary,
    budgetProgress,
    monthTransactions,
    privacyMode,
    connection,
    toggleBudgetCompleted,
  } = useFinance();

  const [showAllPending, setShowAllPending] = useState(false);

  const runningBalances = useMemo(
    () => computeRunningBalances(monthConfig, monthTransactions),
    [monthConfig, monthTransactions]
  );

  const tagByName = new Map(dataset.tags.map((t) => [normalizeText(t.name), t]));
  const unpaidBudgets = budgetProgress.filter((b) => b.remainingTry > 0);
  const recentTxs = monthTransactions.slice(0, 6);

  const isNegativeEstimate = monthSummary.estimatedRemainingTotal < 0;

  return (
    <div className="space-y-4">
      {/* Demo Banner (if not yet connected to Google Sheets) */}
      {connection.mode === 'demo' && (
        <button
          type="button"
          onClick={() => onNavigateTab('settings')}
          className="w-full text-left px-4 py-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-between gap-3 hover:bg-cyan-500/15 transition cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
            <p className="text-xs text-cyan-100 truncate">
              <strong className="font-semibold">Demo Modu:</strong> Google Sheets tablonuzu bağlayarak canlı senkronize edin.
            </p>
          </div>
          <ChevronRight className="w-4 h-4 text-cyan-400 shrink-0" />
        </button>
      )}

      {/* HERO CARD: Tahmini Kalan (Core Metric!) */}
      <section
        className={`relative overflow-hidden rounded-3xl p-5 border shadow-2xl ${
          isNegativeEstimate
            ? 'bg-gradient-to-br from-rose-950/80 via-slate-900 to-slate-950 border-rose-500/35'
            : 'bg-gradient-to-br from-emerald-950/75 via-slate-900 to-slate-950 border-emerald-500/30'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300/90">
              <Wallet className="w-3.5 h-3.5" />
              Tahmini Kalan (Serbest Para)
            </span>
            <p
              className={`mt-1.5 text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums ${
                isNegativeEstimate ? 'text-rose-300' : 'text-white'
              }`}
            >
              {formatTRY(monthSummary.estimatedRemainingTotal, privacyMode)}
            </p>
          </div>
          <div className="text-right">
            <span className="text-[11px] text-slate-400 block">Güncel Toplam</span>
            <span className="text-sm font-bold text-slate-200 tabular-nums">
              {formatTRY(monthSummary.totalBalance, privacyMode)}
            </span>
          </div>
        </div>

        {/* Formula Breakdown Strip */}
        <div className="mt-4 pt-3.5 border-t border-white/10 grid grid-cols-2 gap-3 text-xs">
          <div className="bg-slate-950/60 rounded-2xl px-3 py-2 border border-white/5">
            <span className="text-[11px] text-slate-400 block">Kalan Mecburi Ödemeler</span>
            <span className="font-bold text-amber-300 tabular-nums">
              − {formatTRY(monthSummary.totalRemainingBudgets, privacyMode)}
            </span>
          </div>
          <div className="bg-slate-950/60 rounded-2xl px-3 py-2 border border-white/5">
            <span className="text-[11px] text-slate-400 block">Sadece Banka − Mecburi</span>
            <span
              className={`font-bold tabular-nums ${
                monthSummary.estimatedRemainingBankOnly < 0 ? 'text-rose-300' : 'text-cyan-300'
              }`}
            >
              {formatTRY(monthSummary.estimatedRemainingBankOnly, privacyMode)}
            </span>
          </div>
        </div>
      </section>

      {/* DUAL WALLETS: Banka & Nakit */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl p-4 bg-slate-900/90 border border-slate-800/90 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-300 flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenTransaction({
                  initialType: 'transfer',
                  initialWallet: 'Banka',
                  initialTargetWallet: 'Nakit',
                  initialNote: 'Bankadan nakit çekim',
                })
              }
              className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeftRight className="w-3 h-3" />
              Nakit Çek
            </button>
          </div>
          <div>
            <p className="text-xs text-slate-400">Banka Hesabı</p>
            <p className="text-lg font-bold text-white tabular-nums mt-0.5">
              {formatTRY(monthSummary.bankBalance, privacyMode)}
            </p>
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-slate-900/90 border border-slate-800/90 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center">
              <Banknote className="w-5 h-5" />
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenTransaction({
                  initialType: 'gider',
                  initialWallet: 'Nakit',
                })
              }
              className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              + Harca
            </button>
          </div>
          <div>
            <p className="text-xs text-slate-400">Nakit Cüzdanı</p>
            <p className="text-lg font-bold text-white tabular-nums mt-0.5">
              {formatTRY(monthSummary.cashBalance, privacyMode)}
            </p>
          </div>
        </div>
      </section>

      {/* MONTHLY CASHFLOW MINI STRIP */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl px-3 py-3 bg-slate-900/70 border border-slate-800/80 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
            <ArrowDownLeft className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400">Bu Ay Gelir</p>
            <p className="text-[13px] sm:text-sm font-bold text-emerald-300 tabular-nums">
              +{formatTRY(monthSummary.totalIncome, privacyMode)}
            </p>
          </div>
        </div>

        <div className="rounded-2xl px-3 py-3 bg-slate-900/70 border border-slate-800/80 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0">
            <ArrowUpRight className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400">Bu Ay Gider</p>
            <p className="text-[13px] sm:text-sm font-bold text-rose-300 tabular-nums">
              −{formatTRY(monthSummary.totalExpense, privacyMode)}
            </p>
          </div>
        </div>
      </section>

      {/* MANDATORY / FIXED EXPENSES QUICK PROGRESS */}
      <section className="rounded-3xl p-4 bg-slate-900/90 border border-slate-800/90 space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">Sabit / Mecburi Giderler</h2>
            <p className="text-[11px] text-slate-400">
              {unpaidBudgets.length > 0
                ? `${unpaidBudgets.length} kalem ödeme bekliyor`
                : 'Bu ayın tüm sabit ödemeleri tamamlandı!'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('budgets')}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5 cursor-pointer"
          >
            Tümü
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Overall Progress Bar */}
        <div>
          <div className="flex justify-between text-[11px] mb-1.5">
            <span className="text-slate-400">
              Tamamlanma: <strong className="text-slate-200">%{monthSummary.budgetCompletionPercent}</strong>
            </span>
            <span className="text-slate-300 tabular-nums">
              {formatTRY(monthSummary.totalPlannedBudgets - monthSummary.totalRemainingBudgets, privacyMode)} /{' '}
              {formatTRY(monthSummary.totalPlannedBudgets, privacyMode)}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-950 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-500"
              style={{ width: `${monthSummary.budgetCompletionPercent}%` }}
            />
          </div>
        </div>

        {/* Unpaid Shortcuts */}
        {unpaidBudgets.length > 0 ? (
          <div className="space-y-2 pt-1">
            {(showAllPending ? unpaidBudgets : unpaidBudgets.slice(0, 5)).map((bp) => (
              <div
                key={bp.item.id}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-slate-950/70 border border-slate-800/70"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-100 truncate">{bp.item.name}</span>
                    {bp.item.currency === 'CNY' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-medium shrink-0">
                        {bp.item.unitAmount} ¥
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <span className="text-[11px] text-amber-300 font-semibold tabular-nums">
                      Kalan: {formatTRY(bp.remainingTry, privacyMode)}
                    </span>
                    {bp.spentTry > 0 && (
                      <span className="text-[10px] text-slate-500 tabular-nums">
                        ({formatTRY(bp.spentTry, privacyMode)} ödendi)
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void toggleBudgetCompleted(bp.item.id)}
                    title="Bu ay için tamamlandı işaretle (kalanı sıfırla)"
                    className="p-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 cursor-pointer transition"
                    aria-label={`${bp.item.name} tamamlandı işaretle`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenTransaction({
                        initialType: 'gider',
                        initialAmount: bp.remainingTry,
                        initialPrimaryTag: bp.item.tag,
                        initialBudgetItemId: bp.item.id,
                        initialNote: bp.item.name,
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold cursor-pointer transition"
                  >
                    Öde
                  </button>
                </div>
              </div>
            ))}

            {unpaidBudgets.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllPending((v) => !v)}
                className="w-full py-2 rounded-xl bg-slate-950/60 hover:bg-slate-800/60 border border-slate-800/80 text-[11px] font-semibold text-slate-300 cursor-pointer transition"
              >
                {showAllPending
                  ? 'Daha Az Göster'
                  : `Bekleyen Tümünü Göster (+${unpaidBudgets.length - 5} kalem)`}
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 rounded-2xl px-3.5 py-3">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Harika! Bu ay için bekleyen sabit ödemeniz kalmadı.</span>
          </div>
        )}
      </section>

      {/* RECENT TRANSACTIONS */}
      <section className="rounded-3xl p-4 bg-slate-900/90 border border-slate-800/90 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Son İşlemler</h2>
          <button
            type="button"
            onClick={() => onNavigateTab('transactions')}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5 cursor-pointer"
          >
            Tümünü Gör
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentTxs.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">
            Bu ayda henüz işlem yok. Sağ alttaki <strong>+</strong> butonuyla ilk işleminizi ekleyin.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {recentTxs.map((tx) => {
              const tagDef = tagByName.get(normalizeText(tx.primaryTag));
              const isTransfer = tx.type === 'transfer';
              const isIncome = tx.type === 'gelir';

              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onOpenTransaction({ editing: tx })}
                  className="w-full py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left hover:bg-slate-800/30 rounded-xl px-1.5 -mx-1.5 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: isTransfer
                          ? 'rgba(6, 182, 212, 0.15)'
                          : `${tagDef?.color ?? '#64748b'}22`,
                      }}
                    >
                      {isTransfer ? (
                        <ArrowLeftRight className="w-4 h-4 text-cyan-400" />
                      ) : (
                        <TagIcon
                          name={tagDef?.icon ?? 'tag'}
                          className="w-4 h-4"
                          style={{ color: tagDef?.color ?? '#94a3b8' }}
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-slate-100 truncate">
                          {isTransfer
                            ? `${tx.wallet} → ${tx.targetWallet ?? 'Nakit'}`
                            : tx.primaryTag || 'İşlem'}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-400 shrink-0">
                          {tx.wallet}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {tx.note ? `${tx.note} • ` : ''}
                        {formatDateTurkish(tx.date)}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-sm font-bold tabular-nums block ${
                        isTransfer
                          ? 'text-cyan-300'
                          : isIncome
                            ? 'text-emerald-400'
                            : 'text-slate-100'
                      }`}
                    >
                      {isTransfer ? '' : isIncome ? '+' : '−'}
                      {formatTRY(tx.amount, privacyMode)}
                    </span>
                    {runningBalances.get(tx.id) && (
                      <span className="text-[11px] text-slate-400 tabular-nums block mt-0.5">
                        Kalan: {formatTRY(runningBalances.get(tx.id)!.totalAfter, privacyMode)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
