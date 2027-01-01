import type {
  BudgetItem,
  BudgetProgress,
  DailyTrendPoint,
  MonthConfig,
  MonthlyComparisonPoint,
  MonthSummary,
  OvertimeBreakdown,
  Tag,
  TagBreakdownItem,
  Transaction,
} from '../types/finance';

export const SALARY_ROLLOVER_TAG_ID = 'tag_maas_yeni_ay';
export const SALARY_ROLLOVER_TAG_NAME = 'Maaş (Yeni Ay)';

export function isSalaryRolloverTag(tagName: string): boolean {
  return normalizeText(tagName) === normalizeText(SALARY_ROLLOVER_TAG_NAME);
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Parses both Turkish ("16.000", "16.000,50", "239,99") and standard ("16000", "239.99") numbers.
 */
export function parseMoneyInput(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return NaN;

  // Both '.' and ',' present -> assume Turkish format (dots = thousands, comma = decimal)
  if (cleaned.includes('.') && cleaned.includes(',')) {
    const normalized = cleaned.replace(/\./g, '').replace(',', '.');
    return parseFloat(normalized);
  }

  // Only ',' present -> decimal comma
  if (cleaned.includes(',')) {
    return parseFloat(cleaned.replace(',', '.'));
  }

  // Only '.' present: if matches thousands grouping like "16.000" or "1.250.000"
  if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    return parseFloat(cleaned.replace(/\./g, ''));
  }

  return parseFloat(cleaned);
}

export function normalizeText(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR');
}

export function computePlannedTry(item: BudgetItem, cnyTryRate: number): number {
  if (item.currency === 'CNY') {
    return Math.round(item.unitAmount * cnyTryRate);
  }
  return round2(item.unitAmount);
}

/**
 * Resolves fixed budgets for a given month.
 * If the target month has no explicit rows yet, automatically projects active
 * fixed expenses from the most recent earlier month so recurring expenses
 * appear every month seamlessly.
 */
export function resolveBudgetsForMonth(
  allBudgets: BudgetItem[],
  targetMonth: string
): { items: BudgetItem[]; inheritedFromMonth: string | null } {
  const explicit = allBudgets
    .filter((b) => b.month === targetMonth)
    .sort((a, b) => a.order - b.order);

  if (explicit.length > 0) {
    return { items: explicit, inheritedFromMonth: null };
  }

  const earlierMonths = [
    ...new Set(
      allBudgets
        .filter((b) => b.active && b.month < targetMonth)
        .map((b) => b.month)
    ),
  ].sort();

  const sourceMonth = earlierMonths[earlierMonths.length - 1];
  if (!sourceMonth) {
    return { items: [], inheritedFromMonth: null };
  }

  const sourceItems = allBudgets
    .filter((b) => b.month === sourceMonth && b.active)
    .sort((a, b) => a.order - b.order);

  const projected: BudgetItem[] = sourceItems.map((b, idx) => ({
    ...b,
    id: `bud_${targetMonth}_${idx + 1}`,
    month: targetMonth,
    completed: false,
    order: idx + 1,
  }));

  return { items: projected, inheritedFromMonth: sourceMonth };
}

/**
 * Applies a budget item add/edit to the target month AND propagates the change
 * forward to all already-materialized future months (> item.month), while
 * leaving all earlier months (< item.month) completely untouched.
 */
