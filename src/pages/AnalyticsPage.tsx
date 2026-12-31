import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Hash, X } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import {
  computeDailyTrend,
  computeExtraTagSummary,
  computeMultiMonthComparison,
  computeTagBreakdown,
  formatCompactTRY,
  formatDateTurkish,
  formatTRY,
  normalizeText,
} from '../lib/calculations';
import { TagIcon } from '../components/TagIcon';
import type { TransactionDraft } from '../components/TransactionModal';

interface AnalyticsPageProps {
  onOpenTransaction: (draft: TransactionDraft) => void;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({ onOpenTransaction }) => {
  const {
    dataset,
    monthConfig,
    monthTransactions,
    monthBudgets,
    budgetProgress,
    privacyMode,
  } = useFinance();

  const [breakdownType, setBreakdownType] = useState<'gider' | 'gelir'>('gider');
  const [selectedPrimaryTag, setSelectedPrimaryTag] = useState<string | null>(null);
  const [selectedExtraTag, setSelectedExtraTag] = useState<string | null>(null);

  const tagBreakdown = useMemo(
    () => computeTagBreakdown(monthTransactions, dataset.tags, breakdownType),
    [monthTransactions, dataset.tags, breakdownType]
  );

  const extraTagSummary = useMemo(
    () => computeExtraTagSummary(monthTransactions),
    [monthTransactions]
  );

  const dailyTrend = useMemo(
    () =>
      computeDailyTrend(
        monthConfig,
        monthTransactions,
        monthBudgets,
        dataset.settings.cnyTryRate
      ),
    [monthConfig, monthTransactions, monthBudgets, dataset.settings.cnyTryRate]
  );

  const multiMonth = useMemo(
    () => computeMultiMonthComparison(dataset.months, dataset.transactions),
    [dataset.months, dataset.transactions]
  );

  const drilldownPrimaryTxs = useMemo(() => {
    if (!selectedPrimaryTag) return [];
    const key = normalizeText(selectedPrimaryTag);
    return monthTransactions.filter(
      (t) => t.type === breakdownType && normalizeText(t.primaryTag) === key
    );
  }, [monthTransactions, selectedPrimaryTag, breakdownType]);

  const drilldownExtraTxs = useMemo(() => {
    if (!selectedExtraTag) return [];
    const key = normalizeText(selectedExtraTag);
    return monthTransactions.filter(
      (t) =>
        t.type === 'gider' &&
        (normalizeText(t.primaryTag) === key ||
          (t.extraTags ?? []).some((et) => normalizeText(et) === key))
    );
  }, [monthTransactions, selectedExtraTag]);

  const overBudgets = budgetProgress.filter((b) => b.overBudgetTry > 0);
  const totalBreakdown = tagBreakdown.reduce((s, i) => s + i.amount, 0);

  return (
    <div className="space-y-4">
      {/* 1. CATEGORY / TAG DONUT CHART WITH TAP-TO-DRILLDOWN */}
      <section className="rounded-3xl p-4 sm:p-5 bg-slate-900/90 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Etiket Dağılımı</h2>
            <p className="text-[11px] text-slate-400">
              Toplam: {formatTRY(totalBreakdown, privacyMode)} • Detay için etikete dokunun
            </p>
          </div>
          <div className="flex p-1 bg-slate-950 rounded-xl border border-slate-800">
            {(['gider', 'gelir'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setBreakdownType(t);
                  setSelectedPrimaryTag(null);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  breakdownType === t
                    ? t === 'gider'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                    : 'text-slate-400'
                }`}
              >
                {t === 'gider' ? 'Gider' : 'Gelir'}
              </button>
            ))}
          </div>
        </div>

        {tagBreakdown.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">
            Bu ayda görüntülenecek {breakdownType} kaydı bulunmuyor.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={tagBreakdown}
                    dataKey="amount"
                    nameKey="tagName"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={86}
                    paddingAngle={2.5}
                    stroke="none"
                  >
                    {tagBreakdown.map((entry) => (
                      <Cell key={entry.tagName} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number) => formatTRY(value, privacyMode)}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '14px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {tagBreakdown.map((item) => {
                const isSelected = selectedPrimaryTag === item.tagName;
                return (
                  <button
                    key={item.tagName}
                    type="button"
                    onClick={() =>
                      setSelectedPrimaryTag(isSelected ? null : item.tagName)
                    }
                    className={`w-full flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-xl border transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/15 border-emerald-500/40'
                        : 'bg-slate-950/60 border-transparent hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <TagIcon
                        name={item.icon}
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: item.color }}
                      />
                      <span className="text-slate-200 font-medium truncate">{item.tagName}</span>
                      <span className="text-[10px] text-slate-500">({item.count})</span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <span className="font-bold text-slate-100 block">
                        {formatTRY(item.amount, privacyMode)}
                      </span>
                      <span className="text-[10px] text-slate-400">%{item.percent}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Drilldown list for selected Primary Tag */}
        {selectedPrimaryTag && drilldownPrimaryTxs.length > 0 && (
          <div className="pt-3 border-t border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-300">
                {selectedPrimaryTag} — {drilldownPrimaryTxs.length} işlem
              </span>
              <button
                type="button"
                onClick={() => setSelectedPrimaryTag(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {drilldownPrimaryTxs.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onOpenTransaction({ editing: tx })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950/75 hover:bg-slate-800/60 flex items-center justify-between gap-2 text-left text-xs transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-slate-200 font-medium truncate">
                        {tx.note || tx.primaryTag}
                      </span>
                      {(tx.extraTags ?? []).map((et) => (
                        <span
                          key={et}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300"
                        >
                          #{et}
                        </span>
                      ))}
                    </div>
                    <span className="text-[10px] text-slate-500">
                      {formatDateTurkish(tx.date)} • {tx.wallet}
                    </span>
                  </div>
                  <span className="font-bold text-slate-100 tabular-nums shrink-0">
                    {formatTRY(tx.amount, privacyMode)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 2. EXTRA TAGS / PEOPLE SUMMARY (#Shan, #Trendyol, #Market...) */}
      {extraTagSummary.length > 0 && (
        <section className="rounded-3xl p-4 sm:p-5 bg-slate-900/90 border border-slate-800 space-y-3">
          <div className="flex items-center gap-2">
            <Hash className="w-4 h-4 text-cyan-400" />
            <div>
              <h2 className="text-sm font-bold text-white">Ek Etiketler & Kişi Özeti</h2>
              <p className="text-[11px] text-slate-400">
                Örn. #Shan, #Trendyol, #Market gibi ek etiketlerle işaretlenen gider toplamları
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {extraTagSummary.map((item) => {
              const isSelected = selectedExtraTag === item.tagName;
              const hasPrimaryToo = item.combinedAmount > item.extraOnlyAmount;
              return (
                <button
                  key={item.tagName}
                  type="button"
                  onClick={() => setSelectedExtraTag(isSelected ? null : item.tagName)}
                  className={`px-3 py-2 rounded-2xl border text-left transition cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-500/20 border-cyan-400/50'
                      : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-cyan-300">#{item.tagName}</span>
                    <span className="text-[10px] text-slate-500">({item.combinedCount})</span>
                  </div>
                  <div className="text-xs font-bold text-white tabular-nums mt-0.5">
                    {formatTRY(item.combinedAmount, privacyMode)}
                  </div>
                  {hasPrimaryToo && (
                    <span className="text-[10px] text-slate-400 block tabular-nums">
                      Ek etiket: {formatTRY(item.extraOnlyAmount, privacyMode)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {selectedExtraTag && drilldownExtraTxs.length > 0 && (
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-cyan-300">
                  #{selectedExtraTag} içeren tüm giderler ({drilldownExtraTxs.length})
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedExtraTag(null)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {drilldownExtraTxs.map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onOpenTransaction({ editing: tx })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950/75 hover:bg-slate-800/60 flex items-center justify-between gap-2 text-left text-xs transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-slate-200 font-semibold">{tx.primaryTag}</span>
                        {tx.note && (
                          <span className="text-slate-400 truncate">• {tx.note}</span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500">
                        {formatDateTurkish(tx.date)} • {tx.wallet}
                      </span>
                    </div>
                    <span className="font-bold text-slate-100 tabular-nums shrink-0">
                      {formatTRY(tx.amount, privacyMode)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 3. DAILY BALANCE vs ESTIMATED REMAINING TREND */}
      <section className="rounded-3xl p-4 sm:p-5 bg-slate-900/90 border border-slate-800 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-white">Ay İçi Bakiye & Tahmini Kalan Gidişatı</h2>
          <p className="text-[11px] text-slate-400">
            Yeşil çizgi toplam bakiyeyi, turkuaz çizgi mecburi ödemeler sonrası tahmini kalanı gösterir.
          </p>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyTrend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="balGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="estGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <YAxis
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickFormatter={(v: number) => (privacyMode ? '••' : `${Math.round(v / 1000)}k`)}
              />
              <Tooltip
                formatter={(value: number, name: string) => [
                  formatTRY(value, privacyMode),
                  name === 'totalBalance' ? 'Toplam Bakiye' : 'Tahmini Kalan',
                ]}
                labelFormatter={(l) => `Gün: ${l}`}
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '14px',
                  fontSize: '12px',
                  color: '#f8fafc',
                }}
              />
              <Area
                type="monotone"
                dataKey="totalBalance"
                stroke="#10b981"
                strokeWidth={2.2}
                fill="url(#balGrad)"
              />
              <Area
                type="monotone"
                dataKey="estimatedRemaining"
                stroke="#06b6d4"
                strokeWidth={2.2}
                fill="url(#estGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 4. MULTI-MONTH INCOME VS EXPENSE */}
      <section className="rounded-3xl p-4 sm:p-5 bg-slate-900/90 border border-slate-800 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-white">Aylık Gelir & Gider Karşılaştırması</h2>
          <p className="text-[11px] text-slate-400">Son dönemlerin nakit akışı kıyaslaması</p>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={multiMonth} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <YAxis
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickFormatter={(v: number) => (privacyMode ? '••' : `${Math.round(v / 1000)}k`)}
              />
              <Tooltip
                formatter={(value: number, name: string) => [
                  formatCompactTRY(value, privacyMode),
                  name === 'income' ? 'Gelir' : 'Gider',
                ]}
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '14px',
                  fontSize: '12px',
                  color: '#f8fafc',
                }}
              />
              <Bar dataKey="income" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="expense" fill="#f43f5e" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 5. BUDGET OVERRUN ALERTS */}
      {overBudgets.length > 0 && (
        <section className="rounded-3xl p-4 bg-rose-950/30 border border-rose-500/30 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-rose-300">
            Planı Aşan Sabit Gider Kalemleri
          </h3>
          {overBudgets.map((bp) => (
            <div key={bp.item.id} className="flex items-center justify-between text-xs">
              <span className="text-slate-200">{bp.item.name}</span>
              <span className="text-rose-300 font-bold tabular-nums">
                +{formatTRY(bp.overBudgetTry, privacyMode)} aşım
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
};
