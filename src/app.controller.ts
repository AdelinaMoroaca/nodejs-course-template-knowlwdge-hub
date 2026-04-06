import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Req,
  Res,
  HttpStatus,
  ParseUUIDPipe,
  ValidationPipe,
  UsePipes,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AiService } from './services/ai.service';
import { AiRateLimiterService } from './services/ai-rate-limiter.service';
import { AiUsageService } from './services/ai-usage.service';
import { AiCacheService } from './services/ai-cache.service';
import {
  SummarizeArticleDto,
  TranslateArticleDto,
  AnalyzeArticleDto,
  GenerateDto,
} from './dto';

@Controller('ai')
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class AiController {
  private readonly logger = new Logger(AiController.name);

  constructor(
    private readonly aiService: AiService,
    private readonly rateLimiter: AiRateLimiterService,
    private readonly usageService: AiUsageService,
    private readonly cacheService: AiCacheService,
  ) {}

  @Post('articles/:articleId/summarize')
  async summarizeArticle(
    @Param('articleId', ParseUUIDPipe) articleId: string,
    @Body() dto: SummarizeArticleDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const clientIp = this.getClientIp(req);

    try {
      this.rateLimiter.checkRateLimit(clientIp);
    } catch (error) {
      if ((error as any).retryAfter) {
        res.setHeader('Retry-After', (error as any).retryAfter);
      }
      throw error;
    }

    const result = await this.aiService.summarizeArticle(articleId, dto);
    return res.status(HttpStatus.OK).json(result);
  }

  @Post('articles/:articleId/translate')
  async translateArticle(
    @Param('articleId', ParseUUIDPipe) articleId: string,
    @Body() dto: TranslateArticleDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const clientIp = this.getClientIp(req);

    try {
      this.rateLimiter.checkRateLimit(clientIp);
    } catch (error) {
      if ((error as any).retryAfter) {
        res.setHeader('Retry-After', (error as any).retryAfter);
      }
      throw error;
    }

    const result = await this.aiService.translateArticle(articleId, dto);
    return res.status(HttpStatus.OK).json(result);
  }

  @Post('articles/:articleId/analyze')
  async analyzeArticle(
    @Param('articleId', ParseUUIDPipe) articleId: string,
    @Body() dto: AnalyzeArticleDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const clientIp = this.getClientIp(req);

    try {
      this.rateLimiter.checkRateLimit(clientIp);
    } catch (error) {
      if ((error as any).retryAfter) {
        res.setHeader('Retry-After', (error as any).retryAfter);
      }
      throw error;
    }

    const result = await this.aiService.analyzeArticle(articleId, dto);
    return res.status(HttpStatus.OK).json(result);
  }

  @Post('generate')
  async generate(
    @Body() dto: GenerateDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const clientIp = this.getClientIp(req);

    try {
      this.rateLimiter.checkRateLimit(clientIp);
    } catch (error) {
      if ((error as any).retryAfter) {
        res.setHeader('Retry-After', (error as any).retryAfter);
      }
      throw error;
    }

    const result = await this.aiService.generate(dto, clientIp);
    return res.status(HttpStatus.OK).json(result);
  }

  @Get('usage')
  async getUsage() {
    return this.usageService.getDetailedStats();
  }

  @Get('diagnostics')
  async getDiagnostics() {
    const usage = this.usageService.getDetailedStats();
    const cacheMetrics = this.cacheService.getMetrics();

    return {
      usage,
      cache: cacheMetrics,
      health: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
      },
    };
  }

  private getClientIp(req: Request): string {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') {
      return forwarded.split(',')[0].trim();
    }
    return req.ip || req.socket.remoteAddress || 'unknown';
  }
}