export function propagateBudgetUpsertToFutureMonths(
  allBudgets: BudgetItem[],
  item: BudgetItem,
  previousItem?: BudgetItem
): { nextBudgets: BudgetItem[]; upsertedItems: BudgetItem[] } {
  const upsertedItems: BudgetItem[] = [item];
  const existsInTarget = allBudgets.some((b) => b.id === item.id);
  let nextBudgets = existsInTarget
    ? allBudgets.map((b) => (b.id === item.id ? item : b))
    : [...allBudgets, item];

  const futureMonths = [
    ...new Set(nextBudgets.filter((b) => b.month > item.month).map((b) => b.month)),
  ].sort();

  const matchName = normalizeText(previousItem?.name ?? item.name);

  for (const futureMonth of futureMonths) {
    const futureRows = nextBudgets.filter((b) => b.month === futureMonth);
    const matchingFuture = futureRows.find((b) => normalizeText(b.name) === matchName);

    if (matchingFuture) {
      const updatedFuture: BudgetItem = {
        ...matchingFuture,
        name: item.name,
        tag: item.tag,
        currency: item.currency,
        unitAmount: item.unitAmount,
        active: item.active,
      };
      nextBudgets = nextBudgets.map((b) => (b.id === matchingFuture.id ? updatedFuture : b));
      upsertedItems.push(updatedFuture);
    } else {
      const maxOrder = futureRows.reduce((m, b) => Math.max(m, b.order), 0);
      const createdFuture: BudgetItem = {
        ...item,
        id: generateId(`bud_${futureMonth}`),
        month: futureMonth,
        completed: false,
        order: maxOrder + 1,
      };
      nextBudgets = [...nextBudgets, createdFuture];
      upsertedItems.push(createdFuture);
    }
  }

  return { nextBudgets, upsertedItems };
}

/**
 * Deletes a budget item from its month AND removes matching items from all
 * already-materialized future months (> target.month), leaving earlier months untouched.
 */
export function propagateBudgetDeleteToFutureMonths(
  allBudgets: BudgetItem[],
  targetItem: BudgetItem
): { nextBudgets: BudgetItem[]; deletedIds: string[] } {
  const targetName = normalizeText(targetItem.name);
  const deletedIds: string[] = [];

  const nextBudgets = allBudgets.filter((b) => {
    if (b.id === targetItem.id) {
      deletedIds.push(b.id);
      return false;
    }
    if (b.month > targetItem.month && normalizeText(b.name) === targetName) {
      deletedIds.push(b.id);
      return false;
    }
    return true;
  });

  return { nextBudgets, deletedIds };
}

export function computeBudgetProgress(
  budgets: BudgetItem[],
  monthTransactions: Transaction[],
  cnyTryRate: number
): BudgetProgress[] {
  const activeBudgets = budgets
    .filter((b) => b.active)
    .sort((a, b) => a.order - b.order);

  // Count how many active budget items share each tag in this month.
  // If multiple items share a tag (e.g. 6 bills under "Fatura"), unlinked expenses
  // MUST NOT be deducted from all of them — only explicitly linked items (or exact name match in note).
  const tagCounts = new Map<string, number>();
  for (const item of activeBudgets) {
    const nt = normalizeText(item.tag);
    if (nt) tagCounts.set(nt, (tagCounts.get(nt) ?? 0) + 1);
  }

  const expenses = monthTransactions.filter((t) => t.type === 'gider');

  return activeBudgets.map((item) => {
    const plannedTry = computePlannedTry(item, cnyTryRate);
    const normalizedBudgetTag = normalizeText(item.tag);
    const isUniqueTag = normalizedBudgetTag.length > 0 && (tagCounts.get(normalizedBudgetTag) ?? 0) === 1;
    const normalizedBudgetName = normalizeText(item.name);

    const spentTry = round2(
      expenses.reduce((sum, tx) => {
        const directMatch = tx.budgetItemId && tx.budgetItemId === item.id;
        if (directMatch) return sum + tx.amount;

        // Only fall back to tag matching if NO explicit budgetItemId is set on the transaction
        if (tx.budgetItemId) return sum;

        if (isUniqueTag && normalizeText(tx.primaryTag) === normalizedBudgetTag) {
          return sum + tx.amount;
        }

        // For shared tags (e.g. "Fatura"), only match if the transaction note explicitly names this budget item
        if (
          !isUniqueTag &&
          normalizedBudgetTag.length > 0 &&
          normalizeText(tx.primaryTag) === normalizedBudgetTag &&
          normalizedBudgetName.length >= 3 &&
          normalizeText(tx.note).includes(normalizedBudgetName)
        ) {
          return sum + tx.amount;
        }

        return sum;
      }, 0)
    );

    const isManuallyCompleted = item.completed === true;
    const remainingTry = isManuallyCompleted ? 0 : Math.max(0, round2(plannedTry - spentTry));
    const overBudgetTry = Math.max(0, round2(spentTry - plannedTry));
    const percent = isManuallyCompleted
      ? 100
      : plannedTry > 0
        ? Math.min(100, Math.round((spentTry / plannedTry) * 100))
        : spentTry > 0
          ? 100
          : 0;

    let status: BudgetProgress['status'] = 'pending';
    if (isManuallyCompleted || (remainingTry <= 0 && plannedTry > 0)) {
      status = 'paid';
    } else if (spentTry > 0) {
      status = 'partial';
    }

    return {
      item,
      plannedTry,
      spentTry,
      remainingTry,
      overBudgetTry,
      percent,
      status,
    };
  });
}

