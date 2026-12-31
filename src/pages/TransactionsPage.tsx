import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Filter, Search, X } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { Transaction, TransactionType, WalletType } from '../types/finance';
import { computeRunningBalances, formatDateTurkish, formatTRY, normalizeText } from '../lib/calculations';
import { TagIcon } from '../components/TagIcon';
import type { TransactionDraft } from '../components/TransactionModal';

interface TransactionsPageProps {
  onOpenTransaction: (draft: TransactionDraft) => void;
}

export const TransactionsPage: React.FC<TransactionsPageProps> = ({ onOpenTransaction }) => {
  const { dataset, monthConfig, monthTransactions, privacyMode } = useFinance();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [walletFilter, setWalletFilter] = useState<'all' | WalletType>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');

  const runningBalances = useMemo(
    () => computeRunningBalances(monthConfig, monthTransactions),
    [monthConfig, monthTransactions]
  );

  const tagByName = useMemo(
    () => new Map(dataset.tags.map((t) => [normalizeText(t.name), t])),
    [dataset.tags]
  );

  const usedTags = useMemo(() => {
    const set = new Set<string>();
    for (const tx of monthTransactions) {
      if (tx.primaryTag && tx.type !== 'transfer') set.add(tx.primaryTag);
      for (const et of tx.extraTags ?? []) set.add(et);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'tr'));
  }, [monthTransactions]);

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    return monthTransactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (
        walletFilter !== 'all' &&
        tx.wallet !== walletFilter &&
        tx.targetWallet !== walletFilter
      ) {
        return false;
      }
      if (tagFilter !== 'all') {
        const tf = normalizeText(tagFilter);
        const matchesPrimary = normalizeText(tx.primaryTag) === tf;
        const matchesExtra = (tx.extraTags ?? []).some((et) => normalizeText(et) === tf);
        if (!matchesPrimary && !matchesExtra) return false;
      }
      if (q) {
        const haystack = normalizeText(
          `${tx.primaryTag} ${(tx.extraTags ?? []).join(' ')} ${tx.note} ${tx.wallet} ${tx.amount}`
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [monthTransactions, query, typeFilter, walletFilter, tagFilter]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, Transaction[]>();
    for (const tx of filtered) {
      const list = groups.get(tx.date) ?? [];
      list.push(tx);
      groups.set(tx.date, list);
    }
    return [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const filteredExpense = filtered
    .filter((t) => t.type === 'gider')
    .reduce((s, t) => s + t.amount, 0);
  const filteredIncome = filtered
    .filter((t) => t.type === 'gelir')
    .reduce((s, t) => s + t.amount, 0);

  const hasFilters =
    query !== '' || typeFilter !== 'all' || walletFilter !== 'all' || tagFilter !== 'all';

  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Not, etiket veya tutar ara..."
          className="w-full bg-slate-900/90 border border-slate-800 focus:border-emerald-400 rounded-2xl pl-10 pr-9 py-3 text-sm text-white outline-none transition"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'all', label: 'Tümü' },
              { id: 'gider', label: 'Giderler' },
              { id: 'gelir', label: 'Gelirler' },
              { id: 'transfer', label: 'Transferler' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTypeFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 border transition cursor-pointer ${
                typeFilter === f.id
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              {f.label}
            </button>
          ))}

          <span className="h-4 w-px bg-slate-800 mx-1 shrink-0" />

          {(['all', 'Banka', 'Nakit'] as const).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setWalletFilter(w)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 border transition cursor-pointer ${
                walletFilter === w
                  ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              {w === 'all' ? 'Tüm Cüzdanlar' : w}
            </button>
          ))}
        </div>

        {usedTags.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0 mr-0.5" />
            <button
              type="button"
              onClick={() => setTagFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 cursor-pointer ${
                tagFilter === 'all'
                  ? 'bg-slate-700 text-white'
                  : 'bg-slate-900 text-slate-400 border border-slate-800'
              }`}
            >
              Tüm Etiketler
            </button>
            {usedTags.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTagFilter(tagFilter === t ? 'all' : t)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 cursor-pointer transition ${
                  tagFilter === t
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-500/40'
                    : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filtered Summary Strip */}
      <div className="rounded-2xl px-4 py-2.5 bg-slate-900/70 border border-slate-800/80 flex items-center justify-between text-xs">
        <span className="text-slate-400">
          <strong className="text-slate-200">{filtered.length}</strong> işlem
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setTypeFilter('all');
                setWalletFilter('all');
                setTagFilter('all');
              }}
              className="ml-2 text-emerald-400 underline cursor-pointer"
            >
              Temizle
            </button>
          )}
        </span>
        <div className="flex items-center gap-3 tabular-nums font-semibold">
          <span className="text-emerald-400">+{formatTRY(filteredIncome, privacyMode)}</span>
          <span className="text-rose-300">−{formatTRY(filteredExpense, privacyMode)}</span>
        </div>
      </div>

      {/* Grouped Transaction Cards */}
      {groupedByDate.length === 0 ? (
        <div className="rounded-3xl p-8 bg-slate-900/70 border border-slate-800 text-center space-y-1">
          <p className="text-sm font-semibold text-slate-200">İşlem bulunamadı</p>
          <p className="text-xs text-slate-400">
            {hasFilters
              ? 'Filtreleri temizleyip tekrar deneyin.'
              : 'Sağ alttaki + butonuyla bu aya yeni harcama veya gelir ekleyebilirsiniz.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([date, list]) => {
            const dayNet = list.reduce((sum, tx) => {
              if (tx.type === 'gider') return sum - tx.amount;
              if (tx.type === 'gelir') return sum + tx.amount;
              return sum;
            }, 0);

            return (
              <div key={date} className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-slate-400">
                    {formatDateTurkish(date)}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                    Günlük Net: {dayNet >= 0 ? '+' : ''}
                    {formatTRY(dayNet, privacyMode)}
                  </span>
                </div>

                <div className="rounded-3xl bg-slate-900/90 border border-slate-800/90 divide-y divide-slate-800/70 overflow-hidden">
                  {list.map((tx) => {
                    const tagDef = tagByName.get(normalizeText(tx.primaryTag));
                    const isTransfer = tx.type === 'transfer';
                    const isIncome = tx.type === 'gelir';

                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => onOpenTransaction({ editing: tx })}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-800/40 transition cursor-pointer"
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
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-sm font-semibold text-white">
                                {isTransfer
                                  ? `${tx.wallet} → ${tx.targetWallet ?? 'Nakit'}`
                                  : tx.primaryTag}
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium ${
                                  tx.wallet === 'Banka'
                                    ? 'bg-indigo-500/15 text-indigo-300'
                                    : 'bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {tx.wallet}
                              </span>
                              {(tx.extraTags ?? []).map((et) => (
                                <span
                                  key={et}
                                  className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-300"
                                >
                                  #{et}
                                </span>
                              ))}
                            </div>
                            {tx.note && (
                              <p className="text-xs text-slate-400 truncate mt-0.5">{tx.note}</p>
                            )}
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
                          {(() => {
                            const snap = runningBalances.get(tx.id);
                            if (!snap) return null;
                            const val =
                              walletFilter === 'Banka'
                                ? snap.bankAfter
                                : walletFilter === 'Nakit'
                                  ? snap.cashAfter
                                  : snap.totalAfter;
                            return (
                              <span className="text-[11px] text-slate-400 tabular-nums block mt-0.5">
                                Kalan: {formatTRY(val, privacyMode)}
                              </span>
                            );
                          })()}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
