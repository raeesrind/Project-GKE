'use server';

/**
 * @fileOverview This file defines a Genkit flow for scoring Bank of Anthos transactions for fraud.
 *
 * - scoreTransactionFraud - A function that takes transaction data as input and returns a fraud score and explanation.
 * - ScoreTransactionFraudInput - The input type for the scoreTransactionFraud function.
 * - ScoreTransactionFraudOutput - The return type for the scoreTransactionFraud function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const ScoreTransactionFraudInputSchema = z.object({
  transactionData: z.string().describe('The transaction data to be analyzed.'),
});

export type ScoreTransactionFraudInput = z.infer<typeof ScoreTransactionFraudInputSchema>;

const ScoreTransactionFraudOutputSchema = z.object({
  fraudScore: z.number().describe('The fraud score of the transaction (0-1).'),
  explanation: z.string().describe('A human-readable explanation of the fraud score.'),
});

export type ScoreTransactionFraudOutput = z.infer<typeof ScoreTransactionFraudOutputSchema>;

export async function scoreTransactionFraud(input: ScoreTransactionFraudInput): Promise<ScoreTransactionFraudOutput> {
  return scoreTransactionFraudFlow(input);
}

const prompt = ai.definePrompt({
  name: 'scoreTransactionFraudPrompt',
  input: {schema: ScoreTransactionFraudInputSchema},
  output: {schema: ScoreTransactionFraudOutputSchema},
  prompt: `You are a fraud detection expert analyzing bank transactions.

  Analyze the following transaction data and provide a fraud score between 0 and 1, where 0 is not fraudulent and 1 is highly fraudulent. Also, provide a human-readable explanation for the score.

  Transaction Data: {{{transactionData}}}

  Ensure that the fraudScore is a number between 0 and 1 and the explanation is clear and concise.
  `,
});

const scoreTransactionFraudFlow = ai.defineFlow(
  {
    name: 'scoreTransactionFraudFlow',
    inputSchema: ScoreTransactionFraudInputSchema,
    outputSchema: ScoreTransactionFraudOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
