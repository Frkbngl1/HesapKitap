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
import { useFinance } from '../store/FinanceContext';
import {
  computeDailyTrend,
  computeMultiMonthComparison,
  computeTagBreakdown,
  formatCompactTRY,
  formatTRY,
} from '../lib/calculations';
import { TagIcon } from '../components/TagIcon';

export const AnalyticsPage: React.FC = () => {
  const {
    dataset,
    monthConfig,
    monthTransactions,
    monthBudgets,
    budgetProgress,
    privacyMode,
  } = useFinance();

  const [breakdownType, setBreakdownType] = useState<'gider' | 'gelir'>('gider');

  const tagBreakdown = useMemo(
    () => computeTagBreakdown(monthTransactions, dataset.tags, breakdownType),
    [monthTransactions, dataset.tags, breakdownType]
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

  const overBudgets = budgetProgress.filter((b) => b.overBudgetTry > 0);
  const totalBreakdown = tagBreakdown.reduce((s, i) => s + i.amount, 0);

  return (
    <div className="space-y-4">
      {/* 1. CATEGORY / TAG DONUT CHART */}
      <section className="rounded-3xl p-4 sm:p-5 bg-slate-900/90 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Etiket Dağılımı</h2>
            <p className="text-[11px] text-slate-400">
              Toplam: {formatTRY(totalBreakdown, privacyMode)}
            </p>
          </div>
          <div className="flex p-1 bg-slate-950 rounded-xl border border-slate-800">
            {(['gider', 'gelir'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setBreakdownType(t)}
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
              {tagBreakdown.map((item) => (
                <div
                  key={item.tagName}
                  className="flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-xl bg-slate-950/60"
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
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 2. DAILY BALANCE vs ESTIMATED REMAINING TREND */}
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

      {/* 3. MULTI-MONTH INCOME VS EXPENSE */}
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

      {/* 4. BUDGET OVERRUN ALERTS */}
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
