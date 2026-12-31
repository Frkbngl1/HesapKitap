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
  computeBudgetProgress,
  computeMonthSummary,
  generateId,
  getCurrentMonthKey,
  normalizeText,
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
  deleteBudgetItem: (id: string) => Promise<void>;
  startNextMonthFromCurrent: (targetMonth: string, carryBalances: boolean) => Promise<void>;

  saveTag: (tag: Omit<Tag, 'id'> & { id?: string }) => Promise<Tag>;
  deleteTag: (id: string) => Promise<void>;

  saveMonthConfig: (config: MonthConfig) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;

  toast: ToastMessage | null;
  showToast: (text: string, kind?: ToastMessage['kind']) => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

const PRIVACY_KEY = 'hesapkitap_privacy_v1';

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
      setDataset(remote);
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
          setDataset(remote);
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
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [dataset.transactions, selectedMonth]
  );

  const monthBudgets = useMemo(
    () =>
      dataset.budgets
        .filter((b) => b.month === selectedMonth)
        .sort((a, b) => a.order - b.order),
    [dataset.budgets, selectedMonth]
  );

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

      setDataset((prev) => {
        const exists = prev.transactions.some((t) => t.id === tx.id);
        const transactions = exists
          ? prev.transactions.map((t) => (t.id === tx.id ? tx : t))
          : [tx, ...prev.transactions];
        return { ...prev, transactions };
      });

      showToast(input.id ? 'İşlem güncellendi.' : 'İşlem kaydedildi.');
      await syncWrite(() => sheetsApi.saveTransaction(connection, tx));
    },
    [connection, showToast, syncWrite]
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

      setDataset((prev) => {
        const exists = prev.budgets.some((b) => b.id === item.id);
        const budgets = exists
          ? prev.budgets.map((b) => (b.id === item.id ? item : b))
          : [...prev.budgets, item];
        return { ...prev, budgets };
      });

      showToast(input.id ? 'Sabit gider güncellendi.' : 'Sabit gider eklendi.');
      await syncWrite(() => sheetsApi.saveBudgetItem(connection, item));
    },
    [connection, showToast, syncWrite]
  );

  const deleteBudgetItem = useCallback(
    async (id: string) => {
      setDataset((prev) => ({
        ...prev,
        budgets: prev.budgets.filter((b) => b.id !== id),
      }));
      showToast('Sabit gider silindi.', 'info');
      await syncWrite(() => sheetsApi.deleteBudgetItem(connection, id));
    },
    [connection, showToast, syncWrite]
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

      const tag: Tag = {
        ...input,
        name: trimmedName,
        id: input.id ?? generateId('tag'),
      };

      setDataset((prev) => {
        const exists = prev.tags.some((t) => t.id === tag.id);
        const tags = exists
          ? prev.tags.map((t) => (t.id === tag.id ? tag : t))
          : [...prev.tags, tag];
        return { ...prev, tags };
      });

      showToast(input.id ? 'Etiket güncellendi.' : `"${tag.name}" etiketi eklendi.`);
      await syncWrite(() => sheetsApi.saveTag(connection, tag));
      return tag;
    },
    [connection, dataset.tags, showToast, syncWrite]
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
    deleteBudgetItem,
    startNextMonthFromCurrent,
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
