
import type { Transaction } from '@/lib/types';
import { faker } from '@faker-js/faker';

// Seed for consistent fake data
faker.seed(123);

// This data is a sampled and adapted from the Kaggle Credit Card Fraud Detection dataset.
// Source: https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud
// The original dataset has anonymized features (V1-V28). We've mapped them to a more
// descriptive format for this demo application.
const rawTransactions = [
  { "Time": 406, "Amount": 1.98, "Class": 1 },
  { "Time": 472, "Amount": 239.93, "Class": 1 },
  { "Time": 4462, "Amount": 1.00, "Class": 1 },
  { "Time": 6986, "Amount": 106.83, "Class": 1 },
  { "Time": 7519, "Amount": 0.76, "Class": 1 },
  { "Time": 8528, "Amount": 0.00, "Class": 0 },
  { "Time": 11893, "Amount": 1.00, "Class": 1 },
  { "Time": 12548, "Amount": 27.50, "Class": 0 },
  { "Time": 16345, "Amount": 34.95, "Class": 0 },
  { "Time": 17090, "Amount": 1.00, "Class": 1 },
  { "Time": 17822, "Amount": 1.00, "Class": 1 },
  { "Time": 22258, "Amount": 44.99, "Class": 0 },
  { "Time": 24043, "Amount": 1.00, "Class": 1 },
  { "Time": 25143, "Amount": 19.95, "Class": 0 },
  { "Time": 25832, "Amount": 1.00, "Class": 1 },
  { "Time": 26975, "Amount": 35.00, "Class": 0 },
  { "Time": 27720, "Amount": 1.00, "Class": 1 },
  { "Time": 29813, "Amount": 4.89, "Class": 0 },
  { "Time": 30209, "Amount": 29.95, "Class": 0 },
  { "Time": 30773, "Amount": 5.74, "Class": 0 }
];

const startDate = new Date('2024-08-20T10:00:00.000Z');

const generateAccount = () => ({
  id: faker.string.uuid(),
  name: faker.finance.accountName().replace(/ Account/g, ''),
  accountNumber: `...${faker.finance.accountNumber(4)}`
});

export const transactions: Transaction[] = rawTransactions.map((t, i) => {
  const timestamp = new Date(startDate.getTime() + t.Time * 1000).toISOString();
  
  const sender = generateAccount();
  const recipient = {
      id: faker.string.uuid(),
      name: faker.company.name(),
      accountNumber: `...${faker.finance.accountNumber(4)}`
  };

  const location = `${faker.location.city()}, ${faker.location.stateAbbr()}`;
  const ipAddress = faker.internet.ip();
  const device = faker.helpers.arrayElement(['Mobile', 'Desktop', 'Tablet']) as 'Mobile' | 'Desktop' | 'Tablet';

  return {
    id: `txn_${faker.string.uuid()}`,
    amount: t.Amount,
    timestamp,
    sender,
    recipient,
    type: 'DEBIT',
    status: t.Class === 1 ? 'FLAGGED' : 'COMPLETED',
    location,
    ipAddress,
    device,
    isFraud: t.Class === 1,
    // These fields will be populated by the AI
    isScored: false, 
    fraudScore: undefined,
    explanation: undefined,
  };
});
