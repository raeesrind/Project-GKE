'use server';
/**
 * @fileOverview A Genkit tool for searching Wikipedia.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import wiki from 'wikipedia';

export const wikipediaTool = ai.defineTool(
  {
    name: 'wikipediaTool',
    description: 'Search Wikipedia for a given query and return the summary of the most relevant page.',
    inputSchema: z.object({ query: z.string() }),
    outputSchema: z.string(),
  },
  async ({ query }) => {
    try {
      const summary = await wiki.summary(query);
      return summary.extract;
    } catch (error) {
      console.error(`Error searching Wikipedia for "${query}":`, error);
      return `Could not find a Wikipedia page for "${query}".`;
    }
  }
);
