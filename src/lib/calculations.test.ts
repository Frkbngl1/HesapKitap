import { describe, expect, it } from 'vitest';
import {
  computeBudgetProgress,
  computeDailyTrend,
  computeExtraTagSummary,
  computeMonthSummary,
  computeOvertime,
  computePlannedTry,
  computeRunningBalances,
  computeTagBreakdown,
  isSalaryRolloverTag,
  parseMoneyInput,
  propagateBudgetDeleteToFutureMonths,
  propagateBudgetUpsertToFutureMonths,
  resolveBudgetsForMonth,
  SALARY_ROLLOVER_TAG_NAME,
} from './calculations';
import type { BudgetItem, MonthConfig, Tag, Transaction } from '../types/finance';

describe('computeOvertime', () => {
  it('matches December sheet overtime formula exactly (16.5h Sun, 21.5h Sat, 70000 TRY)', () => {
    const res = computeOvertime(16.5, 21.5, 0, 70000);
    expect(res.sundayPay).toBe(9567);
    expect(res.saturdayPay).toBe(10033);
    expect(res.holidayPay).toBe(0);
    expect(res.totalPay).toBe(19600);
  });

  it('matches November sheet overtime formula exactly (27h Sun, 30h Sat, 70000 TRY)', () => {
    const res = computeOvertime(27, 30, 0, 70000);
    expect(res.sundayPay).toBe(15400);
    expect(res.saturdayPay).toBe(14000);
    expect(res.totalPay).toBe(29400);
  });

  it('recalculates dynamically when base salary changes', () => {
    const res = computeOvertime(8, 10, 1, 90000);
    // Sunday: 2 * (90000/30) = 6000
    // Saturday: 10 * 1.5 * (90000/225) = 6000
    // Holiday: 1 * (90000/30) = 3000
    expect(res.sundayPay).toBe(6000);
    expect(res.saturdayPay).toBe(6000);
    expect(res.holidayPay).toBe(3000);
    expect(res.totalPay).toBe(15000);
  });
});

