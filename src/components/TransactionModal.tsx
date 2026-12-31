import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeftRight, Banknote, Building2, Check, Plus, Trash2, X } from 'lucide-react';
import type { Transaction, TransactionType, WalletType } from '../types/finance';
import { useFinance } from '../store/FinanceContext';
import { getTodayIso, normalizeText, parseMoneyInput } from '../lib/calculations';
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
    monthBudgets,
    saveTransaction,
    deleteTransaction,
    saveTag,
  } = useFinance();

  const editing = draft?.editing;

  const [type, setType] = useState<TransactionType>('gider');
  const [amountStr, setAmountStr] = useState('');
  const [wallet, setWallet] = useState<WalletType>('Banka');
  const [targetWallet, setTargetWallet] = useState<WalletType>('Nakit');
  const [date, setDate] = useState(getTodayIso());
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
      setPrimaryTag(editing.primaryTag);
      setExtraTags(editing.extraTags ?? []);
      setBudgetItemId(editing.budgetItemId ?? '');
      setNote(editing.note ?? '');
    } else {
      const today = getTodayIso();
      const defaultDate = today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`;
      setType(draft?.initialType ?? 'gider');
      setAmountStr(draft?.initialAmount ? String(draft.initialAmount) : '');
      setWallet(draft?.initialWallet ?? dataset.settings.defaultWallet ?? 'Banka');
      setTargetWallet(
        draft?.initialTargetWallet ??
          ((draft?.initialWallet ?? dataset.settings.defaultWallet) === 'Banka' ? 'Nakit' : 'Banka')
      );
      setDate(defaultDate);
      setPrimaryTag(draft?.initialPrimaryTag ?? '');
      setExtraTags([]);
      setBudgetItemId(draft?.initialBudgetItemId ?? '');
      setNote(draft?.initialNote ?? '');
    }
    setExtraTagInput('');
    setShowNewTag(false);
    setNewTagName('');
  }, [open, editing, draft, selectedMonth, dataset.settings.defaultWallet]);

  const availableTags = useMemo(() => {
    return dataset.tags.filter((t) => {
      if (!t.active) return false;
      if (type === 'transfer') return false;
      return t.type === 'ikisi' || t.type === type;
    });
  }, [dataset.tags, type]);

  // Auto-suggest matching fixed budget when primaryTag changes (only if unique match)
  const matchingBudgetsForTag = useMemo(() => {
    if (!primaryTag) return [];
    const norm = normalizeText(primaryTag);
    return monthBudgets.filter((b) => b.active && normalizeText(b.tag) === norm);
  }, [monthBudgets, primaryTag]);

  if (!open) return null;

  const parsedAmount = parseMoneyInput(amountStr);
  const canSubmit = !isNaN(parsedAmount) && parsedAmount > 0 && (type === 'transfer' || primaryTag.trim().length > 0);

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

    await saveTransaction({
      id: editing?.id,
      createdAt: editing?.createdAt,
      date,
      month: date.slice(0, 7),
      type,
      wallet,
      targetWallet: type === 'transfer' ? targetWallet : undefined,
      amount: Math.round(parsedAmount * 100) / 100,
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

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Tarih</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 outline-none"
              />
            </div>
          </div>

          {/* Primary Tag Picker + Inline New Tag Creator */}
          {type !== 'transfer' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-400">Ana Etiket (Kategori)</label>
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
                    </button>
                  );
                })}
              </div>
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

          {/* Extra Tags */}
          {type !== 'transfer' && (
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Ek Etiketler (İsteğe bağlı)
              </label>
              <div className="flex gap-2 mb-2">
                <input
                  type="text"
                  placeholder="Ek etiket yazıp ekle (ör. Trendyol, Market...)"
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
                <div className="flex flex-wrap gap-1.5">
                  {extraTags.map((et) => (
                    <button
                      key={et}
                      type="button"
                      onClick={() => toggleExtraTag(et)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-500/20 hover:text-rose-200 text-slate-200 text-[11px] transition cursor-pointer"
                    >
                      #{et}
                      <X className="w-3 h-3 text-slate-400" />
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
              {editing ? 'Değişiklikleri Kaydet' : 'İşlemi Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
