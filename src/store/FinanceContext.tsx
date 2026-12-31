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
  setSelectedMonth: (month: string) => void;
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
    return cached ?? createDemoDataset();
  });
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());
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
      setDataset(mergeLocalCompletedFlags(remote));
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
          setDataset(mergeLocalCompletedFlags(remote));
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
      const tx: Transaction = {
        ...input,
        id: input.id ?? generateId('tx'),
        month: input.date.slice(0, 7),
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
    [connection, dataset.budgets, showToast, syncWrite]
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
    setSelectedMonth,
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
