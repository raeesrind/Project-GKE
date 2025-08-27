'use server';

/**
 * @fileOverview This file defines a Genkit flow for scoring Bank of Anthos transactions for fraud.
 *
 * - scoreTransactionFraud - A function that takes transaction data as input and returns a fraud score and explanation.
 * - ScoreTransactionFraudInput - The input type for the scoreTransactionFraud function.
 * - ScoreTransactionFraudOutput - The return type for the scoreTransactionfraud function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { wikipediaTool } from '../tools/wikipedia';

const ScoreTransactionFraudInputSchema = z.object({
  transactionData: z.string().describe('The transaction data to be analyzed.'),
});

export type ScoreTransactionFraudInput = z.infer<typeof ScoreTransactionFraudInputSchema>;

const ScoreTransactionFraudOutputSchema = z.object({
  transaction_id: z.string().describe("The ID of the transaction."),
  risk_score: z.number().describe('The fraud score of the transaction (0.0-1.0).'),
  decision: z.enum(['ALLOW', 'HOLD', 'ESCALATE', 'REJECT']).describe("The recommended action."),
  explanation: z.string().describe('A single sentence explaining the top 1-3 reasons for the decision.'),
  confidence: z.number().describe("The model's confidence in its decision (0.0-1.0)."),
  action: z.object({
    type: z.string().describe("The type of action to take, e.g. 'place_hold'."),
    hold_minutes: z.number().optional().describe("The duration of the hold in minutes, if applicable."),
  }).describe("A structured object for the recommended action."),
  suggested_tags: z.array(z.string()).describe("A list of suggested tags for the transaction."),
  audit: z.object({
    model: z.string().describe("The model used for the analysis."),
    prompt_id: z.string().describe("The ID of the prompt used."),
  }).describe("Audit information for the transaction."),
});

export type ScoreTransactionFraudOutput = z.infer<typeof ScoreTransactionFraudOutputSchema>;

export async function scoreTransactionFraud(input: ScoreTransactionFraudInput): Promise<ScoreTransactionFraudOutput> {
  return scoreTransactionFraudFlow(input);
}

const prompt = ai.definePrompt({
  name: 'scoreTransactionFraudPrompt',
  input: {schema: ScoreTransactionFraudInputSchema},
  output: {schema: ScoreTransactionFraudOutputSchema},
  tools: [wikipediaTool],
  prompt: `You are FraudGuard Decision Agent. Your job is to analyze a JSON transaction context and return a VALID JSON object (no markdown, no extra text) with fields: transaction_id (string), risk_score (0..1), decision (ALLOW|HOLD|ESCALATE|REJECT), explanation (<=240 chars), confidence (0..1), action (object), suggested_tags (array), audit.model, audit.prompt_id.
If uncertain, use ESCALATE with confidence < 0.6. Keep output strictly valid JSON. Do not include extra text.

  You have a tool to look up information on Wikipedia. Use it to get more context on merchants, locations, or any other entities involved in the transaction if you suspect it might be fraudulent. For example, you can check if a merchant is legitimate or if a location is associated with high fraud rates.

  User: Here is the MCP context for transaction: {{{transactionData}}}
  Return result JSON only. Validate numeric ranges: risk_score in 0..1; confidence in 0..1.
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
    if (!output) {
      throw new Error("The AI model returned an empty response. Please try again.");
    }
    // The model might not always return all audit fields, so let's add placeholders.
    if (!output.audit) {
      output.audit = { model: 'gemini-2.5-flash', prompt_id: 'unknown' };
    }
    return output;
  }
);
