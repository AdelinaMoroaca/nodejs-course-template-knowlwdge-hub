export const getTranslatePrompt = (
  content: string,
  targetLanguage: string,
  sourceLanguage?: string,
): string => {
  const sourceInstruction = sourceLanguage
    ? `The source language is ${sourceLanguage}.`
    : 'Detect the source language automatically.';

  return `You are a professional translator. Translate the following article content to ${targetLanguage}.

${sourceInstruction}

Rules:
- Maintain the original meaning and tone
- Preserve formatting and structure
- Use natural, fluent language appropriate for the target audience
- Do not add or remove information

Article content:
---
${content}
---

Respond in the following JSON format only:
{
  "translatedText": "your translation here",
  "detectedLanguage": "detected source language code (e.g., 'en', 'es', 'fr')"
}`;
};