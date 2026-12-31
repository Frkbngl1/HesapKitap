import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, X } from 'lucide-react';
import type { BudgetItem, CurrencyType } from '../types/finance';
import { useFinance } from '../store/FinanceContext';
import { formatTRY, parseMoneyInput } from '../lib/calculations';

interface BudgetModalProps {
  open: boolean;
  editing?: BudgetItem | null;
  onClose: () => void;
}

export const BudgetModal: React.FC<BudgetModalProps> = ({ open, editing, onClose }) => {
  const { dataset, selectedMonth, monthBudgets, saveBudgetItem, deleteBudgetItem } = useFinance();

  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [currency, setCurrency] = useState<CurrencyType>('TRY');
  const [unitAmountStr, setUnitAmountStr] = useState('');
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setTag(editing.tag);
      setCurrency(editing.currency);
      setUnitAmountStr(String(editing.unitAmount));
      setActive(editing.active);
    } else {
      setName('');
      const firstExpenseTag = dataset.tags.find((t) => t.active && t.type !== 'gelir')?.name ?? 'Alışveriş';
      setTag(firstExpenseTag);
      setCurrency('TRY');
      setUnitAmountStr('');
      setActive(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing]);

  if (!open) return null;

  const parsedUnit = parseMoneyInput(unitAmountStr);
  const validAmount = !isNaN(parsedUnit) && parsedUnit > 0;
  const previewTry =
    currency === 'CNY'
      ? Math.round((validAmount ? parsedUnit : 0) * dataset.settings.cnyTryRate)
      : validAmount
        ? parsedUnit
        : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !validAmount) return;

    await saveBudgetItem({
      id: editing?.id,
      month: editing?.month ?? selectedMonth,
      name: name.trim(),
      tag: tag.trim(),
      currency,
      unitAmount: Math.round(parsedUnit * 100) / 100,
      active,
      order: editing?.order ?? monthBudgets.length + 1,
    });
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h2 className="text-base font-bold text-white">
            {editing ? 'Sabit Gideri Düzenle' : 'Yeni Sabit / Tahmini Gider'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Kalem Adı</label>
            <input
              type="text"
              placeholder="ör. Kira, Sigorta, Elektrik Faturası..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Bağlı Etiket</label>
            <select
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 outline-none"
            >
              {dataset.tags
                .filter((t) => t.active && t.type !== 'gelir')
                .map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name}
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Para Birimi</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl">
                {(['TRY', 'CNY'] as CurrencyType[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrency(c)}
                    className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      currency === c
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {c === 'TRY' ? '₺' : '¥ CNY'}
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Planlanan Tutar ({currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder={currency === 'CNY' ? '800' : '5000'}
                value={unitAmountStr}
                onChange={(e) => setUnitAmountStr(e.target.value.replace(/[^0-9.,]/g, ''))}
                className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white tabular-nums outline-none"
              />
            </div>
          </div>

          {currency === 'CNY' && validAmount && (
            <div className="px-3.5 py-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-xs text-cyan-200 flex items-center justify-between">
              <span>Güncel Kur ({dataset.settings.cnyTryRate.toFixed(2)} ₺):</span>
              <strong className="tabular-nums">{formatTRY(previewTry)}</strong>
            </div>
          )}

          <button
            type="button"
            onClick={() => setActive((v) => !v)}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs transition cursor-pointer ${
              active
                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                : 'bg-slate-950 border-slate-800 text-slate-400'
            }`}
          >
            <span>Tahmini Kalan hesabına dahil et</span>
            <span
              className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                active ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {active ? 'Aktif' : 'Pasif'}
            </span>
          </button>

          <div className="flex items-center gap-2.5 pt-2 pb-safe">
            {editing && (
              <button
                type="button"
                onClick={async () => {
                  await deleteBudgetItem(editing.id);
                  onClose();
                }}
                className="px-4 py-3 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Sil
              </button>
            )}
            <button
              type="submit"
              disabled={!name.trim() || !validAmount}
              className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 font-bold text-sm disabled:opacity-40 cursor-pointer"
            >
              {editing ? 'Güncelle' : 'Sabit Gider Ekle'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
