import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { AiController } from './ai.controller';
import { GeminiService } from './services/gemini.service';
import { AiService } from './services/ai.service';
import { AiCacheService } from './services/ai-cache.service';
import { AiUsageService } from './services/ai-usage.service';
import { AiRateLimiterService } from './services/ai-rate-limiter.service';
import { ArticlesModule } from '../articles/articles.module';
 import { APP_FILTER } from '@nestjs/core';
import configuration from './config/configuration';
import { ArticlesModule } from './articles/articles.module';
import { AiModule } from './ai/ai.module';
import { RateLimitExceptionFilter } from './ai/filters/rate-limit-exception.filter';

@Module({
  imports: [
    HttpModule.register({
      timeout: 30000,
      maxRedirects: 3,
    }),
    ConfigModule,
    ArticlesModule,
  ],
  controllers: [AiController],
  providers: [
    GeminiService,
    AiService,
    AiCacheService,
    AiUsageService,
    AiRateLimiterService,
  ],
  exports: [AiService],
})
export class AiModule {}