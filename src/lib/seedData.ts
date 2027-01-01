import type { BudgetItem, FinanceDataset, MonthConfig, Tag, Transaction } from '../types/finance';
import { getCurrentMonthKey, shiftMonth } from './calculations';

export const DEFAULT_TAGS: Tag[] = [
  { id: 'tag_alisveris', name: 'Alışveriş', type: 'gider', color: '#10b981', icon: 'shopping-bag', active: true },
  { id: 'tag_kira', name: 'Kira', type: 'gider', color: '#ef4444', icon: 'home', active: true },
  { id: 'tag_aidat', name: 'Aidat', type: 'gider', color: '#f97316', icon: 'building', active: true },
  { id: 'tag_sigorta', name: 'Sigorta', type: 'gider', color: '#06b6d4', icon: 'shield', active: true },
  { id: 'tag_faturalar', name: 'Fatura', type: 'gider', color: '#eab308', icon: 'zap', active: true },
  { id: 'tag_yol', name: 'Ulaşım', type: 'gider', color: '#3b82f6', icon: 'bus', active: true },
  { id: 'tag_aile', name: 'Aile / Destek', type: 'ikisi', color: '#ec4899', icon: 'heart', active: true },
  { id: 'tag_siparis', name: 'Yemek & Sipariş', type: 'gider', color: '#f59e0b', icon: 'utensils', active: true },
  { id: 'tag_abonelik', name: 'Abonelik', type: 'gider', color: '#a855f7', icon: 'tv', active: true },
  { id: 'tag_saglik', name: 'Sağlık & Eczane', type: 'gider', color: '#14b8a6', icon: 'pill', active: true },
  { id: 'tag_hediye', name: 'Hediye & Sosyal', type: 'gider', color: '#d946ef', icon: 'gift', active: true },
  { id: 'tag_kisisel', name: 'Kişisel', type: 'gider', color: '#78716c', icon: 'coffee', active: true },
  { id: 'tag_mesai', name: 'Mesai', type: 'gelir', color: '#22c55e', icon: 'briefcase', active: true },
  { id: 'tag_maas_yeni_ay', name: 'Maaş (Yeni Ay)', type: 'gelir', color: '#10b981', icon: 'sparkles', active: true },
  { id: 'tag_avans', name: 'Avans', type: 'gelir', color: '#0ea5e9', icon: 'wallet', active: true },
  { id: 'tag_iade', name: 'İade / Geri Ödeme', type: 'gelir', color: '#84cc16', icon: 'trending-up', active: true },
];

export function createTemplateBudgetsForMonth(month: string): BudgetItem[] {
  const rows: Array<Omit<BudgetItem, 'id' | 'month' | 'active' | 'order'>> = [
    { name: 'Kira', tag: 'Kira', currency: 'TRY', unitAmount: 15000 },
    { name: 'Aidat', tag: 'Aidat', currency: 'TRY', unitAmount: 3000 },
    { name: 'Market & Alışveriş', tag: 'Alışveriş', currency: 'TRY', unitAmount: 8000 },
    { name: 'Yurt Dışı Sigorta (CNY)', tag: 'Sigorta', currency: 'CNY', unitAmount: 500 },
    { name: 'Ulaşım', tag: 'Ulaşım', currency: 'TRY', unitAmount: 2000 },
    { name: 'Elektrik Faturası', tag: 'Fatura', currency: 'TRY', unitAmount: 650 },
    { name: 'Su Faturası', tag: 'Fatura', currency: 'TRY', unitAmount: 350 },
    { name: 'İnternet Faturası', tag: 'Fatura', currency: 'TRY', unitAmount: 600 },
    { name: 'Telefon Faturası', tag: 'Fatura', currency: 'TRY', unitAmount: 450 },
    { name: 'Dijital Abonelikler', tag: 'Abonelik', currency: 'TRY', unitAmount: 300 },
  ];

  return rows.map((r, idx) => ({
    ...r,
    id: `bud_${month}_${idx + 1}`,
    month,
    active: true,
    order: idx + 1,
  }));
}

