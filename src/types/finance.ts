export type WalletType = 'Banka' | 'Nakit';
export type TransactionType = 'gider' | 'gelir' | 'transfer';
export type CurrencyType = 'TRY' | 'CNY';
export type TagScope = 'gider' | 'gelir' | 'ikisi';

export interface Tag {
  id: string;
  name: string;
  type: TagScope;
  color: string;
  icon: string;
  active: boolean;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  type: TransactionType;
  wallet: WalletType;
  targetWallet?: WalletType; // only for transfer
  amount: number; // always positive
  primaryTag: string; // main category/tag name
  extraTags: string[]; // optional additional tags
  budgetItemId?: string; // optional explicit link to fixed budget item
  note: string;
  createdAt: string;
}

export interface BudgetItem {
  id: string;
  month: string; // YYYY-MM
  name: string;
  tag: string;
  currency: CurrencyType;
  unitAmount: number;
  active: boolean;
  completed?: boolean; // manually marked as completed for this month even if spent < planned
  order: number;
}

export interface MonthConfig {
  month: string; // YYYY-MM
  bankOpeningBalance: number;
  cashOpeningBalance: number;
  sundayHours: number;
  saturdayHours: number;
  holidayDays: number;
  note?: string;
}

export interface AppSettings {
  baseSalary: number;
  cnyTryRate: number;
  defaultWallet: WalletType;
  sheetUrl?: string;
}

export interface ConnectionConfig {
  scriptUrl: string;
  apiToken: string;
  sheetUrl: string;
  mode: 'sheets' | 'demo';
}

export interface FinanceDataset {
  transactions: Transaction[];
  budgets: BudgetItem[];
  tags: Tag[];
  months: MonthConfig[];
  settings: AppSettings;
}

export interface BudgetProgress {
  item: BudgetItem;
  plannedTry: number;
  spentTry: number;
  remainingTry: number;
  overBudgetTry: number;
  percent: number;
  status: 'pending' | 'partial' | 'paid';
}

export interface MonthSummary {
  month: string;
  bankOpeningBalance: number;
  cashOpeningBalance: number;
  bankBalance: number;
  cashBalance: number;
  totalBalance: number;
  totalIncome: number;
  totalExpense: number;
  netCashFlow: number;
  totalPlannedBudgets: number;
  totalSpentOnBudgets: number;
  totalRemainingBudgets: number;
  estimatedRemainingTotal: number;
  estimatedRemainingBankOnly: number;
  budgetCompletionPercent: number;
}

export interface OvertimeBreakdown {
  sundayPay: number;
  saturdayPay: number;
  holidayPay: number;
  totalPay: number;
}

export interface TagBreakdownItem {
  tagName: string;
  color: string;
  icon: string;
  amount: number;
  count: number;
  percent: number;
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  totalBalance: number;
  estimatedRemaining: number;
  dailyExpense: number;
  dailyIncome: number;
}

export interface MonthlyComparisonPoint {
  month: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}
