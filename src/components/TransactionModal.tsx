import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeftRight, Banknote, Building2, Check, Plus, Sparkles, Trash2, X } from 'lucide-react';
import type { Transaction, TransactionType, WalletType } from '../types/finance';
import { useFinance } from '../store/FinanceContext';
import {
  formatMonthLabel,
  formatTRY,
  getTodayIso,
  isSalaryRolloverTag,
  normalizeText,
  parseMoneyInput,
  shiftMonth,
} from '../lib/calculations';
import { TAG_COLOR_OPTIONS, TagIcon } from './TagIcon';

export interface TransactionDraft {
  editing?: Transaction;
  initialType?: TransactionType;
  initialWallet?: WalletType;
  initialTargetWallet?: WalletType;
  initialAmount?: number;
  initialPrimaryTag?: string;
  initialBudgetItemId?: string;
  initialNote?: string;
}

interface TransactionModalProps {
  open: boolean;
  draft?: TransactionDraft | null;
  onClose: () => void;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({ open, draft, onClose }) => {
  const {
    dataset,
    selectedMonth,
    activePeriod,
    monthBudgets,
    monthSummary,
    budgetProgress,
    saveTransaction,
    recordSalaryAndStartNextMonth,
    deleteTransaction,
    saveTag,
  } = useFinance();

  const editing = draft?.editing;

  const [type, setType] = useState<TransactionType>('gider');
  const [amountStr, setAmountStr] = useState('');
  const [wallet, setWallet] = useState<WalletType>('Banka');
  const [targetWallet, setTargetWallet] = useState<WalletType>('Nakit');
  const [date, setDate] = useState(getTodayIso());
  const [periodMonth, setPeriodMonth] = useState(selectedMonth);
  const [primaryTag, setPrimaryTag] = useState('');
  const [extraTags, setExtraTags] = useState<string[]>([]);
  const [extraTagInput, setExtraTagInput] = useState('');
  const [budgetItemId, setBudgetItemId] = useState<string>('');
  const [note, setNote] = useState('');

  // Quick inline new-tag creator
  const [showNewTag, setShowNewTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(TAG_COLOR_OPTIONS[0]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setType(editing.type);
      setAmountStr(String(editing.amount));
      setWallet(editing.wallet);
      setTargetWallet(editing.targetWallet ?? (editing.wallet === 'Banka' ? 'Nakit' : 'Banka'));
      setDate(editing.date);
      setPeriodMonth(editing.month);
      setPrimaryTag(editing.primaryTag);
      setExtraTags(editing.extraTags ?? []);
      setBudgetItemId(editing.budgetItemId ?? '');
      setNote(editing.note ?? '');
    } else {
      const today = getTodayIso();
      // Always default to today's real date when adding to the active salary period (e.g. Jan 1 inside Dec period!)
      const defaultDate =
        selectedMonth === activePeriod || today.startsWith(selectedMonth)
          ? today
          : `${selectedMonth}-01`;
      setType(draft?.initialType ?? 'gider');
      setAmountStr(draft?.initialAmount ? String(draft.initialAmount) : '');
      setWallet(draft?.initialWallet ?? dataset.settings.defaultWallet ?? 'Banka');
      setTargetWallet(
        draft?.initialTargetWallet ??
          ((draft?.initialWallet ?? dataset.settings.defaultWallet) === 'Banka' ? 'Nakit' : 'Banka')
      );
      setDate(defaultDate);
      setPeriodMonth(selectedMonth);
      setPrimaryTag(draft?.initialPrimaryTag ?? '');
      setExtraTags([]);
      setBudgetItemId(draft?.initialBudgetItemId ?? '');
      setNote(draft?.initialNote ?? '');
    }
    setExtraTagInput('');
    setShowNewTag(false);
    setNewTagName('');
  }, [open, editing, draft, selectedMonth, activePeriod, dataset.settings.defaultWallet]);

