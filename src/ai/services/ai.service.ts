import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { GeminiService, GeminiResponse } from './gemini.service';
import { AiCacheService } from './ai-cache.service';
import { AiUsageService } from './ai-usage.service';
import { ArticlesService } from '../../articles/articles.service';
import {
  getSummarizePrompt,
  getTranslatePrompt,
  getAnalyzePrompt,
  getGeneratePrompt,
} from '../prompts';
import {
  SummarizeArticleDto,
  SummarizeArticleResponse,
  TranslateArticleDto,
  TranslateArticleResponse,
  AnalyzeArticleDto,
  AnalyzeArticleResponse,
  GenerateDto,
  GenerateResponse,
} from '../dto';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly conversationHistory = new Map<
    string,
    Array<{ role: string; content: string; timestamp: number }>
  >();
  private readonly sessionTtl = 30 * 60 * 1000; // 30 minutes

  constructor(
    private readonly geminiService: GeminiService,
    private readonly cacheService: AiCacheService,
    private readonly usageService: AiUsageService,
    private readonly articlesService: ArticlesService,
  ) {
    // Cleanup old sessions every 5 minutes
    setInterval(() => this.cleanupSessions(), 5 * 60 * 1000);
  }

  async summarizeArticle(
    articleId: string,
    dto: SummarizeArticleDto,
  ): Promise<SummarizeArticleResponse> {
    const article = await this.getArticleOrThrow(articleId);
    const maxLength = dto.maxLength || 'medium';

    // Check cache
    const cacheKey = this.cacheService.generateCacheKey(
      articleId,
      'summarize',
      { maxLength },
      article.updatedAt,
    );

    const cached = this.cacheService.get<SummarizeArticleResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const startTime = Date.now();
    const prompt = getSummarizePrompt(article.content, maxLength);

    try {
      const response = await this.geminiService.generateContent(prompt);
      const latency = Date.now() - startTime;

      this.usageService.trackRequest('summarize', latency, response.tokenCount);

      const result: SummarizeArticleResponse = {
        articleId,
        summary: response.text.trim(),
        originalLength: article.content.length,
        summaryLength: response.text.trim().length,
      };

      this.cacheService.set(cacheKey, result);
      return result;
    } catch (error) {
      this.usageService.trackRequest(
        'summarize',
        Date.now() - startTime,
        undefined,
        true,
      );
      throw error;
    }
  }

  async translateArticle(
    articleId: string,
    dto: TranslateArticleDto,
  ): Promise<TranslateArticleResponse> {
    const article = await this.getArticleOrThrow(articleId);

    // Check cache
    const cacheKey = this.cacheService.generateCacheKey(
      articleId,
      'translate',
      { targetLanguage: dto.targetLanguage, sourceLanguage: dto.sourceLanguage },
      article.updatedAt,
    );

    const cached = this.cacheService.get<TranslateArticleResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const startTime = Date.now();
    const prompt = getTranslatePrompt(
      article.content,
      dto.targetLanguage,
      dto.sourceLanguage,
    );

    try {
      const response = await this.geminiService.generateContent(prompt);
      const latency = Date.now() - startTime;

      this.usageService.trackRequest('translate', latency, response.tokenCount);

      const parsed = this.parseJsonResponse(response.text, {
        translatedText: article.content,
        detectedLanguage: dto.sourceLanguage || 'unknown',
      });

      const result: TranslateArticleResponse = {
        articleId,
        translatedText: parsed.translatedText,
        detectedLanguage: parsed.detectedLanguage,
      };

      this.cacheService.set(cacheKey, result);
      return result;
    } catch (error) {
      this.usageService.trackRequest(
        'translate',
        Date.now() - startTime,
        undefined,
        true,
      );
      throw error;
    }
  }

  async analyzeArticle(
    articleId: string,
    dto: AnalyzeArticleDto,
  ): Promise<AnalyzeArticleResponse> {
    const article = await this.getArticleOrThrow(articleId);
    const task = dto.task || 'review';

    const startTime = Date.now();
    const prompt = getAnalyzePrompt(article.content, task);

    try {
      const response = await this.geminiService.generateContent(prompt);
      const latency = Date.now() - startTime;

      this.usageService.trackRequest('analyze', latency, response.tokenCount);

      const parsed = this.parseJsonResponse(response.text, {
        analysis: response.text,
        suggestions: [],
        severity: 'info',
      });

      // Validate severity
      const validSeverities = ['info', 'warning', 'error'];
      const severity = validSeverities.includes(parsed.severity)
        ? parsed.severity
        : 'info';

      return {
        articleId,
        analysis: parsed.analysis,
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
        severity: severity as 'info' | 'warning' | 'error',
      };
    } catch (error) {
      this.usageService.trackRequest(
        'analyze',
        Date.now() - startTime,
        undefined,
        true,
      );
      throw error;
    }
  }

  async generate(dto: GenerateDto, clientIp: string): Promise<GenerateResponse> {
    const sessionId = dto.sessionId || this.generateSessionId();
    const history = this.getConversationHistory(sessionId);

    const startTime = Date.now();
    const prompt = getGeneratePrompt(dto.prompt, history);

    try {
      const response = await this.geminiService.generateContent(prompt);
      const latency = Date.now() - startTime;

      this.usageService.trackRequest('generate', latency, response.tokenCount);

      // Store conversation history
      this.addToConversationHistory(sessionId, 'user', dto.prompt);
      this.addToConversationHistory(sessionId, 'assistant', response.text);

      return {
        text: response.text.trim(),
        sessionId,
      };
    } catch (error) {
      this.usageService.trackRequest(
        'generate',
        Date.now() - startTime,
        undefined,
        true,
      );
      throw error;
    }
  }

  private async getArticleOrThrow(articleId: string) {
    const article = await this.articlesService.findOne(articleId);
    if (!article) {
      throw new NotFoundException(`Article with ID ${articleId} not found`);
    }
    return article;
  }

  private parseJsonResponse<T>(text: string, fallback: T): T {
    try {
      // Try to extract JSON from the response
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      return fallback;
    } catch (error) {
      this.logger.warn('Failed to parse JSON response from AI, using fallback');
      return fallback;
    }
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  private getConversationHistory(
    sessionId: string,
  ): Array<{ role: string; content: string }> {
    const history = this.conversationHistory.get(sessionId);
    if (!history) {
      return [];
    }

    // Return last 10 messages for context
    return history.slice(-10).map(({ role, content }) => ({ role, content }));
  }

  private addToConversationHistory(
    sessionId: string,
    role: string,
    content: string,
  ): void {
    let history = this.conversationHistory.get(sessionId);
    if (!history) {
      history = [];
      this.conversationHistory.set(sessionId, history);
    }

    history.push({ role, content, timestamp: Date.now() });

    // Keep only last 20 messages
    if (history.length > 20) {
      history.splice(0, history.length - 20);
    }
  }

  private cleanupSessions(): void {
    const now = Date.now();
    let cleaned = 0;

    for (const [sessionId, history] of this.conversationHistory.entries()) {
      const lastMessage = history[history.length - 1];
      if (lastMessage && now - lastMessage.timestamp > this.sessionTtl) {
        this.conversationHistory.delete(sessionId);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      this.logger.debug(`Cleaned up ${cleaned} expired conversation sessions`);
    }
  }
}