export function computeMonthSummary(
  monthConfig: MonthConfig,
  monthTransactions: Transaction[],
  budgets: BudgetItem[],
  cnyTryRate: number
): MonthSummary {
  let bankBalance = monthConfig.bankOpeningBalance;
  let cashBalance = monthConfig.cashOpeningBalance;
  let totalIncome = 0;
  let totalExpense = 0;

  for (const tx of monthTransactions) {
    if (tx.type === 'gider') {
      totalExpense += tx.amount;
      if (tx.wallet === 'Banka') {
        bankBalance -= tx.amount;
      } else {
        cashBalance -= tx.amount;
      }
    } else if (tx.type === 'gelir') {
      totalIncome += tx.amount;
      if (tx.wallet === 'Banka') {
        bankBalance += tx.amount;
      } else {
        cashBalance += tx.amount;
      }
    } else if (tx.type === 'transfer') {
      const target = tx.targetWallet ?? (tx.wallet === 'Banka' ? 'Nakit' : 'Banka');
      if (target !== tx.wallet) {
        if (tx.wallet === 'Banka') {
          bankBalance -= tx.amount;
          cashBalance += tx.amount;
        } else {
          cashBalance -= tx.amount;
          bankBalance += tx.amount;
        }
      }
    }
  }

  bankBalance = round2(bankBalance);
  cashBalance = round2(cashBalance);
  totalIncome = round2(totalIncome);
  totalExpense = round2(totalExpense);

  const totalBalance = round2(bankBalance + cashBalance);
  const progress = computeBudgetProgress(budgets, monthTransactions, cnyTryRate);

  const totalPlannedBudgets = round2(
    progress.reduce((sum, p) => sum + p.plannedTry, 0)
  );
  const totalRemainingBudgets = round2(
    progress.reduce((sum, p) => sum + p.remainingTry, 0)
  );
  const totalSpentOnBudgets = round2(
    progress.reduce((sum, p) => sum + Math.min(p.spentTry, p.plannedTry), 0)
  );

  const estimatedRemainingTotal = round2(totalBalance - totalRemainingBudgets);
  const estimatedRemainingBankOnly = round2(bankBalance - totalRemainingBudgets);

  const budgetCompletionPercent =
    totalPlannedBudgets > 0
      ? Math.min(
          100,
          Math.round(
            ((totalPlannedBudgets - totalRemainingBudgets) / totalPlannedBudgets) * 100
          )
        )
      : 100;

  return {
    month: monthConfig.month,
    bankOpeningBalance: monthConfig.bankOpeningBalance,
    cashOpeningBalance: monthConfig.cashOpeningBalance,
    bankBalance,
    cashBalance,
    totalBalance,
    totalIncome,
    totalExpense,
    netCashFlow: round2(totalIncome - totalExpense),
    totalPlannedBudgets,
    totalSpentOnBudgets,
    totalRemainingBudgets,
    estimatedRemainingTotal,
    estimatedRemainingBankOnly,
    budgetCompletionPercent,
  };
}

