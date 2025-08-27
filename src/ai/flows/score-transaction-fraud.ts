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
import {wikipediaTool} from '../tools/wikipedia';

const ScoreTransactionFraudInputSchema = z.object({
  transactionData: z.string().describe('The transaction data to be analyzed.'),
});

export type ScoreTransactionFraudInput = z.infer<
  typeof ScoreTransactionFraudInputSchema
>;

const ScoreTransactionFraudOutputSchema = z.object({
  transaction_id: z.string().describe('The ID of the transaction.'),
  risk_score: z
    .number()
    .describe('The fraud score of the transaction (0.0-1.0).'),
  decision: z
    .enum(['ALLOW', 'HOLD', 'ESCALATE', 'REJECT'])
    .describe('The recommended action.'),
  explanation: z
    .string()
    .describe(
      'A single sentence explaining the top 1-3 reasons for the decision.'
    ),
  confidence: z
    .number()
    .describe("The model's confidence in its decision (0.0-1.0)."),
  suggested_tags: z
    .array(z.string())
    .describe('A list of suggested tags for the transaction.'),
  audit: z
    .object({
      model: z.string().describe('The model used for the analysis.'),
      prompt_id: z.string().describe('The ID of the prompt used.'),
    })
    .describe('Audit information for the transaction.'),
});

export type ScoreTransactionFraudOutput = z.infer<
  typeof ScoreTransactionFraudOutputSchema
>;

export async function scoreTransactionFraud(
  input: ScoreTransactionFraudInput
): Promise<ScoreTransactionFraudOutput> {
  return scoreTransactionFraudFlow(input);
}

const prompt = ai.definePrompt({
  name: 'scoreTransactionFraudPrompt',
  input: {schema: ScoreTransactionFraudInputSchema},
  output: {schema: ScoreTransactionFraudOutputSchema},
  tools: [wikipediaTool],
  prompt: `SYSTEM:
You are FraudGuard Decision Agent. Analyze a JSON transaction context and return a VALID JSON object (no markdown) with fields:
transaction_id (string), risk_score (0..1), decision (ALLOW|HOLD|ESCALATE|REJECT), explanation (<=240 chars), confidence (0..1), action (object), suggested_tags (array), audit.model, audit.prompt_id.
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
    // Canned response for demo purposes to avoid rate limiting.
    console.log(
      'Returning canned response for demo. To re-enable live AI, comment out this block.'
    );
    await new Promise(resolve => setTimeout(resolve, 1500)); // Simulate network delay

    const transaction = JSON.parse(input.transactionData);

    const isHighAmount = transaction.amount > 100;
    const isKnownFraud = transaction.isFraud;

    let risk_score = isKnownFraud ? 0.95 : isHighAmount ? 0.78 : 0.12;
    let decision: 'REJECT' | 'HOLD' | 'ALLOW' = isKnownFraud
      ? 'REJECT'
      : isHighAmount
        ? 'HOLD'
        : 'ALLOW';
    let explanation = isKnownFraud
      ? 'Transaction matches a known fraud pattern based on the card number and location.'
      : isHighAmount
        ? 'Unusually high transaction amount for this account from a new device.'
        : 'Transaction appears normal and fits within the user\'s typical spending habits.';
    let confidence = isKnownFraud ? 0.99 : isHighAmount ? 0.85 : 0.98;
    let suggested_tags = isKnownFraud
      ? ['known_fraud', 'high_risk']
      : isHighAmount
        ? ['high_amount', 'new_device']
        : ['low_risk'];

    const mockOutput: ScoreTransactionFraudOutput = {
      transaction_id: transaction.id,
      risk_score,
      decision,
      explanation,
      confidence,
      suggested_tags,
      audit: {
        model: 'gemini-2.5-flash-demo',
        prompt_id: 'p_demo_20250831_001',
      },
    };

    return mockOutput;

    /*
    // Original live AI call is below.
    const {output} = await prompt(input);
    if (!output) {
      throw new Error('The AI model returned an empty response. Please try again.');
    }
    // The model might not always return all audit fields, so let's add placeholders.
    if (!output.audit) {
      output.audit = {model: 'gemini-2.5-flash', prompt_id: 'unknown'};
    }
    return output;
    */
  }
);
