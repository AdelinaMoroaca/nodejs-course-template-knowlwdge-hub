export const getSummarizePrompt = (
  content: string,
  maxLength: 'short' | 'medium' | 'detailed',
): string => {
  const lengthInstructions = {
    short: 'Provide a very brief summary in 1-2 sentences (maximum 50 words).',
    medium: 'Provide a concise summary in 3-5 sentences (maximum 150 words).',
    detailed: 'Provide a comprehensive summary covering all main points (maximum 300 words).',
  };

  return `You are a professional content summarizer. Summarize the following article content.

${lengthInstructions[maxLength]}

Rules:
- Focus on the main ideas and key points
- Maintain the original tone and intent
- Do not add information not present in the original
- Write in the same language as the original content

Article content:
---
${content}
---

Provide only the summary without any additional commentary or prefixes.`;
};