export function computeOvertime(
  sundayHours: number,
  saturdayHours: number,
  holidayDays: number,
  baseSalary: number
): OvertimeBreakdown {
  const safeSunday = Math.max(0, sundayHours || 0);
  const safeSaturday = Math.max(0, saturdayHours || 0);
  const safeHoliday = Math.max(0, holidayDays || 0);
  const safeSalary = Math.max(0, baseSalary || 0);

  // Matches Google Sheet formulas:
  // Sunday: ROUND(QUOTIENT(P1, 4) * (salary/30) + MOD(P1, 4) * 1.5 * (salary/225), 0)
  const sundayPay = Math.round(
    Math.floor(safeSunday / 4) * (safeSalary / 30) +
      (safeSunday % 4) * 1.5 * (safeSalary / 225)
  );

  // Saturday: ROUND(P2 * 1.5 * (salary/225), 0)
  const saturdayPay = Math.round(safeSaturday * 1.5 * (safeSalary / 225));

  // Public Holiday: ROUND(P3 * salary / 30, 0)
  const holidayPay = Math.round(safeHoliday * (safeSalary / 30));

  return {
    sundayPay,
    saturdayPay,
    holidayPay,
    totalPay: sundayPay + saturdayPay + holidayPay,
  };
}

export function computeTagBreakdown(
  monthTransactions: Transaction[],
  tags: Tag[],
  type: 'gider' | 'gelir' = 'gider'
): TagBreakdownItem[] {
  const filtered = monthTransactions.filter((t) => t.type === type);
  const total = filtered.reduce((sum, tx) => sum + tx.amount, 0);
  if (total <= 0) return [];

  const tagMap = new Map<string, Tag>();
  for (const tag of tags) {
    tagMap.set(normalizeText(tag.name), tag);
  }

  const buckets = new Map<string, { name: string; amount: number; count: number }>();
  for (const tx of filtered) {
    const rawName = tx.primaryTag.trim() || 'Etiketsiz';
    const key = normalizeText(rawName);
    const existing = buckets.get(key);
    if (existing) {
      existing.amount = round2(existing.amount + tx.amount);
      existing.count += 1;
    } else {
      buckets.set(key, { name: rawName, amount: round2(tx.amount), count: 1 });
    }
  }

  const fallbackPalette = [
    '#10b981',
    '#06b6d4',
    '#8b5cf6',
    '#f59e0b',
    '#ef4444',
    '#ec4899',
    '#3b82f6',
    '#84cc16',
  ];

  return [...buckets.values()]
    .sort((a, b) => b.amount - a.amount)
    .map((entry, idx) => {
      const tagDef = tagMap.get(normalizeText(entry.name));
      return {
        tagName: tagDef?.name ?? entry.name,
        color: tagDef?.color ?? fallbackPalette[idx % fallbackPalette.length],
        icon: tagDef?.icon ?? 'tag',
        amount: entry.amount,
        count: entry.count,
        percent: Math.round((entry.amount / total) * 1000) / 10,
      };
    });
}

export interface ExtraTagSummaryItem {
  tagName: string;
  extraOnlyAmount: number;
  extraOnlyCount: number;
  combinedAmount: number; // includes transactions where this name is primaryTag OR in extraTags
  combinedCount: number;
}

/**
 * Aggregates expense totals for every extra tag (#Shan, #Trendyol, #Market, etc.)
 * and also computes combined totals when a person/topic appears as both primary & extra tag.
 */
