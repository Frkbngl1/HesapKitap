import React, { useState } from 'react';
import { FinanceProvider } from './store/FinanceContext';
import { Layout, type AppTab } from './components/Layout';
import { TransactionModal, type TransactionDraft } from './components/TransactionModal';
import { DashboardPage } from './pages/DashboardPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SettingsPage } from './pages/SettingsPage';

const AppShell: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txDraft, setTxDraft] = useState<TransactionDraft | null>(null);

  const openTransactionModal = (draft: TransactionDraft = {}) => {
    setTxDraft(draft);
    setTxModalOpen(true);
  };

  return (
    <Layout
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      onOpenQuickAdd={() => openTransactionModal({})}
    >
      {activeTab === 'dashboard' && (
        <DashboardPage
          onOpenTransaction={openTransactionModal}
          onNavigateTab={setActiveTab}
        />
      )}
      {activeTab === 'transactions' && (
        <TransactionsPage onOpenTransaction={openTransactionModal} />
      )}
      {activeTab === 'budgets' && (
        <BudgetsPage onOpenTransaction={openTransactionModal} />
      )}
      {activeTab === 'analytics' && (
        <AnalyticsPage onOpenTransaction={openTransactionModal} />
      )}
      {activeTab === 'settings' && (
        <SettingsPage onOpenTransaction={openTransactionModal} />
      )}

      <TransactionModal
        open={txModalOpen}
        draft={txDraft}
        onClose={() => setTxModalOpen(false)}
      />
    </Layout>
  );
};

export const App: React.FC = () => {
  return (
    <FinanceProvider>
      <AppShell />
    </FinanceProvider>
  );
};

export default App;
