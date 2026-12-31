import type {
  AppSettings,
  BudgetItem,
  ConnectionConfig,
  FinanceDataset,
  MonthConfig,
  Tag,
  Transaction,
} from '../types/finance';

const CONNECTION_STORAGE_KEY = 'hesapkitap_connection_v1';
const CACHE_STORAGE_KEY = 'hesapkitap_dataset_cache_v1';

export function loadConnectionConfig(): ConnectionConfig {
  try {
    const raw = localStorage.getItem(CONNECTION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ConnectionConfig>;
      return {
        scriptUrl: parsed.scriptUrl ?? '',
        apiToken: parsed.apiToken ?? '',
        sheetUrl: parsed.sheetUrl ?? '',
        mode: parsed.mode === 'sheets' && parsed.scriptUrl ? 'sheets' : 'demo',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    scriptUrl: '',
    apiToken: '',
    sheetUrl: '',
    mode: 'demo',
  };
}

export function saveConnectionConfig(config: ConnectionConfig): void {
  try {
    localStorage.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function loadCachedDataset(): FinanceDataset | null {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as FinanceDataset;
  } catch {
    return null;
  }
}

export function saveCachedDataset(dataset: FinanceDataset): void {
  try {
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(dataset));
  } catch {
    // ignore storage errors
  }
}

export function clearCachedDataset(): void {
  try {
    localStorage.removeItem(CACHE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

interface ApiEnvelope<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

async function callAppsScript<T>(
  config: ConnectionConfig,
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  if (!config.scriptUrl) {
    throw new Error('Google Apps Script Web App URL tanımlı değil.');
  }

  // Use text/plain to keep CORS simple (no OPTIONS preflight — Google Apps Script requirement)
  const response = await fetch(config.scriptUrl.trim(), {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    redirect: 'follow',
    body: JSON.stringify({
      token: config.apiToken.trim(),
      action,
      payload,
    }),
  });

  if (!response.ok) {
    throw new Error(`Sunucu yanıt hatası (${response.status})`);
  }

  const json = (await response.json()) as ApiEnvelope<T>;
  if (!json.ok) {
    throw new Error(json.error || 'Google Sheets işlemi başarısız oldu.');
  }

  return json.data as T;
}

export const sheetsApi = {
  async fetchAll(config: ConnectionConfig): Promise<FinanceDataset> {
    return callAppsScript<FinanceDataset>(config, 'getBootstrap');
  },

  async testConnection(config: ConnectionConfig): Promise<{ sheetName: string; sheetUrl: string }> {
    return callAppsScript<{ sheetName: string; sheetUrl: string }>(config, 'ping');
  },

  async saveTransaction(config: ConnectionConfig, tx: Transaction): Promise<void> {
    await callAppsScript(config, 'saveTransaction', { transaction: tx });
  },

  async deleteTransaction(config: ConnectionConfig, id: string): Promise<void> {
    await callAppsScript(config, 'deleteTransaction', { id });
  },

  async saveBudgetItem(config: ConnectionConfig, budget: BudgetItem): Promise<void> {
    await callAppsScript(config, 'saveBudgetItem', { budget });
  },

  async deleteBudgetItem(config: ConnectionConfig, id: string): Promise<void> {
    await callAppsScript(config, 'deleteBudgetItem', { id });
  },

  async copyBudgetsToMonth(
    config: ConnectionConfig,
    sourceMonth: string,
    targetMonth: string,
    items: BudgetItem[]
  ): Promise<void> {
    await callAppsScript(config, 'copyBudgetsToMonth', {
      sourceMonth,
      targetMonth,
      items,
    });
  },

  async saveTag(config: ConnectionConfig, tag: Tag): Promise<void> {
    await callAppsScript(config, 'saveTag', { tag });
  },

  async deleteTag(config: ConnectionConfig, id: string): Promise<void> {
    await callAppsScript(config, 'deleteTag', { id });
  },

  async saveMonthConfig(config: ConnectionConfig, monthConfig: MonthConfig): Promise<void> {
    await callAppsScript(config, 'saveMonthConfig', { monthConfig });
  },

  async saveSettings(config: ConnectionConfig, settings: Partial<AppSettings>): Promise<void> {
    await callAppsScript(config, 'saveSettings', { settings });
  },
};
