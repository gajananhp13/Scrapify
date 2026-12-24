'use server';

/**
 * @fileOverview Summarizes web page content using AI (OpenRouter).
 *
 * - summarizeWebPage - A function that handles the web page summarization process.
 * - SummarizeWebPageInput - The input type for the summarizeWebPage function.
 * - SummarizeWebPageOutput - The return type for the summarizeWebPage function.
 */

import { z } from 'zod';
import { generateJson } from '@/ai/openrouter';

const SummarizeWebPageInputSchema = z.object({
  title: z.string().describe('The title of the web page.'),
  metaDescription: z.string().describe('The meta description of the web page.'),
  headings: z.string().describe('All headings (h1-h6) of the web page content.'),
  paragraphs: z.string().describe('All paragraphs of the web page content.'),
  jsonld: z.string().describe('The JSON-LD structured data of the web page.'),
});
export type SummarizeWebPageInput = z.infer<typeof SummarizeWebPageInputSchema>;

const SummarizeWebPageOutputSchema = z.object({
  summary: z.string().describe('A concise summary of the web page content.'),
});
export type SummarizeWebPageOutput = z.infer<typeof SummarizeWebPageOutputSchema>;

export async function summarizeWebPage(
  input: SummarizeWebPageInput
): Promise<SummarizeWebPageOutput> {
  const prompt = `Create a concise summary of the web page content. The summary should be no more than 3 sentences.

Title: ${input.title}
Meta Description: ${input.metaDescription}
Headings: ${input.headings}
Paragraphs: ${input.paragraphs}
JSON-LD: ${input.jsonld}

Respond with JSON: { "summary": string }`;

  return generateJson(SummarizeWebPageOutputSchema, prompt, {
    system: 'You are an AI expert in summarizing web pages. Return only valid JSON.',
    temperature: 0.3,
    maxTokens: 500,
  });
}