describe('computePlannedTry & computeBudgetProgress', () => {
  const cnyRate = 7.635;

  const budgets: BudgetItem[] = [
    {
      id: 'b_sigorta',
      month: '2026-12',
      name: 'Sigorta',
      tag: 'Sigorta',
      currency: 'CNY',
      unitAmount: 800,
      active: true,
      order: 1,
    },
    {
      id: 'b_alisveris',
      month: '2026-12',
      name: 'Alışveriş',
      tag: 'Alışveriş',
      currency: 'TRY',
      unitAmount: 10000,
      active: true,
      order: 2,
    },
    {
      id: 'b_kira',
      month: '2026-12',
      name: 'Kira',
      tag: 'Kira',
      currency: 'TRY',
      unitAmount: 13000,
      active: true,
      order: 3,
    },
  ];

  it('converts CNY budget items using live rate rounded to nearest TRY', () => {
    expect(computePlannedTry(budgets[0], cnyRate)).toBe(6108);
    expect(computePlannedTry(budgets[1], cnyRate)).toBe(10000);
  });

  it('tracks remaining mandatory budgets without wildcard collisions', () => {
    const txs: Transaction[] = [
      {
        id: 't1',
        date: '2026-12-02',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 6108,
        primaryTag: 'Sigorta',
        extraTags: [],
        note: '',
        createdAt: '2026-12-02T10:00:00Z',
      },
      {
        id: 't2',
        date: '2026-12-05',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 2500,
        primaryTag: 'Alışveriş',
        extraTags: ['Market'],
        note: 'Haftalık market',
        createdAt: '2026-12-05T10:00:00Z',
      },
      {
        id: 't3',
        date: '2026-12-06',
        month: '2026-12',
        type: 'gider',
        wallet: 'Nakit',
        amount: 1500,
        primaryTag: 'Alışveriş',
        extraTags: [],
        note: 'Pazar',
        createdAt: '2026-12-06T10:00:00Z',
      },
    ];

    const progress = computeBudgetProgress(budgets, txs, cnyRate);
    expect(progress[0].status).toBe('paid');
    expect(progress[0].remainingTry).toBe(0);

    expect(progress[1].spentTry).toBe(4000);
    expect(progress[1].remainingTry).toBe(6000);
    expect(progress[1].status).toBe('partial');

    expect(progress[2].remainingTry).toBe(13000);
    expect(progress[2].status).toBe('pending');
  });

  it('never double-counts an unlinked shared-tag expense across multiple Fatura budgets', () => {
    const faturaBudgets: BudgetItem[] = [
      { id: 'b_su', month: '2026-12', name: 'Su Faturası', tag: 'Fatura', currency: 'TRY', unitAmount: 373, active: true, order: 1 },
      { id: 'b_elk', month: '2026-12', name: 'Elektrik Faturası', tag: 'Fatura', currency: 'TRY', unitAmount: 565, active: true, order: 2 },
      { id: 'b_turkcell', month: '2026-12', name: 'Turkcell', tag: 'Fatura', currency: 'TRY', unitAmount: 575, active: true, order: 3 },
    ];
    const txs: Transaction[] = [
      {
        id: 'tx_voda',
        date: '2026-12-15',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 568,
        primaryTag: 'Fatura',
        extraTags: [],
        note: 'Vodafone',
        createdAt: '2026-12-15T10:00:00Z',
      },
      {
        id: 'tx_su',
        date: '2026-12-16',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 373,
        primaryTag: 'Fatura',
        extraTags: [],
        budgetItemId: 'b_su',
        note: 'Su Faturası',
        createdAt: '2026-12-16T10:00:00Z',
      },
    ];
    const progress = computeBudgetProgress(faturaBudgets, txs, 7.64);
    expect(progress[0].spentTry).toBe(373); // Su paid via explicit budgetItemId
    expect(progress[0].remainingTry).toBe(0);
    expect(progress[1].spentTry).toBe(0); // Elektrik MUST stay unpaid (not polluted by Vodafone!)
    expect(progress[1].remainingTry).toBe(565);
    expect(progress[2].spentTry).toBe(0); // Turkcell stays unpaid
    expect(progress[2].remainingTry).toBe(575);
  });

  it('zeroes remaining amount when a budget item is manually marked completed without affecting future months', () => {
    const items: BudgetItem[] = [
      {
        id: 'b_aidat',
        month: '2026-12',
        name: 'Aidat',
        tag: 'Aidat',
        currency: 'TRY',
        unitAmount: 5000,
        active: true,
        completed: true,
        order: 1,
      },
    ];
    const txs: Transaction[] = [
      {
        id: 't_aidat',
        date: '2026-12-04',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 4455.94,
        primaryTag: 'Aidat',
        extraTags: [],
        budgetItemId: 'b_aidat',
        note: 'Aidat',
        createdAt: '2026-12-04T10:00:00Z',
      },
    ];

    const prog = computeBudgetProgress(items, txs, 7.64);
    expect(prog[0].status).toBe('paid');
    expect(prog[0].remainingTry).toBe(0);
    expect(prog[0].percent).toBe(100);

    // Future month projection must reset completed to false
    const nextMonthRes = resolveBudgetsForMonth(items, '2027-01');
    expect(nextMonthRes.items[0].completed).toBe(false);
  });
});