  // Sort primary tags by real usage frequency so most-used tags appear first
  const availableTags = useMemo(() => {
    if (type === 'transfer') return [];
    const freq = new Map<string, number>();
    for (const tx of dataset.transactions) {
      if (tx.type === type && tx.primaryTag) {
        const k = normalizeText(tx.primaryTag);
        freq.set(k, (freq.get(k) ?? 0) + 1);
      }
    }
    return dataset.tags
      .filter((t) => t.active && (t.type === 'ikisi' || t.type === type))
      .sort((a, b) => {
        const diff = (freq.get(normalizeText(b.name)) ?? 0) - (freq.get(normalizeText(a.name)) ?? 0);
        return diff;
      });
  }, [dataset.tags, dataset.transactions, type]);

  // Active budget tags for visual indicator dot
  const activeBudgetTagSet = useMemo(() => {
    const set = new Set<string>();
    for (const b of monthBudgets) {
      if (b.active && b.tag) set.add(normalizeText(b.tag));
    }
    return set;
  }, [monthBudgets]);

  // Quick-tap extra tag suggestions (people like #Shan/#Yalçın + previously used #Trendyol/#Market/#Mesai...)
  const suggestedExtraTags = useMemo(() => {
    if (type === 'transfer') return [];
    const counts = new Map<string, { label: string; score: number }>();

    const bump = (raw: string, weight: number) => {
      const clean = raw.trim();
      if (!clean) return;
      const key = normalizeText(clean);
      const cur = counts.get(key);
      if (cur) {
        cur.score += weight;
      } else {
        counts.set(key, { label: clean, score: weight });
      }
    };

    // Previously used extra tags
    for (const tx of dataset.transactions) {
      for (const et of tx.extraTags ?? []) {
        bump(et, 3);
      }
    }
    // Person / dual-purpose tags (e.g., Shan, Yalçın) get high priority as quick chips
    for (const t of dataset.tags) {
      if (t.active && t.type === 'ikisi') {
        bump(t.name, 10);
      }
    }
    // Handy everyday secondary tags
    for (const preset of ['Alışveriş', 'Fatura', 'Market', 'Trendyol', 'Mesai']) {
      bump(preset, 1);
    }

    const primaryNorm = normalizeText(primaryTag);
    return [...counts.entries()]
      .filter(([key]) => key !== primaryNorm)
      .sort((a, b) => b[1].score - a[1].score)
      .slice(0, 12)
      .map(([, v]) => v.label);
  }, [dataset.tags, dataset.transactions, primaryTag, type]);

  // Auto-suggest matching fixed budget when primaryTag changes (only if unique match)
  const matchingBudgetsForTag = useMemo(() => {
    if (!primaryTag) return [];
    const norm = normalizeText(primaryTag);
    return monthBudgets.filter((b) => b.active && normalizeText(b.tag) === norm);
  }, [monthBudgets, primaryTag]);

  // Resolve which fixed budget (if any) this expense will deduct from
  const resolvedBudgetProgress = useMemo(() => {
    if (type !== 'gider') return null;
    if (budgetItemId) {
      return budgetProgress.find((bp) => bp.item.id === budgetItemId) ?? null;
    }
    if (matchingBudgetsForTag.length === 1) {
      return budgetProgress.find((bp) => bp.item.id === matchingBudgetsForTag[0].id) ?? null;
    }
    return null;
  }, [type, budgetItemId, matchingBudgetsForTag, budgetProgress]);

  const periodOptions = useMemo(() => {
    const base = new Set<string>([
      shiftMonth(selectedMonth, -1),
      selectedMonth,
      shiftMonth(selectedMonth, 1),
      periodMonth,
    ]);
    return [...base].sort().reverse();
  }, [selectedMonth, periodMonth]);

  if (!open) return null;

  const parsedAmount = parseMoneyInput(amountStr);
  const canSubmit = !isNaN(parsedAmount) && parsedAmount > 0 && (type === 'transfer' || primaryTag.trim().length > 0);
  const isNewSalaryRollover = !editing && type === 'gelir' && isSalaryRolloverTag(primaryTag);
  const rolloverNextMonth = shiftMonth(selectedMonth, 1);

  const handleSelectPrimaryTag = (tagName: string) => {
    if (normalizeText(primaryTag) === normalizeText(tagName)) {
      setPrimaryTag('');
      setBudgetItemId('');
      return;
    }
    setPrimaryTag(tagName);
    const norm = normalizeText(tagName);
    const matches = monthBudgets.filter((b) => b.active && normalizeText(b.tag) === norm);
    if (matches.length === 1) {
      setBudgetItemId(matches[0].id);
    } else if (matches.length === 0) {
      setBudgetItemId('');
    }
  };

