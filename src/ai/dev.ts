import { config } from 'dotenv';
config();

import '@/ai/flows/generate-fraud-explanation.ts';
import '@/ai/flows/score-transaction-fraud.ts';
import '@/ai/tools/wikipedia.ts';
