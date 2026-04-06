import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface RateLimitEntry {
  requests: number[];
}

@Injectable()
export class AiRateLimiterService {
  private readonly logger = new Logger(AiRateLimiterService.name);
  private readonly limiters = new Map<string, RateLimitEntry>();
  private readonly maxRequestsPerMinute: number;
  private readonly windowMs = 60000; // 1 minute

  constructor(private readonly configService: ConfigService) {
    this.maxRequestsPerMinute = this.configService.get<number>('ai.rateLimitRpm');

    // Cleanup old entries every minute
    setInterval(() => this.cleanup(), 60000);
  }

  checkRateLimit(identifier: string): void {
    const now = Date.now();
    const windowStart = now - this.windowMs;

    let entry = this.limiters.get(identifier);
    if (!entry) {
      entry = { requests: [] };
      this.limiters.set(identifier, entry);
    }

    // Remove requests outside the window
    entry.requests = entry.requests.filter((timestamp) => timestamp > windowStart);

    if (entry.requests.length >= this.maxRequestsPerMinute) {
      const oldestRequest = Math.min(...entry.requests);
      const retryAfter = Math.ceil((oldestRequest + this.windowMs - now) / 1000);

      this.logger.warn(`Rate limit exceeded for ${identifier}`);

      const error = new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Rate limit exceeded for AI requests',
          retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );

      // Add Retry-After header
      (error as any).retryAfter = retryAfter;
      throw error;
    }

    entry.requests.push(now);
  }

  getRemainingRequests(identifier: string): number {
    const now = Date.now();
    const windowStart = now - this.windowMs;

    const entry = this.limiters.get(identifier);
    if (!entry) {
      return this.maxRequestsPerMinute;
    }

    const validRequests = entry.requests.filter(
      (timestamp) => timestamp > windowStart,
    );
    return Math.max(0, this.maxRequestsPerMinute - validRequests.length);
  }

  private cleanup(): void {
    const now = Date.now();
    const windowStart = now - this.windowMs;

    for (const [key, entry] of this.limiters.entries()) {
      entry.requests = entry.requests.filter(
        (timestamp) => timestamp > windowStart,
      );
      if (entry.requests.length === 0) {
        this.limiters.delete(key);
      }
    }
  }
}