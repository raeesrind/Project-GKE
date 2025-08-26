'use server';

/**
 * @fileOverview An AI agent for generating human-readable explanations for fraud scores.
 *
 * - generateFraudExplanation - A function that handles the generation of fraud explanations.
 * - GenerateFraudExplanationInput - The input type for the generateFraudExplanation function.
 * - GenerateFraudExplanationOutput - The return type for the generateFraudExplanation function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateFraudExplanationInputSchema = z.object({
  transactionDetails: z
    .string()
    .describe('Details of the transaction, including amount, sender, and recipient.'),
  fraudScore: z.number().describe('The fraud score assigned to the transaction.'),
  mlRulesTriggered: z.string().describe('The ML rules that were triggered.'),
});
export type GenerateFraudExplanationInput = z.infer<
  typeof GenerateFraudExplanationInputSchema
>;

const GenerateFraudExplanationOutputSchema = z.object({
  explanation: z
    .string()
    .describe(
      'A human-readable explanation of why the transaction was flagged as potentially fraudulent.'
    ),
});
export type GenerateFraudExplanationOutput = z.infer<
  typeof GenerateFraudExplanationOutputSchema
>;

export async function generateFraudExplanation(
  input: GenerateFraudExplanationInput
): Promise<GenerateFraudExplanationOutput> {
  return generateFraudExplanationFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateFraudExplanationPrompt',
  input: {schema: GenerateFraudExplanationInputSchema},
  output: {schema: GenerateFraudExplanationOutputSchema},
  prompt: `You are an expert fraud analyst. Given the details of a transaction, the fraud score assigned to it, and the ML rules that were triggered, generate a human-readable explanation of why the transaction was flagged as potentially fraudulent.

Transaction Details: {{{transactionDetails}}}
Fraud Score: {{{fraudScore}}}
ML Rules Triggered: {{{mlRulesTriggered}}}

Explanation:`,
});

const generateFraudExplanationFlow = ai.defineFlow(
  {
    name: 'generateFraudExplanationFlow',
    inputSchema: GenerateFraudExplanationInputSchema,
    outputSchema: GenerateFraudExplanationOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
