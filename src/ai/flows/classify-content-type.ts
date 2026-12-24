'use server';

/**
 * @fileOverview An AI agent that classifies the content type of a scraped URL (OpenRouter).
 *
 * - classifyContentType - A function that classifies the content type of a scraped URL.
 * - ClassifyContentTypeInput - The input type for the classifyContentType function.
 * - ClassifyContentTypeOutput - The return type for the classifyContentType function.
 */

import { z } from 'zod';
import { generateJson } from '@/ai/openrouter';

const ClassifyContentTypeInputSchema = z.object({
  title: z.string().describe('The title of the web page.'),
  metaDescription: z.string().describe('The meta description of the web page.'),
  headings: z.array(z.string()).describe('All headings (h1-h6) from the web page.'),
  paragraphs: z.array(z.string()).describe('All paragraphs from the web page.'),
  jsonLd: z.string().optional().describe('The JSON-LD data from the web page, if available.'),
});
export type ClassifyContentTypeInput = z.infer<typeof ClassifyContentTypeInputSchema>;

const ClassifyContentTypeOutputSchema = z.object({
  contentType: z.string().describe('The classified content type of the web page (e.g., blog, product, news).'),
});
export type ClassifyContentTypeOutput = z.infer<typeof ClassifyContentTypeOutputSchema>;

export async function classifyContentType(
  input: ClassifyContentTypeInput
): Promise<ClassifyContentTypeOutput> {
  const prompt = `Analyze the provided information from a web page and determine its content type (e.g., blog, product, news, article, documentation, portfolio, etc.).

Title: ${input.title}
Meta Description: ${input.metaDescription}
Headings: ${input.headings.join('\n')}
Paragraphs: ${input.paragraphs.join('\n')}
JSON-LD: ${input.jsonLd ?? ''}

Respond with JSON: { "contentType": string }`;

  return generateJson(ClassifyContentTypeOutputSchema, prompt, {
    system: 'You are an expert content classifier. Return only valid JSON.',
    temperature: 0.2,
    maxTokens: 200,
  });
}