export function computeExtraTagSummary(monthTransactions: Transaction[]): ExtraTagSummaryItem[] {
  const expenses = monthTransactions.filter((t) => t.type === 'gider');
  const map = new Map<
    string,
    { displayName: string; extraOnlyAmount: number; extraOnlyCount: number }
  >();

  for (const tx of expenses) {
    for (const raw of tx.extraTags ?? []) {
      const clean = raw.trim();
      if (!clean) continue;
      const key = normalizeText(clean);
      const cur = map.get(key);
      if (cur) {
        cur.extraOnlyAmount = round2(cur.extraOnlyAmount + tx.amount);
        cur.extraOnlyCount += 1;
      } else {
        map.set(key, {
          displayName: clean,
          extraOnlyAmount: round2(tx.amount),
          extraOnlyCount: 1,
        });
      }
    }
  }

  const results: ExtraTagSummaryItem[] = [];
  for (const [key, entry] of map.entries()) {
    let combinedAmount = 0;
    let combinedCount = 0;
    for (const tx of expenses) {
      const matchesPrimary = normalizeText(tx.primaryTag) === key;
      const matchesExtra = (tx.extraTags ?? []).some((et) => normalizeText(et) === key);
      if (matchesPrimary || matchesExtra) {
        combinedAmount = round2(combinedAmount + tx.amount);
        combinedCount += 1;
      }
    }
    results.push({
      tagName: entry.displayName,
      extraOnlyAmount: entry.extraOnlyAmount,
      extraOnlyCount: entry.extraOnlyCount,
      combinedAmount,
      combinedCount,
    });
  }

  return results.sort((a, b) => b.combinedAmount - a.combinedAmount);
}

export interface RunningBalanceSnapshot {
  bankAfter: number;
  cashAfter: number;
  totalAfter: number;
  walletAfter: number;
}

/**
 * Consistent chronological comparator (ascending) across UI and balance calculations.
 * Handles imported rows that share the same date/createdAt using numeric row suffix (_r66 < _r67).
 */
export function compareTransactionsAsc(a: Transaction, b: Transaction): number {
  const byDate = a.date.localeCompare(b.date);
  if (byDate !== 0) return byDate;
  const byCreated = a.createdAt.localeCompare(b.createdAt);
  if (byCreated !== 0) return byCreated;
  const rowA = Number((a.id.match(/_r(\d+)$/) ?? [])[1] ?? 0);
  const rowB = Number((b.id.match(/_r(\d+)$/) ?? [])[1] ?? 0);
  if (rowA !== rowB) return rowA - rowB;
  return a.id.localeCompare(b.id);
}

/**
 * Computes the running balance right after each transaction in chronological order.
 */
export function computeRunningBalances(
  monthConfig: MonthConfig,
  monthTransactions: Transaction[]
): Map<string, RunningBalanceSnapshot> {
  const sortedAsc = [...monthTransactions].sort(compareTransactionsAsc);

  let bank = monthConfig.bankOpeningBalance;
  let cash = monthConfig.cashOpeningBalance;
  const map = new Map<string, RunningBalanceSnapshot>();

  for (const tx of sortedAsc) {
    if (tx.type === 'gider') {
      if (tx.wallet === 'Banka') bank -= tx.amount;
      else cash -= tx.amount;
    } else if (tx.type === 'gelir') {
      if (tx.wallet === 'Banka') bank += tx.amount;
      else cash += tx.amount;
    } else if (tx.type === 'transfer') {
      const target = tx.targetWallet ?? (tx.wallet === 'Banka' ? 'Nakit' : 'Banka');
      if (target !== tx.wallet) {
        if (tx.wallet === 'Banka') {
          bank -= tx.amount;
          cash += tx.amount;
        } else {
          cash -= tx.amount;
          bank += tx.amount;
        }
      }
    }

    const bankAfter = round2(bank);
    const cashAfter = round2(cash);
    const totalAfter = round2(bankAfter + cashAfter);
    const walletAfter = tx.wallet === 'Banka' ? bankAfter : cashAfter;

    map.set(tx.id, { bankAfter, cashAfter, totalAfter, walletAfter });
  }

  return map;
}

