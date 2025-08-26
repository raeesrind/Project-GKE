export interface Transaction {
  id: string;
  amount: number;
  timestamp: string;
  sender: {
    id: string;
    name: string;
    accountNumber: string;
  };
  recipient: {
    id:string;
    name: string;
    accountNumber: string;
  };
  type: 'DEBIT' | 'CREDIT';
  status: 'COMPLETED' | 'PENDING' | 'FLAGGED' | 'ON_HOLD';
  location: string;
  ipAddress: string;
  device: 'Mobile' | 'Desktop' | 'Tablet';
  fraudScore?: number;
  explanation?: string;
  isScored?: boolean;
}
