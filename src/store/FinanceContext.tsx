import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AppSettings,
  BudgetItem,
  BudgetProgress,
  ConnectionConfig,
  FinanceDataset,
  MonthConfig,
  MonthSummary,
  Tag,
  Transaction,
} from '../types/finance';
import {
  compareTransactionsAsc,
  computeBudgetProgress,
  computeMonthSummary,
  generateId,
  getCurrentMonthKey,
  normalizeText,
  propagateBudgetDeleteToFutureMonths,
  propagateBudgetUpsertToFutureMonths,
  resolveBudgetsForMonth,
  SALARY_ROLLOVER_TAG_ID,
  SALARY_ROLLOVER_TAG_NAME,
  shiftMonth,
} from '../lib/calculations';
import { createDemoDataset, createTemplateBudgetsForMonth } from '../lib/seedData';
import {
  clearCachedDataset,
  loadCachedDataset,
  loadConnectionConfig,
  saveCachedDataset,
  saveConnectionConfig,
  sheetsApi,
} from '../lib/sheetsApi';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'demo';

interface ToastMessage {
  id: string;
  text: string;
  kind: 'success' | 'error' | 'info';
}

interface FinanceContextValue {
  dataset: FinanceDataset;
  selectedMonth: string;
  activePeriod: string;
  setSelectedMonth: (month: string) => void;
  setActivePeriod: (month: string) => void;
  goPrevMonth: () => void;
  goNextMonth: () => void;

  monthConfig: MonthConfig;
  monthTransactions: Transaction[];
  monthBudgets: BudgetItem[];
  inheritedBudgetsFromMonth: string | null;
  budgetProgress: BudgetProgress[];
  monthSummary: MonthSummary;

  connection: ConnectionConfig;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;

  privacyMode: boolean;
  togglePrivacyMode: () => void;

  refreshFromSheets: () => Promise<void>;
  updateConnection: (next: ConnectionConfig) => Promise<boolean>;
  resetDemoData: () => void;

  saveTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'> & { id?: string; createdAt?: string }) => Promise<void>;
  recordSalaryAndStartNextMonth: (
    tx: Omit<Transaction, 'id' | 'createdAt' | 'month'> & { targetMonth?: string }
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;

  saveBudgetItem: (item: Omit<BudgetItem, 'id'> & { id?: string }) => Promise<void>;
  toggleBudgetCompleted: (id: string) => Promise<void>;
  deleteBudgetItem: (id: string) => Promise<void>;
  startNextMonthFromCurrent: (targetMonth: string, carryBalances: boolean) => Promise<void>;
  materializeCurrentMonthBudgets: (carryBalancesFromSource: boolean) => Promise<void>;

  saveTag: (tag: Omit<Tag, 'id'> & { id?: string }) => Promise<Tag>;
  deleteTag: (id: string) => Promise<void>;

  saveMonthConfig: (config: MonthConfig) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;

  toast: ToastMessage | null;
  showToast: (text: string, kind?: ToastMessage['kind']) => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

const PRIVACY_KEY = 'hesapkitap_privacy_v1';
const COMPLETED_BUDGETS_KEY = 'hesapkitap_completed_budgets_v1';
const ACTIVE_PERIOD_KEY = 'hesapkitap_active_period_v1';

const SALARY_ROLLOVER_TAG_DEF: Tag = {
  id: SALARY_ROLLOVER_TAG_ID,
  name: SALARY_ROLLOVER_TAG_NAME,
  type: 'gelir',
  color: '#10b981',
  icon: 'sparkles',
  active: true,
};

function ensureSalaryRolloverTag(dataset: FinanceDataset): FinanceDataset {
  const hasTag = dataset.tags.some(
    (t) =>
      t.id === SALARY_ROLLOVER_TAG_ID ||
      normalizeText(t.name) === normalizeText(SALARY_ROLLOVER_TAG_NAME)
  );
  if (hasTag) return dataset;
  return {
    ...dataset,
    tags: [...dataset.tags, SALARY_ROLLOVER_TAG_DEF],
  };
}

function loadSavedActivePeriod(dataset: FinanceDataset): string {
  try {
    const saved = localStorage.getItem(ACTIVE_PERIOD_KEY);
    if (saved && /^\d{4}-\d{2}$/.test(saved)) return saved;
  } catch {
    // ignore
  }
  // If no active period saved yet, pick the latest month that has actual data (respecting salary cycle!)
  const monthsWithData = [
    ...new Set([
      ...dataset.transactions.map((t) => t.month),
      ...dataset.months.map((m) => m.month),
    ]),
  ]
    .filter((m) => /^\d{4}-\d{2}$/.test(m))
    .sort();
  if (monthsWithData.length > 0) {
    return monthsWithData[monthsWithData.length - 1];
  }
  return getCurrentMonthKey();
}

function persistActivePeriod(month: string): void {
  try {
    localStorage.setItem(ACTIVE_PERIOD_KEY, month);
  } catch {
    // ignore
  }
}

function loadLocalCompletedMap(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(COMPLETED_BUDGETS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function saveLocalCompletedFlag(id: string, completed: boolean): void {
  try {
    const map = loadLocalCompletedMap();
    if (completed) map[id] = true;
    else delete map[id];
    localStorage.setItem(COMPLETED_BUDGETS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function mergeLocalCompletedFlags(dataset: FinanceDataset): FinanceDataset {
  const localMap = loadLocalCompletedMap();
  if (Object.keys(localMap).length === 0) return dataset;
  return {
    ...dataset,
    budgets: dataset.budgets.map((b) =>
      b.completed !== undefined ? b : localMap[b.id] ? { ...b, completed: true } : b
    ),
  };
}

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [connection, setConnection] = useState<ConnectionConfig>(() => loadConnectionConfig());
  const [dataset, setDataset] = useState<FinanceDataset>(() => {
    const cached = loadCachedDataset();
    return ensureSalaryRolloverTag(cached ?? createDemoDataset());
  });
  const [activePeriod, setActivePeriodState] = useState<string>(() => {
    const cached = loadCachedDataset();
    return loadSavedActivePeriod(cached ?? createDemoDataset());
  });
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const cached = loadCachedDataset();
    return loadSavedActivePeriod(cached ?? createDemoDataset());
  });

  const setActivePeriod = useCallback((month: string) => {
    setActivePeriodState(month);
    persistActivePeriod(month);
  }, []);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    loadConnectionConfig().mode === 'sheets' ? 'idle' : 'demo'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [privacyMode, setPrivacyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PRIVACY_KEY) === '1';
    } catch {
      return false;
    }
  });

  const showToast = useCallback((text: string, kind: ToastMessage['kind'] = 'success') => {
    const id = generateId('toast');
    setToast({ id, text, kind });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3200);
  }, []);

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PRIVACY_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    saveCachedDataset(dataset);
  }, [dataset]);

  const refreshFromSheets = useCallback(async () => {
    if (connection.mode !== 'sheets' || !connection.scriptUrl) {
      setSyncStatus('demo');
      return;
    }
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const remote = await sheetsApi.fetchAll(connection);
      setDataset(ensureSalaryRolloverTag(mergeLocalCompletedFlags(remote)));
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Senkronizasyon hatası';
      setSyncStatus('error');
      setSyncError(message);
      showToast(`Sheets senkronizasyon hatası: ${message}`, 'error');
    }
  }, [connection, showToast]);

  useEffect(() => {
    if (connection.mode === 'sheets' && connection.scriptUrl) {
      void refreshFromSheets();
    }
  }, [connection.mode, connection.scriptUrl, refreshFromSheets]);

  const updateConnection = useCallback(
    async (next: ConnectionConfig): Promise<boolean> => {
      if (next.mode === 'sheets') {
        setSyncStatus('syncing');
        setSyncError(null);
        try {
          const ping = await sheetsApi.testConnection(next);
          const merged: ConnectionConfig = {
            ...next,
            sheetUrl: next.sheetUrl || ping.sheetUrl || '',
          };
          saveConnectionConfig(merged);
          setConnection(merged);
          const remote = await sheetsApi.fetchAll(merged);
          setDataset(ensureSalaryRolloverTag(mergeLocalCompletedFlags(remote)));
          setSyncStatus('synced');
          setLastSyncedAt(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
          showToast(`"${ping.sheetName}" tablosuna bağlanıldı!`, 'success');
          return true;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Bağlantı kurulamadı';
          setSyncStatus('error');
          setSyncError(message);
          showToast(message, 'error');
          return false;
        }
      } else {
        saveConnectionConfig(next);
        setConnection(next);
        setSyncStatus('demo');
        setSyncError(null);
        showToast('Yerel / Demo moda geçildi.', 'info');
        return true;
      }
    },
    [showToast]
  );

  const resetDemoData = useCallback(() => {
    clearCachedDataset();
    const fresh = createDemoDataset();
    setDataset(fresh);
    setSelectedMonth(getCurrentMonthKey());
    showToast('Demo verileri sıfırlandı.', 'info');
  }, [showToast]);

  const monthConfig = useMemo<MonthConfig>(() => {
    const existing = dataset.months.find((m) => m.month === selectedMonth);
    if (existing) return existing;
    return {
      month: selectedMonth,
      bankOpeningBalance: 0,
      cashOpeningBalance: 0,
      sundayHours: 0,
      saturdayHours: 0,
      holidayDays: 0,
    };
  }, [dataset.months, selectedMonth]);

  const monthTransactions = useMemo(
    () =>
      dataset.transactions
        .filter((t) => t.month === selectedMonth)
        .sort((a, b) => compareTransactionsAsc(b, a)),
    [dataset.transactions, selectedMonth]
  );

  const resolvedBudgets = useMemo(
    () => resolveBudgetsForMonth(dataset.budgets, selectedMonth),
    [dataset.budgets, selectedMonth]
  );

  const monthBudgets = resolvedBudgets.items;
  const inheritedBudgetsFromMonth = resolvedBudgets.inheritedFromMonth;

  const budgetProgress = useMemo(
    () => computeBudgetProgress(monthBudgets, monthTransactions, dataset.settings.cnyTryRate),
    [monthBudgets, monthTransactions, dataset.settings.cnyTryRate]
  );

  const monthSummary = useMemo(
    () => computeMonthSummary(monthConfig, monthTransactions, monthBudgets, dataset.settings.cnyTryRate),
    [monthConfig, monthTransactions, monthBudgets, dataset.settings.cnyTryRate]
  );

  const syncWrite = useCallback(
    async (task: () => Promise<void>) => {
      if (connection.mode !== 'sheets' || !connection.scriptUrl) return;
      setSyncStatus('syncing');
      try {
        await task();
        setSyncStatus('synced');
        setSyncError(null);
        setLastSyncedAt(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Sheets yazma hatası';
        setSyncStatus('error');
        setSyncError(message);
        showToast(`Kaydedilemedi: ${message}`, 'error');
      }
    },
    [connection, showToast]
  );

  const saveTransaction = useCallback(
    async (input: Omit<Transaction, 'id' | 'createdAt'> & { id?: string; createdAt?: string }) => {
      const targetMonth = input.month || selectedMonth;
      const tx: Transaction = {
        ...input,
        id: input.id ?? generateId('tx'),
        month: targetMonth,
        createdAt: input.createdAt ?? new Date().toISOString(),
      };

      const txMonthResolved = resolveBudgetsForMonth(dataset.budgets, tx.month);
      const shouldMaterialize =
        tx.type === 'gider' &&
        txMonthResolved.inheritedFromMonth !== null &&
        txMonthResolved.items.length > 0;

      setDataset((prev) => {
        const exists = prev.transactions.some((t) => t.id === tx.id);
        const transactions = exists
          ? prev.transactions.map((t) => (t.id === tx.id ? tx : t))
          : [tx, ...prev.transactions];
        const budgets = shouldMaterialize
          ? [...prev.budgets, ...txMonthResolved.items]
          : prev.budgets;
        return { ...prev, transactions, budgets };
      });

      showToast(input.id ? 'İşlem güncellendi.' : 'İşlem kaydedildi.');
      await syncWrite(async () => {
        if (shouldMaterialize) {
          await sheetsApi.copyBudgetsToMonth(
            connection,
            txMonthResolved.inheritedFromMonth!,
            tx.month,
            txMonthResolved.items
          );
        }
        await sheetsApi.saveTransaction(connection, tx);
      });
    },
    [connection, dataset.budgets, selectedMonth, showToast, syncWrite]
  );

  const recordSalaryAndStartNextMonth = useCallback(
    async (input: Omit<Transaction, 'id' | 'createdAt' | 'month'> & { targetMonth?: string }) => {
      const sourceMonth = selectedMonth;
      const nextMonth = input.targetMonth || shiftMonth(sourceMonth, 1);

      // Carry over exact closing balances of the previous period (before salary)
      const carriedBank = monthSummary.bankBalance;
      const carriedCash = monthSummary.cashBalance;

      const existingNextMonth = dataset.months.find((m) => m.month === nextMonth);
      const nextMonthConfig: MonthConfig = {
        month: nextMonth,
        bankOpeningBalance: carriedBank,
        cashOpeningBalance: carriedCash,
        sundayHours: existingNextMonth?.sundayHours ?? 0,
        saturdayHours: existingNextMonth?.saturdayHours ?? 0,
        holidayDays: existingNextMonth?.holidayDays ?? 0,
        note: `${sourceMonth} döneminden maaş ile devredildi`,
      };

      // Prepare fixed budgets for nextMonth (resetting completed flags!)
      const nextResolved = resolveBudgetsForMonth(dataset.budgets, nextMonth);
      const shouldCopyBudgets =
        nextResolved.inheritedFromMonth !== null && nextResolved.items.length > 0;

      const salaryTx: Transaction = {
        ...input,
        id: generateId('tx'),
        month: nextMonth,
        type: 'gelir',
        primaryTag: SALARY_ROLLOVER_TAG_NAME,
        createdAt: new Date().toISOString(),
      };

      // Ensure the special tag is also persisted to Sheets Etiketler tab
      const salaryTag =
        dataset.tags.find(
          (t) =>
            t.id === SALARY_ROLLOVER_TAG_ID ||
            normalizeText(t.name) === normalizeText(SALARY_ROLLOVER_TAG_NAME)
        ) ?? SALARY_ROLLOVER_TAG_DEF;

      setDataset((prev) => {
        const otherMonths = prev.months.filter((m) => m.month !== nextMonth);
        const budgets = shouldCopyBudgets
          ? [...prev.budgets.filter((b) => b.month !== nextMonth), ...nextResolved.items]
          : prev.budgets;
        return {
          ...prev,
          months: [...otherMonths, nextMonthConfig],
          budgets,
          transactions: [salaryTx, ...prev.transactions],
        };
      });

      setActivePeriod(nextMonth);
      setSelectedMonth(nextMonth);
      showToast(`Maaş kaydedildi! ${nextMonth} dönemi devir bakiyesiyle başlatıldı.`);

      await syncWrite(async () => {
        await sheetsApi.saveTag(connection, salaryTag);
        await sheetsApi.saveMonthConfig(connection, nextMonthConfig);
        if (shouldCopyBudgets) {
          await sheetsApi.copyBudgetsToMonth(
            connection,
            nextResolved.inheritedFromMonth!,
            nextMonth,
            nextResolved.items
          );
        }
        await sheetsApi.saveTransaction(connection, salaryTx);
      });
    },
    [
      connection,
      dataset.budgets,
      dataset.months,
      dataset.tags,
      monthSummary.bankBalance,
      monthSummary.cashBalance,
      selectedMonth,
      setActivePeriod,
      showToast,
      syncWrite,
    ]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      setDataset((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== id),
      }));
      showToast('İşlem silindi.', 'info');
      await syncWrite(() => sheetsApi.deleteTransaction(connection, id));
    },
    [connection, showToast, syncWrite]
  );

  const saveBudgetItem = useCallback(
    async (input: Omit<BudgetItem, 'id'> & { id?: string }) => {
      const item: BudgetItem = {
        ...input,
        id: input.id ?? generateId('bud'),
      };

      const targetResolved = resolveBudgetsForMonth(dataset.budgets, item.month);
      const isInheritedTarget = targetResolved.inheritedFromMonth !== null;

      // Base list before applying this item (if inherited, materialize target month first)
      const baseBudgets = isInheritedTarget
        ? [...dataset.budgets.filter((b) => b.month !== item.month), ...targetResolved.items]
        : dataset.budgets;

      const previousItem = baseBudgets.find((b) => b.id === item.id);
      const { nextBudgets, upsertedItems } = propagateBudgetUpsertToFutureMonths(
        baseBudgets,
        item,
        previousItem
      );

      setDataset((prev) => {
        const prevBase = isInheritedTarget
          ? [...prev.budgets.filter((b) => b.month !== item.month), ...targetResolved.items]
          : prev.budgets;
        const prevItem = prevBase.find((b) => b.id === item.id);
        return {
          ...prev,
          budgets: propagateBudgetUpsertToFutureMonths(prevBase, item, prevItem).nextBudgets,
        };
      });

      const futureCount = upsertedItems.length - 1;
      showToast(
        futureCount > 0
          ? `${input.id ? 'Sabit gider güncellendi' : 'Sabit gider eklendi'} (+${futureCount} sonraki aya yansıtıldı).`
          : input.id
            ? 'Sabit gider güncellendi.'
            : 'Sabit gider eklendi.'
      );

      await syncWrite(async () => {
        if (isInheritedTarget) {
          const targetMonthItems = nextBudgets.filter((b) => b.month === item.month);
          await sheetsApi.copyBudgetsToMonth(
            connection,
            targetResolved.inheritedFromMonth!,
            item.month,
            targetMonthItems
          );
          // Also sync any already-materialized months after item.month
          for (const extra of upsertedItems) {
            if (extra.month > item.month) {
              await sheetsApi.saveBudgetItem(connection, extra);
            }
          }
        } else {
          for (const changed of upsertedItems) {
            await sheetsApi.saveBudgetItem(connection, changed);
          }
        }
      });
    },
    [connection, dataset.budgets, showToast, syncWrite]
  );

  const toggleBudgetCompleted = useCallback(
    async (id: string) => {
      const isInheritedCurrent = inheritedBudgetsFromMonth !== null;
      const baseBudgets = isInheritedCurrent
        ? [...dataset.budgets.filter((b) => b.month !== selectedMonth), ...monthBudgets]
        : dataset.budgets;

      const target = baseBudgets.find((b) => b.id === id);
      if (!target) return;

      const nextCompleted = !target.completed;
      const updatedItem: BudgetItem = { ...target, completed: nextCompleted };
      saveLocalCompletedFlag(updatedItem.id, nextCompleted);

      setDataset((prev) => {
        const prevBase = isInheritedCurrent
          ? [...prev.budgets.filter((b) => b.month !== selectedMonth), ...monthBudgets]
          : prev.budgets;
        return {
          ...prev,
          budgets: prevBase.map((b) => (b.id === id ? updatedItem : b)),
        };
      });

      showToast(
        nextCompleted
          ? `"${target.name}" bu ay için tamamlandı işaretlendi.`
          : `"${target.name}" tekrar bekleyenlere alındı.`,
        nextCompleted ? 'success' : 'info'
      );

      await syncWrite(async () => {
        if (isInheritedCurrent) {
          const monthItems = monthBudgets.map((b) => (b.id === id ? updatedItem : b));
          await sheetsApi.copyBudgetsToMonth(
            connection,
            inheritedBudgetsFromMonth!,
            selectedMonth,
            monthItems
          );
        } else {
          await sheetsApi.saveBudgetItem(connection, updatedItem);
        }
      });
    },
    [
      connection,
      dataset.budgets,
      inheritedBudgetsFromMonth,
      monthBudgets,
      selectedMonth,
      showToast,
      syncWrite,
    ]
  );

  const deleteBudgetItem = useCallback(
    async (id: string) => {
      const isInheritedCurrent = inheritedBudgetsFromMonth !== null;
      const baseBudgets = isInheritedCurrent
        ? [...dataset.budgets.filter((b) => b.month !== selectedMonth), ...monthBudgets]
        : dataset.budgets;

      const targetItem = baseBudgets.find((b) => b.id === id);
      if (!targetItem) return;

      const { nextBudgets, deletedIds } = propagateBudgetDeleteToFutureMonths(
        baseBudgets,
        targetItem
      );

      setDataset((prev) => {
        const prevBase = isInheritedCurrent
          ? [...prev.budgets.filter((b) => b.month !== selectedMonth), ...monthBudgets]
          : prev.budgets;
        return {
          ...prev,
          budgets: propagateBudgetDeleteToFutureMonths(prevBase, targetItem).nextBudgets,
        };
      });

      const futureDeleted = deletedIds.length - 1;
      showToast(
        futureDeleted > 0
          ? `Sabit gider silindi (+${futureDeleted} sonraki aydan kaldırıldı).`
          : 'Sabit gider silindi.',
        'info'
      );

      await syncWrite(async () => {
        if (isInheritedCurrent) {
          const remainingForCurrent = nextBudgets.filter((b) => b.month === selectedMonth);
          await sheetsApi.copyBudgetsToMonth(
            connection,
            inheritedBudgetsFromMonth!,
            selectedMonth,
            remainingForCurrent
          );
          for (const delId of deletedIds) {
            if (delId !== id) {
              await sheetsApi.deleteBudgetItem(connection, delId);
            }
          }
        } else {
          for (const delId of deletedIds) {
            await sheetsApi.deleteBudgetItem(connection, delId);
          }
        }
      });
    },
    [connection, dataset.budgets, inheritedBudgetsFromMonth, monthBudgets, selectedMonth, showToast, syncWrite]
  );

  const materializeCurrentMonthBudgets = useCallback(
    async (carryBalancesFromSource: boolean) => {
      if (!inheritedBudgetsFromMonth) return;
      const sourceMonth = inheritedBudgetsFromMonth;
      const itemsToSave = monthBudgets;

      // Compute closing balances of source month if carrying over
      const sourceConfig: MonthConfig = dataset.months.find((m) => m.month === sourceMonth) ?? {
        month: sourceMonth,
        bankOpeningBalance: 0,
        cashOpeningBalance: 0,
        sundayHours: 0,
        saturdayHours: 0,
        holidayDays: 0,
      };
      const sourceTxs = dataset.transactions.filter((t) => t.month === sourceMonth);
      const sourceBuds = dataset.budgets.filter((b) => b.month === sourceMonth);
      const sourceSummary = computeMonthSummary(
        sourceConfig,
        sourceTxs,
        sourceBuds,
        dataset.settings.cnyTryRate
      );

      const newMonthConfig: MonthConfig = {
        ...monthConfig,
        month: selectedMonth,
        bankOpeningBalance: carryBalancesFromSource
          ? sourceSummary.bankBalance
          : monthConfig.bankOpeningBalance,
        cashOpeningBalance: carryBalancesFromSource
          ? sourceSummary.cashBalance
          : monthConfig.cashOpeningBalance,
      };

      setDataset((prev) => {
        const otherBuds = prev.budgets.filter((b) => b.month !== selectedMonth);
        const otherMonths = prev.months.filter((m) => m.month !== selectedMonth);
        return {
          ...prev,
          budgets: [...otherBuds, ...itemsToSave],
          months: [...otherMonths, newMonthConfig],
        };
      });

      showToast(
        carryBalancesFromSource
          ? `${selectedMonth} ayı sabit giderler ve devir bakiyesiyle kaydedildi!`
          : `${selectedMonth} ayı sabit giderleri kaydedildi!`
      );

      await syncWrite(async () => {
        await sheetsApi.copyBudgetsToMonth(connection, sourceMonth, selectedMonth, itemsToSave);
        await sheetsApi.saveMonthConfig(connection, newMonthConfig);
      });
    },
    [
      connection,
      dataset.budgets,
      dataset.months,
      dataset.settings.cnyTryRate,
      dataset.transactions,
      inheritedBudgetsFromMonth,
      monthBudgets,
      monthConfig,
      selectedMonth,
      showToast,
      syncWrite,
    ]
  );

  const startNextMonthFromCurrent = useCallback(
    async (targetMonth: string, carryBalances: boolean) => {
      const sourceItems =
        monthBudgets.length > 0 ? monthBudgets : createTemplateBudgetsForMonth(selectedMonth);

      const clonedItems: BudgetItem[] = sourceItems.map((b, idx) => ({
        ...b,
        id: generateId(`bud_${targetMonth}_${idx}`),
        month: targetMonth,
        order: idx + 1,
      }));

      const nextMonthConfig: MonthConfig = {
        month: targetMonth,
        bankOpeningBalance: carryBalances ? monthSummary.bankBalance : 0,
        cashOpeningBalance: carryBalances ? monthSummary.cashBalance : 0,
        sundayHours: 0,
        saturdayHours: 0,
        holidayDays: 0,
      };

      setDataset((prev) => {
        const otherBudgets = prev.budgets.filter((b) => b.month !== targetMonth);
        const otherMonths = prev.months.filter((m) => m.month !== targetMonth);
        return {
          ...prev,
          budgets: [...otherBudgets, ...clonedItems],
          months: [...otherMonths, nextMonthConfig],
        };
      });

      setSelectedMonth(targetMonth);
      showToast(`${targetMonth} ayı şablonla hazırlandı!`);

      await syncWrite(async () => {
        await sheetsApi.copyBudgetsToMonth(connection, selectedMonth, targetMonth, clonedItems);
        await sheetsApi.saveMonthConfig(connection, nextMonthConfig);
      });
    },
    [connection, monthBudgets, monthSummary.bankBalance, monthSummary.cashBalance, selectedMonth, showToast, syncWrite]
  );

  const saveTag = useCallback(
    async (input: Omit<Tag, 'id'> & { id?: string }): Promise<Tag> => {
      const trimmedName = input.name.trim();
      const existingByName = !input.id
        ? dataset.tags.find((t) => normalizeText(t.name) === normalizeText(trimmedName))
        : undefined;

      if (existingByName) {
        return existingByName;
      }

      const previousTag = input.id ? dataset.tags.find((t) => t.id === input.id) : undefined;
      const renamed =
        previousTag && normalizeText(previousTag.name) !== normalizeText(trimmedName);

      const tag: Tag = {
        ...input,
        name: trimmedName,
        id: input.id ?? generateId('tag'),
      };

      const changedTxs: Transaction[] = [];
      const changedBudgets: BudgetItem[] = [];

      if (renamed && previousTag) {
        const oldNorm = normalizeText(previousTag.name);
        for (const tx of dataset.transactions) {
          const primaryMatches = normalizeText(tx.primaryTag) === oldNorm;
          const extraMatches = (tx.extraTags ?? []).some((et) => normalizeText(et) === oldNorm);
          if (primaryMatches || extraMatches) {
            changedTxs.push({
              ...tx,
              primaryTag: primaryMatches ? trimmedName : tx.primaryTag,
              extraTags: (tx.extraTags ?? []).map((et) =>
                normalizeText(et) === oldNorm ? trimmedName : et
              ),
            });
          }
        }
        for (const b of dataset.budgets) {
          if (normalizeText(b.tag) === oldNorm) {
            changedBudgets.push({ ...b, tag: trimmedName });
          }
        }
      }

      const changedTxMap = new Map(changedTxs.map((t) => [t.id, t]));
      const changedBudgetMap = new Map(changedBudgets.map((b) => [b.id, b]));

      setDataset((prev) => {
        const exists = prev.tags.some((t) => t.id === tag.id);
        const tags = exists
          ? prev.tags.map((t) => (t.id === tag.id ? tag : t))
          : [...prev.tags, tag];
        const transactions =
          changedTxMap.size > 0
            ? prev.transactions.map((t) => changedTxMap.get(t.id) ?? t)
            : prev.transactions;
        const budgets =
          changedBudgetMap.size > 0
            ? prev.budgets.map((b) => changedBudgetMap.get(b.id) ?? b)
            : prev.budgets;
        return { ...prev, tags, transactions, budgets };
      });

      showToast(
        renamed
          ? `"${previousTag!.name}" → "${tag.name}" güncellendi (${changedTxs.length} işlem taşındı).`
          : input.id
            ? 'Etiket güncellendi.'
            : `"${tag.name}" etiketi eklendi.`
      );

      await syncWrite(async () => {
        await sheetsApi.saveTag(connection, tag);
        for (const tx of changedTxs) {
          await sheetsApi.saveTransaction(connection, tx);
        }
        for (const b of changedBudgets) {
          await sheetsApi.saveBudgetItem(connection, b);
        }
      });
      return tag;
    },
    [connection, dataset.budgets, dataset.tags, dataset.transactions, showToast, syncWrite]
  );

  const deleteTag = useCallback(
    async (id: string) => {
      setDataset((prev) => ({
        ...prev,
        tags: prev.tags.filter((t) => t.id !== id),
      }));
      showToast('Etiket silindi.', 'info');
      await syncWrite(() => sheetsApi.deleteTag(connection, id));
    },
    [connection, showToast, syncWrite]
  );

  const saveMonthConfig = useCallback(
    async (config: MonthConfig) => {
      setDataset((prev) => {
        const exists = prev.months.some((m) => m.month === config.month);
        const months = exists
          ? prev.months.map((m) => (m.month === config.month ? config : m))
          : [...prev.months, config];
        return { ...prev, months };
      });
      showToast('Ay bilgileri kaydedildi.');
      await syncWrite(() => sheetsApi.saveMonthConfig(connection, config));
    },
    [connection, showToast, syncWrite]
  );

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      setDataset((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...partial },
      }));
      showToast('Ayarlar kaydedildi.');
      await syncWrite(() => sheetsApi.saveSettings(connection, partial));
    },
    [connection, showToast, syncWrite]
  );

  const goPrevMonth = useCallback(() => setSelectedMonth((m) => shiftMonth(m, -1)), []);
  const goNextMonth = useCallback(() => setSelectedMonth((m) => shiftMonth(m, 1)), []);

  const value: FinanceContextValue = {
    dataset,
    selectedMonth,
    activePeriod,
    setSelectedMonth,
    setActivePeriod,
    goPrevMonth,
    goNextMonth,
    monthConfig,
    monthTransactions,
    monthBudgets,
    inheritedBudgetsFromMonth,
    budgetProgress,
    monthSummary,
    connection,
    syncStatus,
    lastSyncedAt,
    syncError,
    privacyMode,
    togglePrivacyMode,
    refreshFromSheets,
    updateConnection,
    resetDemoData,
    saveTransaction,
    recordSalaryAndStartNextMonth,
    deleteTransaction,
    saveBudgetItem,
    toggleBudgetCompleted,
    deleteBudgetItem,
    startNextMonthFromCurrent,
    materializeCurrentMonthBudgets,
    saveTag,
    deleteTag,
    saveMonthConfig,
    updateSettings,
    toast,
    showToast,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