  const handleCreateQuickTag = async () => {
    if (!newTagName.trim()) return;
    const created = await saveTag({
      name: newTagName.trim(),
      type: type === 'gelir' ? 'gelir' : 'gider',
      color: newTagColor,
      icon: 'tag',
      active: true,
    });
    setPrimaryTag(created.name);
    setShowNewTag(false);
    setNewTagName('');
  };

  const handleAddExtraTag = () => {
    const clean = extraTagInput.trim();
    if (!clean) return;
    if (!extraTags.some((t) => normalizeText(t) === normalizeText(clean))) {
      setExtraTags([...extraTags, clean]);
    }
    setExtraTagInput('');
  };

  const toggleExtraTag = (name: string) => {
    if (extraTags.includes(name)) {
      setExtraTags(extraTags.filter((t) => t !== name));
    } else {
      setExtraTags([...extraTags, name]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const cleanAmount = Math.round(parsedAmount * 100) / 100;

    if (isNewSalaryRollover) {
      await recordSalaryAndStartNextMonth({
        date,
        targetMonth: rolloverNextMonth,
        type: 'gelir',
        wallet,
        amount: cleanAmount,
        primaryTag: primaryTag.trim(),
        extraTags,
        note: note.trim() || `${formatMonthLabel(rolloverNextMonth)} maaşı`,
      });
      onClose();
      return;
    }

    await saveTransaction({
      id: editing?.id,
      createdAt: editing?.createdAt,
      date,
      month: periodMonth || selectedMonth,
      type,
      wallet,
      targetWallet: type === 'transfer' ? targetWallet : undefined,
      amount: cleanAmount,
      primaryTag: type === 'transfer' ? 'Transfer' : primaryTag.trim(),
      extraTags: type === 'transfer' ? [] : extraTags,
      budgetItemId: type === 'gider' && budgetItemId ? budgetItemId : undefined,
      note: note.trim(),
    });
    onClose();
  };

  const handleDelete = async () => {
    if (!editing) return;
    await deleteTransaction(editing.id);
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-slate-900/95 backdrop-blur border-b border-slate-800">
          <h2 className="text-base font-bold text-white">
            {editing ? 'İşlemi Düzenle' : 'Yeni İşlem Ekle'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* Type Switcher */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-950 rounded-2xl border border-slate-800">
            {(
              [
                { id: 'gider', label: 'Gider', activeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
                { id: 'gelir', label: 'Gelir / İade', activeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
                { id: 'transfer', label: 'Transfer', activeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setType(opt.id);
                  if (opt.id === 'transfer') {
                    setTargetWallet(wallet === 'Banka' ? 'Nakit' : 'Banka');
                  }
                }}
                className={`py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  type === opt.id
                    ? opt.activeClass
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Amount Input */}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Tutar (₺)</label>
            <div className="relative">
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value.replace(/[^0-9.,]/g, ''))}
                autoFocus={!editing}
                className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-400 rounded-2xl px-4 py-3.5 text-2xl font-bold text-white tabular-nums outline-none transition"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-slate-500">
                ₺
              </span>
            </div>
          </div>

          {/* Wallet & Date Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {type === 'transfer' ? (
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Transfer Yönü</label>
                <button
                  type="button"
                  onClick={() => {
                    const nextSource = wallet === 'Banka' ? 'Nakit' : 'Banka';
                    setWallet(nextSource);
                    setTargetWallet(wallet);
                  }}
                  className="w-full flex items-center justify-between bg-slate-950 border border-cyan-500/40 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-cyan-200 cursor-pointer hover:bg-slate-900 transition"
                >
                  <span className="flex items-center gap-1.5">
                    {wallet === 'Banka' ? <Building2 className="w-4 h-4" /> : <Banknote className="w-4 h-4" />}
                    {wallet}
                  </span>
                  <ArrowLeftRight className="w-4 h-4 text-cyan-400" />
                  <span className="flex items-center gap-1.5">
                    {targetWallet === 'Banka' ? <Building2 className="w-4 h-4" /> : <Banknote className="w-4 h-4" />}
                    {targetWallet}
                  </span>
                </button>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Cüzdan / Hesap</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Banka', 'Nakit'] as WalletType[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setWallet(w)}
                      className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        wallet === w
                          ? w === 'Banka'
                            ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200'
                            : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {w === 'Banka' ? <Building2 className="w-4 h-4" /> : <Banknote className="w-4 h-4" />}
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Tarih</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-2.5 py-2.5 text-xs text-slate-100 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Bütçe Dönemi
                </label>
                <select
                  value={isNewSalaryRollover ? rolloverNextMonth : periodMonth}
                  disabled={isNewSalaryRollover}
                  onChange={(e) => setPeriodMonth(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-2.5 py-2.5 text-xs text-slate-100 outline-none disabled:opacity-70"
                >
                  {periodOptions.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Primary Tag Picker + Inline New Tag Creator */}
          {type !== 'transfer' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-slate-400">Ana Etiket (Kategori)</label>
                  {type === 'gider' && (
                    <span className="text-[10px] text-slate-500 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" />
                      Sabit bütçeli
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewTag((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Yeni Etiket
                </button>
              </div>

              {showNewTag && (
                <div className="p-3 rounded-2xl bg-slate-950 border border-emerald-500/30 space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Etiket adı (ör. Kahve, Spor...)"
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCreateQuickTag()}
                      className="px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition cursor-pointer"
                    >
                      Ekle
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {TAG_COLOR_OPTIONS.slice(0, 10).map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setNewTagColor(col)}
                        className={`w-6 h-6 rounded-full transition cursor-pointer flex items-center justify-center ${
                          newTagColor === col ? 'ring-2 ring-white scale-110' : 'opacity-75'
                        }`}
                        style={{ backgroundColor: col }}
                      >
                        {newTagColor === col && <Check className="w-3.5 h-3.5 text-slate-950" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pr-1">
                {availableTags.map((tag) => {
                  const selected = normalizeText(primaryTag) === normalizeText(tag.name);
                  const hasFixedBudget = type === 'gider' && activeBudgetTagSet.has(normalizeText(tag.name));
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => handleSelectPrimaryTag(tag.name)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                        selected
                          ? 'text-white shadow-sm'
                          : 'bg-slate-950/90 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                      style={
                        selected
                          ? {
                              backgroundColor: `${tag.color}30`,
                              borderColor: tag.color,
                            }
                          : undefined
                      }
                    >
                      <TagIcon name={tag.icon} className="w-3.5 h-3.5" style={{ color: tag.color }} />
                      {tag.name}
                      {hasFixedBudget && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                          title="Sabit bütçe kalemine bağlı"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Live Salary Rollover Preview */}
              {isNewSalaryRollover && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-400/40 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 text-emerald-300 font-bold">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>
                      Yeni Döneme Geçilecek: {formatMonthLabel(rolloverNextMonth)}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-100/90 leading-relaxed">
                    <strong>{formatMonthLabel(selectedMonth)}</strong> kalan bakiyeniz (Banka:{' '}
                    <span className="tabular-nums font-semibold">
                      {formatTRY(monthSummary.bankBalance)}
                    </span>
                    {monthSummary.cashBalance !== 0 && (
                      <>
                        {' '}• Nakit:{' '}
                        <span className="tabular-nums font-semibold">
                          {formatTRY(monthSummary.cashBalance)}
                        </span>
                      </>
                    )}
                    ) yeni aya başlangıç olarak devredilecek ve bu maaş{' '}
                    <strong>{formatMonthLabel(rolloverNextMonth)}</strong> dönemine işlenecek.
                  </p>
                  {!isNaN(parsedAmount) && parsedAmount > 0 && (
                    <div className="pt-1 text-[11px] text-emerald-200 font-semibold tabular-nums">
                      Yeni {wallet} Bakiyesi:{' '}
                      {formatTRY(
                        (wallet === 'Banka' ? monthSummary.bankBalance : monthSummary.cashBalance) +
                          parsedAmount
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Live Budget Impact Pill */}
              {type === 'gider' && primaryTag && (
                <div
                  className={`px-3 py-2 rounded-xl text-[11px] flex items-center justify-between gap-2 border ${
                    resolvedBudgetProgress
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                      : 'bg-slate-950/80 border-slate-800 text-slate-400'
                  }`}
                >
                  {resolvedBudgetProgress ? (
                    <>
                      <span>
                        Sabit bütçeden düşecek: <strong>{resolvedBudgetProgress.item.name}</strong>
                      </span>
                      <span className="tabular-nums font-semibold text-amber-300 shrink-0">
                        Kalan: {formatTRY(resolvedBudgetProgress.remainingTry)}
                      </span>
                    </>
                  ) : (
                    <span>Serbest harcama — doğrudan Tahmini Kalan&apos;dan düşecek.</span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Optional Fixed Budget Linking (for expenses) */}
          {type === 'gider' && monthBudgets.length > 0 && (
            <div>
              <label
                className={`block text-xs font-medium mb-1.5 ${
                  matchingBudgetsForTag.length > 1 && !budgetItemId
                    ? 'text-amber-300'
                    : 'text-slate-400'
                }`}
              >
                {matchingBudgetsForTag.length > 1
                  ? `Hangi "${primaryTag}" sabit giderinden düşülsün?`
                  : 'Sabit Gider Kaleminden Düş (Opsiyonel)'}
              </label>
              <select
                value={budgetItemId}
                onChange={(e) => setBudgetItemId(e.target.value)}
                className={`w-full bg-slate-950 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 outline-none border transition ${
                  matchingBudgetsForTag.length > 1 && !budgetItemId
                    ? 'border-amber-400/70'
                    : 'border-slate-800 focus:border-emerald-400'
                }`}
              >
                <option value="">
                  {matchingBudgetsForTag.length === 1
                    ? `Otomatik eşleş (${matchingBudgetsForTag[0].name})`
                    : matchingBudgetsForTag.length > 1
                      ? 'Seçiniz (Sabit gidere bağlamadan kaydet)'
                      : 'Sabit gidere bağlama (Serbest harcama)'}
                </option>
                {monthBudgets
                  .filter((b) => b.active)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.tag})
                    </option>
                  ))}
              </select>
            </div>
          )}

          {/* Extra Tags (Person / Purpose / Multi-Tag Quick Chips) */}
          {type !== 'transfer' && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-400">
                Ek Etiketler / Kişi & Amaç (ör. #Shan, #Trendyol, #Market)
              </label>

              {/* One-tap suggestion pills */}
              {suggestedExtraTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {suggestedExtraTags.map((suggestion) => {
                    const activeExtra = extraTags.some(
                      (et) => normalizeText(et) === normalizeText(suggestion)
                    );
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          if (activeExtra) {
                            setExtraTags(
                              extraTags.filter(
                                (et) => normalizeText(et) !== normalizeText(suggestion)
                              )
                            );
                          } else {
                            setExtraTags([...extraTags, suggestion]);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                          activeExtra
                            ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        #{suggestion}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Özel ek etiket yazıp ekle..."
                  value={extraTagInput}
                  onChange={(e) => setExtraTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddExtraTag();
                    }
                  }}
                  className="flex-1 bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3 py-2 text-xs text-slate-100 outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddExtraTag}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
                >
                  Ekle
                </button>
              </div>

              {extraTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {extraTags.map((et) => (
                    <button
                      key={et}
                      type="button"
                      onClick={() => toggleExtraTag(et)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/35 hover:bg-rose-500/20 hover:border-rose-500/40 hover:text-rose-200 text-cyan-200 text-[11px] font-medium transition cursor-pointer"
                    >
                      #{et}
                      <X className="w-3 h-3 opacity-75" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Note */}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Not</label>
            <input
              type="text"
              placeholder="Açıklama veya detay ekleyin..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 outline-none"
            />
          </div>

          {/* Submit & Delete */}
          <div className="flex items-center gap-2.5 pt-2 pb-safe">
            {editing && (
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="px-4 py-3 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Sil
              </button>
            )}
            <button
              type="submit"
              disabled={!canSubmit}
              className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-105 transition cursor-pointer"
            >
              {editing
                ? 'Değişiklikleri Kaydet'
                : isNewSalaryRollover
                  ? `Maaşı Kaydet ve ${formatMonthLabel(rolloverNextMonth)} Ayına Geç`
                  : 'İşlemi Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
