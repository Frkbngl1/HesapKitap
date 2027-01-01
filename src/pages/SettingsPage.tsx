import React, { useEffect, useState } from 'react';
import {
  Calculator,
  Check,
  Cloud,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Tag as TagIconLucide,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useFinance } from '../store/FinanceContext';
import type { Tag, TagScope } from '../types/finance';
import { computeOvertime, formatMonthLabel, formatTRY, parseMoneyInput } from '../lib/calculations';
import { TAG_COLOR_OPTIONS, TAG_ICON_OPTIONS, TagIcon } from '../components/TagIcon';
import type { TransactionDraft } from '../components/TransactionModal';

interface SettingsPageProps {
  onOpenTransaction: (draft: TransactionDraft) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ onOpenTransaction }) => {
  const {
    dataset,
    selectedMonth,
    activePeriod,
    setActivePeriod,
    monthConfig,
    connection,
    syncStatus,
    lastSyncedAt,
    syncError,
    privacyMode,
    saveMonthConfig,
    updateSettings,
    saveTag,
    deleteTag,
    updateConnection,
    refreshFromSheets,
    resetDemoData,
    showToast,
  } = useFinance();

  // Opening Balances for selected month
  const [bankOpenStr, setBankOpenStr] = useState(String(monthConfig.bankOpeningBalance));
  const [cashOpenStr, setCashOpenStr] = useState(String(monthConfig.cashOpeningBalance));

  // Overtime calculator (salary ALWAYS masked by default on open!)
  const [sundayStr, setSundayStr] = useState(String(monthConfig.sundayHours));
  const [saturdayStr, setSaturdayStr] = useState(String(monthConfig.saturdayHours));
  const [holidayStr, setHolidayStr] = useState(String(monthConfig.holidayDays));
  const [showSalaryEditor, setShowSalaryEditor] = useState(false);
  const [salaryInput, setSalaryInput] = useState(String(dataset.settings.baseSalary));

  // Tag Manager
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [tagName, setTagName] = useState('');
  const [tagScope, setTagScope] = useState<TagScope>('gider');
  const [tagColor, setTagColor] = useState(TAG_COLOR_OPTIONS[0]);
  const [tagIcon, setTagIcon] = useState('tag');

  // Google Sheets Connection
  const [scriptUrl, setScriptUrl] = useState(connection.scriptUrl);
  const [apiToken, setApiToken] = useState(connection.apiToken);
  const [sheetUrl, setSheetUrl] = useState(connection.sheetUrl || dataset.settings.sheetUrl || '');
  const [cnyRateStr, setCnyRateStr] = useState(String(dataset.settings.cnyTryRate));
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    setBankOpenStr(String(monthConfig.bankOpeningBalance));
    setCashOpenStr(String(monthConfig.cashOpeningBalance));
    setSundayStr(String(monthConfig.sundayHours));
    setSaturdayStr(String(monthConfig.saturdayHours));
    setHolidayStr(String(monthConfig.holidayDays));
  }, [monthConfig]);

  useEffect(() => {
    setSalaryInput(String(dataset.settings.baseSalary));
    setCnyRateStr(String(dataset.settings.cnyTryRate));
  }, [dataset.settings.baseSalary, dataset.settings.cnyTryRate]);

  const overtime = computeOvertime(
    parseFloat(sundayStr.replace(',', '.')) || 0,
    parseFloat(saturdayStr.replace(',', '.')) || 0,
    parseFloat(holidayStr.replace(',', '.')) || 0,
    dataset.settings.baseSalary
  );

  const handleSaveOpeningBalances = async (e: React.FormEvent) => {
    e.preventDefault();
    const bankVal = parseMoneyInput(bankOpenStr);
    const cashVal = parseMoneyInput(cashOpenStr);
    await saveMonthConfig({
      ...monthConfig,
      month: selectedMonth,
      bankOpeningBalance: isNaN(bankVal) ? 0 : bankVal,
      cashOpeningBalance: isNaN(cashVal) ? 0 : cashVal,
    });
  };

  const handleSaveOvertime = async () => {
    await saveMonthConfig({
      ...monthConfig,
      month: selectedMonth,
      sundayHours: parseFloat(sundayStr.replace(',', '.')) || 0,
      saturdayHours: parseFloat(saturdayStr.replace(',', '.')) || 0,
      holidayDays: parseFloat(holidayStr.replace(',', '.')) || 0,
    });
  };

  const handleSaveSalary = async () => {
    const val = parseMoneyInput(salaryInput);
    if (isNaN(val) || val <= 0) {
      showToast('Geçerli bir maaş tutarı girin.', 'error');
      return;
    }
    await updateSettings({ baseSalary: Math.round(val) });
    // Immediately re-hide salary after saving for privacy!
    setShowSalaryEditor(false);
  };

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagName.trim()) return;
    await saveTag({
      id: editingTag?.id,
      name: tagName.trim(),
      type: tagScope,
      color: tagColor,
      icon: tagIcon,
      active: true,
    });
    setEditingTag(null);
    setTagName('');
    setTagScope('gider');
  };

  const handleConnectSheets = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scriptUrl.trim() || !apiToken.trim()) {
      showToast('Apps Script URL ve API Token alanları zorunludur.', 'error');
      return;
    }
    setConnecting(true);
    await updateConnection({
      scriptUrl: scriptUrl.trim(),
      apiToken: apiToken.trim(),
      sheetUrl: sheetUrl.trim(),
      mode: 'sheets',
    });
    setConnecting(false);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(dataset, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hesapkitap-yedek-${selectedMonth}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON yedek indirildi.', 'info');
  };

  const activeSheetLink = connection.sheetUrl || dataset.settings.sheetUrl;

  return (
    <div className="space-y-4">
      {/* 1. MONTH OPENING BALANCES */}
      <section className="rounded-3xl p-4 sm:p-5 bg-slate-900/90 border border-slate-800 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-white">
              {formatMonthLabel(selectedMonth)} — Başlangıç Bakiyeleri
            </h2>
          </div>
          {selectedMonth !== activePeriod ? (
            <button
              type="button"
              onClick={() => {
                setActivePeriod(selectedMonth);
                showToast(`${formatMonthLabel(selectedMonth)} aktif dönem olarak ayarlandı.`);
              }}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-semibold cursor-pointer shrink-0"
            >
              Aktif Dönem Yap
            </button>
          ) : (
            <span className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-semibold shrink-0">
              Aktif Dönem
            </span>
          )}
        </div>

        <form onSubmit={handleSaveOpeningBalances} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Banka Başlangıç (₺)</label>
              <input
                type="text"
                inputMode="decimal"
                value={bankOpenStr}
                onChange={(e) => setBankOpenStr(e.target.value.replace(/[^0-9.,-]/g, ''))}
                className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-sm font-semibold text-white tabular-nums outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Nakit Başlangıç (₺)</label>
              <input
                type="text"
                inputMode="decimal"
                value={cashOpenStr}
                onChange={(e) => setCashOpenStr(e.target.value.replace(/[^0-9.,-]/g, ''))}
                className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-sm font-semibold text-white tabular-nums outline-none"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <Save className="w-3.5 h-3.5" />
            Başlangıç Bakiyelerini Kaydet
          </button>
        </form>
      </section>

      {/* 2. OVERTIME CALCULATOR (WITH HIDDEN SALARY BY DEFAULT) */}
      <section className="rounded-3xl p-4 sm:p-5 bg-slate-900/90 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-white">Mesai Hesaplayıcı</h2>
          </div>

          <button
            type="button"
            onClick={() => setShowSalaryEditor((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-[11px] font-semibold text-slate-300 cursor-pointer"
          >
            {showSalaryEditor ? (
              <>
                <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                Maaşı Gizle
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                Baz Maaş: ••••••
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
              </>
            )}
          </button>
        </div>

        {/* Hidden by default — reveals ONLY when user explicitly clicks to view/update salary */}
        {showSalaryEditor && (
          <div className="p-3.5 rounded-2xl bg-slate-950 border border-amber-500/30 space-y-2.5 overflow-hidden">
            <div className="space-y-0.5">
              <span className="text-xs font-semibold text-amber-200 block">
                Baz Maaş Güncelle (Gizli Alan)
              </span>
              <span className="text-[11px] text-slate-400 block">
                Kaydettiğinizde otomatik olarak tekrar gizlenir.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="decimal"
                value={salaryInput}
                onChange={(e) => setSalaryInput(e.target.value.replace(/[^0-9.,]/g, ''))}
                placeholder="Baz maaş tutarı (₺)"
                className="min-w-0 flex-1 bg-slate-900 border border-slate-700 focus:border-amber-400 rounded-xl px-3 py-2 text-sm font-bold text-white tabular-nums outline-none"
              />
              <button
                type="button"
                onClick={() => void handleSaveSalary()}
                className="shrink-0 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Güncelle
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Pazar (Saat)</label>
            <input
              type="text"
              inputMode="decimal"
              value={sundayStr}
              onChange={(e) => setSundayStr(e.target.value.replace(/[^0-9.,]/g, ''))}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm font-semibold text-white tabular-nums outline-none focus:border-cyan-400"
            />
            <span className="text-[10px] text-slate-400 mt-1 block tabular-nums">
              {formatTRY(overtime.sundayPay, privacyMode)}
            </span>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Cumartesi (Saat)</label>
            <input
              type="text"
              inputMode="decimal"
              value={saturdayStr}
              onChange={(e) => setSaturdayStr(e.target.value.replace(/[^0-9.,]/g, ''))}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm font-semibold text-white tabular-nums outline-none focus:border-cyan-400"
            />
            <span className="text-[10px] text-slate-400 mt-1 block tabular-nums">
              {formatTRY(overtime.saturdayPay, privacyMode)}
            </span>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Resmi Tatil (Gün)</label>
            <input
              type="text"
              inputMode="decimal"
              value={holidayStr}
              onChange={(e) => setHolidayStr(e.target.value.replace(/[^0-9.,]/g, ''))}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm font-semibold text-white tabular-nums outline-none focus:border-cyan-400"
            />
            <span className="text-[10px] text-slate-400 mt-1 block tabular-nums">
              {formatTRY(overtime.holidayPay, privacyMode)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl px-4 py-3 bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-cyan-200/80 block">Hesaplanan Toplam Mesai</span>
            <span className="text-lg font-extrabold text-cyan-300 tabular-nums">
              {formatTRY(overtime.totalPay, privacyMode)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleSaveOvertime()}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Kaydet
            </button>
            <button
              type="button"
              disabled={overtime.totalPay <= 0}
              onClick={() =>
                onOpenTransaction({
                  initialType: 'gelir',
                  initialWallet: 'Banka',
                  initialAmount: overtime.totalPay,
                  initialPrimaryTag: 'Mesai',
                  initialNote: `${formatMonthLabel(selectedMonth)} mesai ödemesi`,
                })
              }
              className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-bold cursor-pointer"
            >
              Gelire Ekle
            </button>
          </div>
        </div>
      </section>

      {/* 3. TAG MANAGER */}
      <section className="rounded-3xl p-4 sm:p-5 bg-slate-900/90 border border-slate-800 space-y-4">
        <div className="flex items-center gap-2">
          <TagIconLucide className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Etiket (Tag) Yönetimi</h2>
        </div>

        <form onSubmit={handleSaveTag} className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Yeni etiket adı..."
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              className="sm:col-span-2 bg-slate-900 border border-slate-700 focus:border-emerald-400 rounded-xl px-3 py-2 text-xs text-white outline-none"
            />
            <select
              value={tagScope}
              onChange={(e) => setTagScope(e.target.value as TagScope)}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none"
            >
              <option value="gider">Gider</option>
              <option value="gelir">Gelir</option>
              <option value="ikisi">Gelir & Gider</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {TAG_COLOR_OPTIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setTagColor(c)}
                className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition ${
                  tagColor === c ? 'ring-2 ring-white scale-110' : 'opacity-75'
                }`}
                style={{ backgroundColor: c }}
              >
                {tagColor === c && <Check className="w-3.5 h-3.5 text-slate-950" />}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {TAG_ICON_OPTIONS.slice(0, 14).map((ic) => (
              <button
                key={ic}
                type="button"
                onClick={() => setTagIcon(ic)}
                className={`w-8 h-8 rounded-xl flex items-center justify-center border cursor-pointer transition ${
                  tagIcon === ic
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                <TagIcon name={ic} className="w-4 h-4" />
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!tagName.trim()}
              className="flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {editingTag ? 'Etiketi Güncelle' : 'Etiket Ekle'}
            </button>
            {editingTag && (
              <button
                type="button"
                onClick={() => {
                  setEditingTag(null);
                  setTagName('');
                }}
                className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
              >
                İptal
              </button>
            )}
          </div>
        </form>

        <div className="flex flex-wrap gap-2">
          {dataset.tags.map((t) => {
            const isEditingThis = editingTag?.id === t.id;
            return (
              <div
                key={t.id}
                className={`inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1.5 rounded-xl border text-xs transition ${
                  isEditingThis
                    ? 'bg-emerald-500/15 border-emerald-500/40'
                    : !t.active
                      ? 'bg-slate-950/40 border-slate-800/60 opacity-55'
                      : 'bg-slate-950 border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (isEditingThis) {
                      setEditingTag(null);
                      setTagName('');
                      setTagScope('gider');
                      return;
                    }
                    setEditingTag(t);
                    setTagName(t.name);
                    setTagScope(t.type);
                    setTagColor(t.color);
                    setTagIcon(t.icon);
                  }}
                  className="inline-flex items-center gap-1.5 text-slate-200 hover:text-white cursor-pointer"
                >
                  <TagIcon name={t.icon} className="w-3.5 h-3.5" style={{ color: t.color }} />
                  <span className={!t.active ? 'line-through text-slate-400' : ''}>{t.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void saveTag({ ...t, active: !t.active })}
                  title={t.active ? 'Yeni işlemlerde gizle (arşivle)' : 'Tekrar göster (aktif et)'}
                  className="p-1 text-slate-500 hover:text-amber-300 cursor-pointer"
                  aria-label={t.active ? `${t.name} etiketini gizle` : `${t.name} etiketini göster`}
                >
                  {t.active ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-amber-400" />}
                </button>
                <button
                  type="button"
                  onClick={() => void deleteTag(t.id)}
                  className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                  aria-label={`${t.name} etiketini sil`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. GOOGLE SHEETS CONNECTION & SYNC */}
      <section className="rounded-3xl p-4 sm:p-5 bg-slate-900/90 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-white">Google Sheets Bağlantısı</h2>
          </div>
          <span
            className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold ${
              syncStatus === 'synced'
                ? 'bg-emerald-500/15 text-emerald-300'
                : syncStatus === 'error'
                  ? 'bg-rose-500/15 text-rose-300'
                  : 'bg-slate-800 text-slate-300'
            }`}
          >
            {syncStatus === 'synced'
              ? `Bağlı${lastSyncedAt ? ` (${lastSyncedAt})` : ''}`
              : syncStatus === 'syncing'
                ? 'Bağlanıyor...'
                : syncStatus === 'error'
                  ? 'Hata'
                  : 'Demo Modu'}
          </span>
        </div>

        {syncError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
            {syncError}
          </div>
        )}

        <form onSubmit={handleConnectSheets} className="space-y-3">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              Apps Script Web App URL (https://script.google.com/macros/s/.../exec)
            </label>
            <input
              type="url"
              placeholder="https://script.google.com/macros/s/.../exec"
              value={scriptUrl}
              onChange={(e) => setScriptUrl(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Gizli API Token (hk_...)</label>
            <input
              type="password"
              placeholder="hk_..."
              value={apiToken}
              onChange={(e) => setApiToken(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              Google Sheets Tablo Linki (Opsiyonel — hızlı açma kısayolu)
            </label>
            <input
              type="url"
              placeholder="https://docs.google.com/spreadsheets/d/..."
              value={sheetUrl}
              onChange={(e) => setSheetUrl(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={connecting}
              className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              {connecting ? 'Bağlanıyor...' : 'Bağlan ve Senkronize Et'}
            </button>

            {connection.mode === 'sheets' && (
              <button
                type="button"
                onClick={() => void refreshFromSheets()}
                className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Yenile
              </button>
            )}
          </div>
        </form>

        {activeSheetLink && (
          <a
            href={activeSheetLink}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-emerald-500/15 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Google Sheets Tablosunu Aç
          </a>
        )}

        {/* CNY/TRY Manual Override (useful in Demo Mode; live in Sheets mode) */}
        <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
          <div className="text-xs">
            <span className="text-slate-300 font-medium block">CNY / TRY Kuru</span>
            <span className="text-[10px] text-slate-500">
              {connection.mode === 'sheets'
                ? 'GOOGLEFINANCE üzerinden canlı çekilir'
                : 'Demo modunda manuel ayarlanabilir'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              inputMode="decimal"
              value={cnyRateStr}
              onChange={(e) => setCnyRateStr(e.target.value.replace(/[^0-9.,]/g, ''))}
              className="w-20 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white tabular-nums text-right outline-none"
            />
            <button
              type="button"
              onClick={() => {
                const v = parseFloat(cnyRateStr.replace(',', '.'));
                if (v > 0) void updateSettings({ cnyTryRate: v });
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-semibold cursor-pointer"
            >
              Uygula
            </button>
          </div>
        </div>

        {/* Backup & Demo Reset */}
        <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="flex-1 py-2.5 px-3 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            JSON Yedek İndir
          </button>

          {connection.mode === 'demo' && (
            <button
              type="button"
              onClick={resetDemoData}
              className="py-2.5 px-3 rounded-xl bg-slate-950 border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Demoyu Sıfırla
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
