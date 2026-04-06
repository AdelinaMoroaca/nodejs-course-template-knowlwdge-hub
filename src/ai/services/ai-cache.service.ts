import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

interface CacheMetrics {
  hits: number;
  misses: number;
  size: number;
}

@Injectable()
export class AiCacheService {
  private readonly logger = new Logger(AiCacheService.name);
  private readonly cache = new Map<string, CacheEntry<any>>();
  private readonly defaultTtl: number;
  private metrics: CacheMetrics = { hits: 0, misses: 0, size: 0 };

  constructor(private readonly configService: ConfigService) {
    this.defaultTtl = this.configService.get<number>('ai.cacheTtlSec') * 1000;

    // Cleanup expired entries every minute
    setInterval(() => this.cleanupExpired(), 60000);
  }

  generateCacheKey(
    articleId: string,
    operation: string,
    params: Record<string, any>,
    articleUpdatedAt: Date,
  ): string {
    const keyData = {
      articleId,
      operation,
      params,
      updatedAt: articleUpdatedAt.toISOString(),
    };
    const hash = crypto
      .createHash('sha256')
      .update(JSON.stringify(keyData))
      .digest('hex');
    return `ai:${operation}:${hash.substring(0, 16)}`;
  }

  get<T>(key: string): T | null {
    const entry = this.cache.get(key);

    if (!entry) {
      this.metrics.misses++;
      return null;
    }

    const now = Date.now();
    if (now - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      this.metrics.misses++;
      this.metrics.size = this.cache.size;
      return null;
    }

    this.metrics.hits++;
    this.logger.debug(`Cache hit for key: ${key}`);
    return entry.data as T;
  }

  set<T>(key: string, data: T, ttl?: number): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl: ttl || this.defaultTtl,
    });
    this.metrics.size = this.cache.size;
    this.logger.debug(`Cached data for key: ${key}`);
  }

  invalidate(pattern?: string): void {
    if (!pattern) {
      this.cache.clear();
      this.metrics.size = 0;
      return;
    }

    for (const key of this.cache.keys()) {
      if (key.includes(pattern)) {
        this.cache.delete(key);
      }
    }
    this.metrics.size = this.cache.size;
  }

  getMetrics(): CacheMetrics & { hitRatio: number } {
    const total = this.metrics.hits + this.metrics.misses;
    return {
      ...this.metrics,
      hitRatio: total > 0 ? this.metrics.hits / total : 0,
    };
  }

  private cleanupExpired(): void {
    const now = Date.now();
    let cleaned = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > entry.ttl) {
        this.cache.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      this.logger.debug(`Cleaned up ${cleaned} expired cache entries`);
      this.metrics.size = this.cache.size;
    }
  }
}