describe('computeMonthSummary (Banka, Nakit, Transfer & Tahmini Kalan)', () => {
  const monthConfig: MonthConfig = {
    month: '2026-12',
    bankOpeningBalance: 44500,
    cashOpeningBalance: 1500,
    sundayHours: 0,
    saturdayHours: 0,
    holidayDays: 0,
  };

  const budgets: BudgetItem[] = [
    {
      id: 'b_kira',
      month: '2026-12',
      name: 'Kira',
      tag: 'Kira',
      currency: 'TRY',
      unitAmount: 13000,
      active: true,
      order: 1,
    },
    {
      id: 'b_aidat',
      month: '2026-12',
      name: 'Aidat',
      tag: 'Aidat',
      currency: 'TRY',
      unitAmount: 5000,
      active: true,
      order: 2,
    },
  ];

  it('handles bank/cash transfers without inflating expense and computes estimatedRemaining accurately', () => {
    const txs: Transaction[] = [
      // Banka -> Nakit transfer (1000 TRY)
      {
        id: 't1',
        date: '2026-12-02',
        month: '2026-12',
        type: 'transfer',
        wallet: 'Banka',
        targetWallet: 'Nakit',
        amount: 1000,
        primaryTag: '',
        extraTags: [],
        note: 'ATM nakit çekim',
        createdAt: '2026-12-02T09:00:00Z',
      },
      // Kira paid from Banka (13000)
      {
        id: 't2',
        date: '2026-12-03',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 13000,
        primaryTag: 'Kira',
        extraTags: [],
        budgetItemId: 'b_kira',
        note: 'Aralık kirası',
        createdAt: '2026-12-03T09:00:00Z',
      },
      // Cash expense (500)
      {
        id: 't3',
        date: '2026-12-04',
        month: '2026-12',
        type: 'gider',
        wallet: 'Nakit',
        amount: 500,
        primaryTag: 'Sigara',
        extraTags: [],
        note: '',
        createdAt: '2026-12-04T09:00:00Z',
      },
      // Income to Banka (10000)
      {
        id: 't4',
        date: '2026-12-10',
        month: '2026-12',
        type: 'gelir',
        wallet: 'Banka',
        amount: 10000,
        primaryTag: 'Mesai',
        extraTags: [],
        note: 'Mesai ödemesi',
        createdAt: '2026-12-10T09:00:00Z',
      },
    ];

    const summary = computeMonthSummary(monthConfig, txs, budgets, 7.64);
    // Bank: 44500 - 1000 - 13000 + 10000 = 40500
    // Cash: 1500 + 1000 - 500 = 2000
    expect(summary.bankBalance).toBe(40500);
    expect(summary.cashBalance).toBe(2000);
    expect(summary.totalBalance).toBe(42500);
    expect(summary.totalExpense).toBe(13500); // transfer NOT counted!
    expect(summary.totalIncome).toBe(10000);
    // Remaining budgets: Kira paid (0) + Aidat unpaid (5000) = 5000
    expect(summary.totalRemainingBudgets).toBe(5000);
    expect(summary.estimatedRemainingTotal).toBe(37500);
    expect(summary.estimatedRemainingBankOnly).toBe(35500);
  });
});

describe('computeTagBreakdown', () => {
  it('aggregates expenses by primary tag sorted descending', () => {
    const tags: Tag[] = [
      { id: '1', name: 'Kira', type: 'gider', color: '#ef4444', icon: 'home', active: true },
      { id: '2', name: 'Alışveriş', type: 'gider', color: '#10b981', icon: 'shopping-bag', active: true },
    ];
    const txs: Transaction[] = [
      {
        id: 't1',
        date: '2026-12-01',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 2000,
        primaryTag: 'Alışveriş',
        extraTags: [],
        note: '',
        createdAt: '2026-12-01T10:00:00Z',
      },
      {
        id: 't2',
        date: '2026-12-02',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 6000,
        primaryTag: 'Kira',
        extraTags: [],
        note: '',
        createdAt: '2026-12-02T10:00:00Z',
      },
    ];
    const breakdown = computeTagBreakdown(txs, tags);
    expect(breakdown).toHaveLength(2);
    expect(breakdown[0].tagName).toBe('Kira');
    expect(breakdown[0].percent).toBe(75);
    expect(breakdown[1].tagName).toBe('Alışveriş');
    expect(breakdown[1].percent).toBe(25);
  });
});

describe('parseMoneyInput', () => {
  it('parses Turkish thousands dots and decimal commas accurately', () => {
    expect(parseMoneyInput('16.000')).toBe(16000);
    expect(parseMoneyInput('1.250.000')).toBe(1250000);
    expect(parseMoneyInput('16.000,50')).toBe(16000.5);
    expect(parseMoneyInput('239,99')).toBe(239.99);
    expect(parseMoneyInput('239.99')).toBe(239.99);
    expect(parseMoneyInput('16000')).toBe(16000);
  });
});

