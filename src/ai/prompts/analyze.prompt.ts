export const getAnalyzePrompt = (
  content: string,
  task: 'review' | 'bugs' | 'optimize' | 'explain',
): string => {
  const taskInstructions = {
    review: `Perform a comprehensive review of this content. Evaluate:
- Clarity and readability
- Structure and organization
- Completeness of information
- Grammar and style`,
    bugs: `Analyze this content for potential issues:
- Factual errors or inconsistencies
- Logical fallacies
- Missing information
- Contradictions`,
    optimize: `Suggest optimizations for this content:
- Ways to improve clarity
- Better structure suggestions
- More engaging language options
- SEO improvements if applicable`,
    explain: `Explain this content in simpler terms:
- Break down complex concepts
- Provide analogies where helpful
- Identify key takeaways
- Suggest prerequisites for understanding`,
  };

  return `You are a professional content analyst. ${taskInstructions[task]}

Article content:
---
${content}
---

Respond in the following JSON format only:
{
  "analysis": "your detailed analysis here",
  "suggestions": ["suggestion 1", "suggestion 2", "suggestion 3"],
  "severity": "info" | "warning" | "error"
}

Severity guidelines:
- "info": Content is good, suggestions are minor improvements
- "warning": Content has notable issues that should be addressed
- "error": Content has critical issues that must be fixed`;
};