export function computeDailyTrend(
  monthConfig: MonthConfig,
  monthTransactions: Transaction[],
  budgets: BudgetItem[],
  cnyTryRate: number
): DailyTrendPoint[] {
  const sorted = [...monthTransactions].sort((a, b) =>
    a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
  );

  const uniqueDates = [...new Set(sorted.map((t) => t.date))].sort();
  if (uniqueDates.length === 0) {
    const summary = computeMonthSummary(monthConfig, [], budgets, cnyTryRate);
    return [
      {
        date: `${monthConfig.month}-01`,
        label: 'Başlangıç',
        totalBalance: summary.totalBalance,
        estimatedRemaining: summary.estimatedRemainingTotal,
        dailyExpense: 0,
        dailyIncome: 0,
      },
    ];
  }

  const points: DailyTrendPoint[] = [];
  const cumulative: Transaction[] = [];

  for (const date of uniqueDates) {
    const dayTxs = sorted.filter((t) => t.date === date);
    cumulative.push(...dayTxs);

    const summary = computeMonthSummary(monthConfig, cumulative, budgets, cnyTryRate);
    const dailyExpense = round2(
      dayTxs.filter((t) => t.type === 'gider').reduce((s, t) => s + t.amount, 0)
    );
    const dailyIncome = round2(
      dayTxs.filter((t) => t.type === 'gelir').reduce((s, t) => s + t.amount, 0)
    );

    const [, mPart, dayPart] = date.split('-');
    const isDifferentCalendarMonth = date.slice(0, 7) !== monthConfig.month;
    const mIdx = parseInt(mPart ?? '', 10) - 1;
    const label =
      isDifferentCalendarMonth && mIdx >= 0 && mIdx <= 11
        ? `${parseInt(dayPart ?? date, 10)} ${TURKISH_MONTHS_SHORT[mIdx]}`
        : `${parseInt(dayPart ?? date, 10)}`;

    points.push({
      date,
      label,
      totalBalance: summary.totalBalance,
      estimatedRemaining: summary.estimatedRemainingTotal,
      dailyExpense,
      dailyIncome,
    });
  }

  return points;
}

export function computeMultiMonthComparison(
  months: MonthConfig[],
  allTransactions: Transaction[]
): MonthlyComparisonPoint[] {
  const monthSet = new Set<string>(months.map((m) => m.month));
  for (const tx of allTransactions) {
    if (tx.month) monthSet.add(tx.month);
  }

  const sortedMonths = [...monthSet].sort().slice(-6);

  return sortedMonths.map((month) => {
    const txs = allTransactions.filter((t) => t.month === month);
    const income = round2(
      txs.filter((t) => t.type === 'gelir').reduce((s, t) => s + t.amount, 0)
    );
    const expense = round2(
      txs.filter((t) => t.type === 'gider').reduce((s, t) => s + t.amount, 0)
    );
    return {
      month,
      label: formatMonthShort(month),
      income,
      expense,
      net: round2(income - expense),
    };
  });
}

const TURKISH_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const TURKISH_MONTHS_SHORT = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
];

export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const idx = parseInt(monthStr, 10) - 1;
  if (idx < 0 || idx > 11 || !yearStr) return monthKey;
  return `${TURKISH_MONTHS[idx]} ${yearStr}`;
}

export function formatMonthShort(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const idx = parseInt(monthStr, 10) - 1;
  if (idx < 0 || idx > 11 || !yearStr) return monthKey;
  return `${TURKISH_MONTHS_SHORT[idx]} '${yearStr.slice(-2)}`;
}

export function shiftMonth(monthKey: string, delta: number): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const d = new Date(parseInt(yearStr, 10), parseInt(monthStr, 10) - 1 + delta, 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayIso().slice(0, 7);
}

export function formatTRY(amount: number, masked = false): string {
  if (masked) return '•••••• ₺';
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatCompactTRY(amount: number, masked = false): string {
  if (masked) return '••••';
  return new Intl.NumberFormat('tr-TR', {
    maximumFractionDigits: 0,
  }).format(amount) + ' ₺';
}

export function formatDateTurkish(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  const idx = parseInt(m, 10) - 1;
  if (idx < 0 || idx > 11 || !d) return isoDate;
  return `${parseInt(d, 10)} ${TURKISH_MONTHS[idx]} ${y}`;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