describe('resolveBudgetsForMonth', () => {
  const decBudgets: BudgetItem[] = [
    { id: 'b1', month: '2026-12', name: 'Kira', tag: 'Kira', currency: 'TRY', unitAmount: 13000, active: true, order: 1 },
    { id: 'b2', month: '2026-12', name: 'Eski', tag: 'Eski', currency: 'TRY', unitAmount: 500, active: false, order: 2 },
  ];

  it('automatically projects active fixed expenses to future months', () => {
    const res = resolveBudgetsForMonth(decBudgets, '2027-01');
    expect(res.inheritedFromMonth).toBe('2026-12');
    expect(res.items).toHaveLength(1);
    expect(res.items[0].name).toBe('Kira');
    expect(res.items[0].month).toBe('2027-01');
  });

  it('uses explicit rows when month already has budgets', () => {
    const res = resolveBudgetsForMonth(decBudgets, '2026-12');
    expect(res.inheritedFromMonth).toBeNull();
    expect(res.items).toHaveLength(2);
  });
});

describe('forward-only budget propagation', () => {
  const multiMonthBudgets: BudgetItem[] = [
    { id: 'b_nov_kira', month: '2026-11', name: 'Kira', tag: 'Kira', currency: 'TRY', unitAmount: 13000, active: true, order: 1 },
    { id: 'b_dec_kira', month: '2026-12', name: 'Kira', tag: 'Kira', currency: 'TRY', unitAmount: 13000, active: true, order: 1 },
    { id: 'b_jan_kira', month: '2027-01', name: 'Kira', tag: 'Kira', currency: 'TRY', unitAmount: 13000, active: true, order: 1 },
    { id: 'b_feb_kira', month: '2027-02', name: 'Kira', tag: 'Kira', currency: 'TRY', unitAmount: 13000, active: true, order: 1 },
  ];

  it('updates edited month and all future months while keeping past months untouched', () => {
    const edited: BudgetItem = { ...multiMonthBudgets[1], unitAmount: 18000 };
    const { nextBudgets, upsertedItems } = propagateBudgetUpsertToFutureMonths(
      multiMonthBudgets,
      edited,
      multiMonthBudgets[1]
    );

    expect(upsertedItems).toHaveLength(3); // Dec, Jan, Feb
    expect(nextBudgets.find((b) => b.month === '2026-11')?.unitAmount).toBe(13000); // Past untouched!
    expect(nextBudgets.find((b) => b.month === '2026-12')?.unitAmount).toBe(18000);
    expect(nextBudgets.find((b) => b.month === '2027-01')?.unitAmount).toBe(18000);
    expect(nextBudgets.find((b) => b.month === '2027-02')?.unitAmount).toBe(18000);
  });

  it('adds a new budget item to current and future months only', () => {
    const newItem: BudgetItem = {
      id: 'b_dec_spor',
      month: '2026-12',
      name: 'Spor',
      tag: 'Kişisel',
      currency: 'TRY',
      unitAmount: 1500,
      active: true,
      order: 2,
    };
    const { nextBudgets } = propagateBudgetUpsertToFutureMonths(multiMonthBudgets, newItem);

    expect(nextBudgets.filter((b) => b.month === '2026-11')).toHaveLength(1); // Past untouched!
    expect(nextBudgets.filter((b) => b.month === '2026-12')).toHaveLength(2);
    expect(nextBudgets.filter((b) => b.month === '2027-01')).toHaveLength(2);
    expect(nextBudgets.filter((b) => b.month === '2027-02')).toHaveLength(2);
  });

  it('deletes from current and future months while keeping past months untouched', () => {
    const { nextBudgets, deletedIds } = propagateBudgetDeleteToFutureMonths(
      multiMonthBudgets,
      multiMonthBudgets[1]
    );

    expect(deletedIds).toEqual(['b_dec_kira', 'b_jan_kira', 'b_feb_kira']);
    expect(nextBudgets).toHaveLength(1);
    expect(nextBudgets[0].month).toBe('2026-11');
  });
});