export function createDemoDataset(): FinanceDataset {
  const currentMonth = getCurrentMonthKey();
  const prevMonth = shiftMonth(currentMonth, -1);
  const prev2Month = shiftMonth(currentMonth, -2);

  const currentBudgets = createTemplateBudgetsForMonth(currentMonth);
  const findBudgetId = (name: string) =>
    currentBudgets.find((b) => b.name === name)?.id;

  const months: MonthConfig[] = [
    {
      month: prev2Month,
      bankOpeningBalance: 32000,
      cashOpeningBalance: 1200,
      sundayHours: 8,
      saturdayHours: 16,
      holidayDays: 0,
    },
    {
      month: prevMonth,
      bankOpeningBalance: 35000,
      cashOpeningBalance: 900,
      sundayHours: 12,
      saturdayHours: 20,
      holidayDays: 0,
    },
    {
      month: currentMonth,
      bankOpeningBalance: 38000,
      cashOpeningBalance: 1500,
      sundayHours: 8,
      saturdayHours: 12,
      holidayDays: 0,
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'demo_p2_1',
      date: `${prev2Month}-10`,
      month: prev2Month,
      type: 'gider',
      wallet: 'Banka',
      amount: 31500,
      primaryTag: 'Kira',
      extraTags: [],
      note: 'Örnek dönem gider özeti',
      createdAt: `${prev2Month}-10T10:00:00Z`,
    },
    {
      id: 'demo_p2_2',
      date: `${prev2Month}-15`,
      month: prev2Month,
      type: 'gelir',
      wallet: 'Banka',
      amount: 36000,
      primaryTag: 'Mesai',
      extraTags: [],
      note: 'Örnek dönem gelir özeti',
      createdAt: `${prev2Month}-15T10:00:00Z`,
    },
    {
      id: 'demo_p1_1',
      date: `${prevMonth}-10`,
      month: prevMonth,
      type: 'gider',
      wallet: 'Banka',
      amount: 34200,
      primaryTag: 'Alışveriş',
      extraTags: [],
      note: 'Geçen ay gider özeti (Demo)',
      createdAt: `${prevMonth}-10T10:00:00Z`,
    },
    {
      id: 'demo_p1_2',
      date: `${prevMonth}-15`,
      month: prevMonth,
      type: 'gelir',
      wallet: 'Banka',
      amount: 39500,
      primaryTag: 'Mesai',
      extraTags: [],
      note: 'Geçen ay gelir özeti (Demo)',
      createdAt: `${prevMonth}-15T10:00:00Z`,
    },
    {
      id: 'demo_c1',
      date: `${currentMonth}-02`,
      month: currentMonth,
      type: 'gider',
      wallet: 'Banka',
      amount: 15000,
      primaryTag: 'Kira',
      extraTags: [],
      budgetItemId: findBudgetId('Kira'),
      note: 'Aylık kira ödemesi',
      createdAt: `${currentMonth}-02T09:10:00Z`,
    },
    {
      id: 'demo_c2',
      date: `${currentMonth}-03`,
      month: currentMonth,
      type: 'transfer',
      wallet: 'Banka',
      targetWallet: 'Nakit',
      amount: 1500,
      primaryTag: 'Transfer',
      extraTags: [],
      note: 'ATM nakit çekimi',
      createdAt: `${currentMonth}-03T12:00:00Z`,
    },
    {
      id: 'demo_c3',
      date: `${currentMonth}-05`,
      month: currentMonth,
      type: 'gider',
      wallet: 'Banka',
      amount: 2450,
      primaryTag: 'Alışveriş',
      extraTags: ['Market'],
      budgetItemId: findBudgetId('Market & Alışveriş'),
      note: 'Haftalık market alışverişi',
      createdAt: `${currentMonth}-05T17:30:00Z`,
    },
    {
      id: 'demo_c4',
      date: `${currentMonth}-07`,
      month: currentMonth,
      type: 'gider',
      wallet: 'Nakit',
      amount: 420,
      primaryTag: 'Yemek & Sipariş',
      extraTags: [],
      note: 'Öğle yemeği',
      createdAt: `${currentMonth}-07T13:15:00Z`,
    },
    {
      id: 'demo_c5',
      date: `${currentMonth}-10`,
      month: currentMonth,
      type: 'gelir',
      wallet: 'Banka',
      amount: 9800,
      primaryTag: 'Mesai',
      extraTags: [],
      note: 'Aylık mesai ödemesi',
      createdAt: `${currentMonth}-10T10:00:00Z`,
    },
    {
      id: 'demo_c6',
      date: `${currentMonth}-12`,
      month: currentMonth,
      type: 'gider',
      wallet: 'Banka',
      amount: 600,
      primaryTag: 'Fatura',
      extraTags: ['İnternet'],
      budgetItemId: findBudgetId('İnternet Faturası'),
      note: 'Ev internet faturası',
      createdAt: `${currentMonth}-12T14:00:00Z`,
    },
  ];

  return {
    transactions,
    budgets: currentBudgets,
    tags: DEFAULT_TAGS,
    months,
    settings: {
      baseSalary: 50000,
      cnyTryRate: 7.64,
      defaultWallet: 'Banka',
      sheetUrl: '',
    },
  };
}
