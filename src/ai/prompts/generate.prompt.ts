export const getGeneratePrompt = (
  prompt: string,
  conversationHistory?: Array<{ role: string; content: string }>,
): string => {
  let contextPrefix = '';

  if (conversationHistory && conversationHistory.length > 0) {
    const historyText = conversationHistory
      .map((msg) => `${msg.role}: ${msg.content}`)
      .join('\n');
    contextPrefix = `Previous conversation:\n${historyText}\n\n`;
  }

  return `You are a helpful AI assistant for the Knowledge Hub platform. You help users with content creation, editing, and general questions.

${contextPrefix}User request:
${prompt}

Rules:
- Be helpful, accurate, and concise
- If you don't know something, say so
- Do not generate harmful, offensive, or misleading content
- Stay on topic and relevant to knowledge management

Provide your response:`;
};