describe('computeRunningBalances', () => {
  it('calculates chronological running balance after each transaction accurately', () => {
    const mc: MonthConfig = {
      month: '2026-12',
      bankOpeningBalance: 10000,
      cashOpeningBalance: 500,
      sundayHours: 0,
      saturdayHours: 0,
      holidayDays: 0,
    };
    const txs: Transaction[] = [
      // intentionally unsorted
      {
        id: 'tx2',
        date: '2026-12-05',
        month: '2026-12',
        type: 'gelir',
        wallet: 'Banka',
        amount: 2000,
        primaryTag: 'Mesai',
        extraTags: [],
        note: '',
        createdAt: '2026-12-05T10:00:00Z',
      },
      {
        id: 'tx1',
        date: '2026-12-02',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 1500,
        primaryTag: 'Alışveriş',
        extraTags: [],
        note: '',
        createdAt: '2026-12-02T10:00:00Z',
      },
      {
        id: 'tx3',
        date: '2026-12-06',
        month: '2026-12',
        type: 'transfer',
        wallet: 'Banka',
        targetWallet: 'Nakit',
        amount: 1000,
        primaryTag: 'Transfer',
        extraTags: [],
        note: '',
        createdAt: '2026-12-06T10:00:00Z',
      },
    ];

    const map = computeRunningBalances(mc, txs);
    expect(map.get('tx1')?.bankAfter).toBe(8500);
    expect(map.get('tx1')?.totalAfter).toBe(9000);

    expect(map.get('tx2')?.bankAfter).toBe(10500);
    expect(map.get('tx2')?.totalAfter).toBe(11000);

    expect(map.get('tx3')?.bankAfter).toBe(9500);
    expect(map.get('tx3')?.cashAfter).toBe(1500);
    expect(map.get('tx3')?.totalAfter).toBe(11000);
  });
});

describe('computeExtraTagSummary', () => {
  it('computes both extra-only and combined totals for person/purpose tags like #Shan', () => {
    const txs: Transaction[] = [
      {
        id: '1',
        date: '2026-12-02',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 10000,
        primaryTag: 'Shan',
        extraTags: [],
        note: 'Aylık',
        createdAt: '2026-12-02T10:00:00Z',
      },
      {
        id: '2',
        date: '2026-12-05',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 2000,
        primaryTag: 'Alışveriş',
        extraTags: ['Shan', 'Market'],
        note: 'Shan alışveriş',
        createdAt: '2026-12-05T10:00:00Z',
      },
      {
        id: '3',
        date: '2026-12-06',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 600,
        primaryTag: 'Fatura',
        extraTags: ['Shan'],
        note: 'Shan fatura',
        createdAt: '2026-12-06T10:00:00Z',
      },
    ];

    const summary = computeExtraTagSummary(txs);
    const shan = summary.find((s) => s.tagName === 'Shan');
    expect(shan?.extraOnlyAmount).toBe(2600);
    expect(shan?.extraOnlyCount).toBe(2);
    expect(shan?.combinedAmount).toBe(12600);
    expect(shan?.combinedCount).toBe(3);

    const market = summary.find((s) => s.tagName === 'Market');
    expect(market?.extraOnlyAmount).toBe(2000);
    expect(market?.combinedAmount).toBe(2000);
  });
});

describe('salary cycle (cross-month dates & Maaş Yeni Ay tag)', () => {
  it('recognizes the dedicated salary rollover tag and handles January dates inside December period', () => {
    expect(isSalaryRolloverTag(SALARY_ROLLOVER_TAG_NAME)).toBe(true);
    expect(isSalaryRolloverTag('Avans')).toBe(false);

    const decConfig: MonthConfig = {
      month: '2026-12',
      bankOpeningBalance: 10000,
      cashOpeningBalance: 0,
      sundayHours: 0,
      saturdayHours: 0,
      holidayDays: 0,
    };
    const txs: Transaction[] = [
      {
        id: 't1',
        date: '2026-12-30',
        month: '2026-12',
        type: 'gider',
        wallet: 'Banka',
        amount: 2000,
        primaryTag: 'Alışveriş',
        extraTags: [],
        note: '',
        createdAt: '2026-12-30T10:00:00Z',
      },
      {
        id: 't2',
        date: '2027-01-01',
        month: '2026-12', // Salary cycle: Jan 1 expense still in December period
        type: 'gider',
        wallet: 'Banka',
        amount: 500,
        primaryTag: 'Sigara',
        extraTags: [],
        note: '1 Ocak harcaması',
        createdAt: '2027-01-01T10:00:00Z',
      },
    ];

    const summary = computeMonthSummary(decConfig, txs, [], 7.64);
    expect(summary.bankBalance).toBe(7500);

    const trend = computeDailyTrend(decConfig, txs, [], 7.64);
    expect(trend).toHaveLength(2);
    expect(trend[1].label).toBe('1 Oca');
    expect(trend[1].totalBalance).toBe(7500);
  });
});
