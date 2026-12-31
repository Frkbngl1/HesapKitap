import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Plus,
  RefreshCcw,
  RotateCcw,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { BudgetItem } from '../types/finance';
import { formatMonthLabel, formatTRY, shiftMonth } from '../lib/calculations';
import type { TransactionDraft } from '../components/TransactionModal';
import { BudgetModal } from '../components/BudgetModal';

interface BudgetsPageProps {
  onOpenTransaction: (draft: TransactionDraft) => void;
}

export const BudgetsPage: React.FC<BudgetsPageProps> = ({ onOpenTransaction }) => {
  const {
    dataset,
    selectedMonth,
    monthBudgets,
    inheritedBudgetsFromMonth,
    monthSummary,
    budgetProgress,
    privacyMode,
    saveBudgetItem,
    toggleBudgetCompleted,
    startNextMonthFromCurrent,
    materializeCurrentMonthBudgets,
  } = useFinance();

  const inactiveBudgets = monthBudgets.filter((b) => !b.active);

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetItem | null>(null);
  const [showCopyConfirm, setShowCopyConfirm] = useState(false);
  const [carryBalances, setCarryBalances] = useState(true);

  const nextMonth = shiftMonth(selectedMonth, 1);

  const filtered = budgetProgress.filter((bp) => {
    if (statusFilter === 'pending') return bp.remainingTry > 0;
    if (statusFilter === 'paid') return bp.remainingTry <= 0;
    return true;
  });

  const handleOpenNew = () => {
    setEditingBudget(null);
    setModalOpen(true);
  };

  const handleEdit = (item: BudgetItem) => {
    setEditingBudget(item);
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* Inherited Recurring Budgets Banner (Future Months) */}
      {inheritedBudgetsFromMonth && (
        <section className="rounded-2xl p-3.5 bg-indigo-500/10 border border-indigo-400/30 space-y-2.5">
          <p className="text-xs text-indigo-100 leading-relaxed">
            <strong className="text-indigo-200">{formatMonthLabel(inheritedBudgetsFromMonth)}</strong>{' '}
            ayındaki sabit giderleriniz bu aya otomatik yansıtıldı. Herhangi bir işlem veya değişiklik
            yaptığınızda bu ay için bağımsız kaydedilir.
          </p>
          <button
            type="button"
            onClick={() => void materializeCurrentMonthBudgets(true)}
            className="w-full py-2 px-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold transition cursor-pointer"
          >
            {formatMonthLabel(inheritedBudgetsFromMonth)} Kalan Bakiyesini Devret ve Ayı Kaydet
          </button>
        </section>
      )}

      {/* Top Summary Banner */}
      <section className="rounded-3xl p-5 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/60 border border-slate-800 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs text-slate-400">Kalan Mecburi Ödemeler</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-amber-300 tabular-nums mt-0.5">
              {formatTRY(monthSummary.totalRemainingBudgets, privacyMode)}
            </p>
          </div>
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-200 font-medium tabular-nums">
            1 CNY = {dataset.settings.cnyTryRate.toFixed(2)} ₺
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-2xl bg-slate-950/70 px-3 py-2 border border-white/5">
            <span className="text-slate-400 block text-[11px]">Toplam Planlanan</span>
            <span className="font-bold text-slate-100 tabular-nums">
              {formatTRY(monthSummary.totalPlannedBudgets, privacyMode)}
            </span>
          </div>
          <div className="rounded-2xl bg-slate-950/70 px-3 py-2 border border-white/5">
            <span className="text-slate-400 block text-[11px]">Ödenen</span>
            <span className="font-bold text-emerald-300 tabular-nums">
              {formatTRY(
                monthSummary.totalPlannedBudgets - monthSummary.totalRemainingBudgets,
                privacyMode
              )}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleOpenNew}
            className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Sabit Gider Ekle
          </button>
          <button
            type="button"
            onClick={() => setShowCopyConfirm((v) => !v)}
            className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Sonraki Aya Aktar
          </button>
        </div>

        {showCopyConfirm && (
          <div className="p-3.5 rounded-2xl bg-slate-950 border border-indigo-500/30 space-y-3">
            <p className="text-xs text-slate-200">
              Bu ayın sabit gider şablonunu{' '}
              <strong className="text-emerald-300">{formatMonthLabel(nextMonth)}</strong> ayına
              kopyalamak istiyor musunuz?
            </p>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={carryBalances}
                onChange={(e) => setCarryBalances(e.target.checked)}
                className="accent-emerald-500"
              />
              Güncel Banka ve Nakit bakiyelerini başlangıç olarak devret
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await startNextMonthFromCurrent(nextMonth, carryBalances);
                  setShowCopyConfirm(false);
                }}
                className="flex-1 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold cursor-pointer"
              >
                {formatMonthLabel(nextMonth)} Ayını Başlat
              </button>
              <button
                type="button"
                onClick={() => setShowCopyConfirm(false)}
                className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
              >
                Vazgeç
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5">
        {(
          [
            { id: 'all', label: `Tümü (${budgetProgress.length})` },
            {
              id: 'pending',
              label: `Bekleyen (${budgetProgress.filter((b) => b.remainingTry > 0).length})`,
            },
            {
              id: 'paid',
              label: `Ödenen (${budgetProgress.filter((b) => b.remainingTry <= 0).length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              statusFilter === tab.id
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Budget List */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl p-8 bg-slate-900/70 border border-slate-800 text-center space-y-2">
          <RefreshCcw className="w-6 h-6 text-slate-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-200">Bu görünümde sabit gider yok</p>
          <p className="text-xs text-slate-400">
            Yeni bir sabit gider ekleyebilir veya önceki aydan şablon kopyalayabilirsiniz.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((bp) => {
            const isPaid = bp.status === 'paid';
            const isOver = bp.overBudgetTry > 0;

            return (
              <div
                key={bp.item.id}
                className={`rounded-2xl p-4 border transition ${
                  isPaid
                    ? 'bg-slate-900/60 border-emerald-500/20'
                    : 'bg-slate-900/95 border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-white">{bp.item.name}</h3>
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300">
                        {bp.item.tag}
                      </span>
                      {bp.item.currency === 'CNY' && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 font-semibold">
                          {bp.item.unitAmount} CNY
                        </span>
                      )}
                      {isPaid && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                    </div>

                    <div className="flex items-center gap-3 mt-1.5 text-xs tabular-nums">
                      <span className="text-slate-400">
                        Ödenen:{' '}
                        <strong className="text-slate-200">
                          {formatTRY(bp.spentTry, privacyMode)}
                        </strong>
                      </span>
                      <span className="text-slate-500">/</span>
                      <span className="text-slate-400">
                        Plan:{' '}
                        <strong className="text-slate-200">
                          {formatTRY(bp.plannedTry, privacyMode)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isPaid ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void toggleBudgetCompleted(bp.item.id)}
                          title="Bu ay için tamamlandı işaretle"
                          className="p-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 cursor-pointer"
                          aria-label="Tamamlandı işaretle"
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
                          className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold cursor-pointer"
                        >
                          Öde
                        </button>
                      </>
                    ) : (
                      bp.item.completed && (
                        <button
                          type="button"
                          onClick={() => void toggleBudgetCompleted(bp.item.id)}
                          title="Tamamlandı işaretini geri al"
                          className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Geri Al
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => handleEdit(bp.item)}
                      className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 cursor-pointer"
                      aria-label="Düzenle"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-3">
                  <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isOver
                          ? 'bg-rose-400'
                          : isPaid
                            ? 'bg-emerald-400'
                            : 'bg-amber-400'
                      }`}
                      style={{ width: `${bp.percent}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] mt-1.5 tabular-nums">
                    <span className="text-slate-400">%{bp.percent}</span>
                    {isOver ? (
                      <span className="text-rose-300 font-semibold">
                        Bütçe +{formatTRY(bp.overBudgetTry, privacyMode)} aşıldı
                      </span>
                    ) : isPaid ? (
                      <span className="text-emerald-400 font-semibold">
                        {bp.item.completed && bp.spentTry < bp.plannedTry
                          ? 'Tamamlandı (Manuel)'
                          : 'Tamamlandı'}
                      </span>
                    ) : (
                      <span className="text-amber-300 font-semibold">
                        Kalan: {formatTRY(bp.remainingTry, privacyMode)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inactive / Paused Budgets (Never vanish!) */}
      {inactiveBudgets.length > 0 && (
        <section className="space-y-2 pt-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Pasif Kalemler ({inactiveBudgets.length}) — Tahmini Kalan&apos;a dahil değil
            </h3>
          </div>
          <div className="space-y-2">
            {inactiveBudgets.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl p-3.5 bg-slate-900/50 border border-slate-800/80 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-300 truncate">{item.name}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                      Pasif
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    {item.currency === 'CNY'
                      ? `${item.unitAmount} CNY`
                      : formatTRY(item.unitAmount, privacyMode)}{' '}
                    • {item.tag}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void saveBudgetItem({ ...item, active: true })}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold cursor-pointer"
                  >
                    Aktif Et
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEdit(item)}
                    className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    aria-label="Düzenle"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <BudgetModal
        open={modalOpen}
        editing={editingBudget}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
};
