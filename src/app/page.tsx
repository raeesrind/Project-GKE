import { transactions } from '@/lib/data';
import { Dashboard } from '@/components/dashboard';

export default function Home() {
  // In a real app, you'd fetch this from an API
  const transactionData = transactions;
  return <Dashboard transactions={transactionData} />;
}
