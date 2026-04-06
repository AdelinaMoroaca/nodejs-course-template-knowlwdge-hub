import { Injectable, Logger } from '@nestjs/common';

interface EndpointUsage {
  requests: number;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  totalLatencyMs: number;
  errors: number;
}

interface UsageStats {
  startedAt: Date;
  totalRequests: number;
  totalTokens: number;
  totalErrors: number;
  averageLatencyMs: number;
  byEndpoint: Record<string, EndpointUsage>;
}

@Injectable()
export class AiUsageService {
  private readonly logger = new Logger(AiUsageService.name);
  private readonly startedAt = new Date();
  private totalRequests = 0;
  private totalTokens = 0;
  private totalPromptTokens = 0;
  private totalCompletionTokens = 0;
  private totalErrors = 0;
  private totalLatencyMs = 0;
  private readonly endpointUsage = new Map<string, EndpointUsage>();

  trackRequest(
    endpoint: string,
    latencyMs: number,
    tokenCount?: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    },
    isError = false,
  ): void {
    this.totalRequests++;
    this.totalLatencyMs += latencyMs;

    if (tokenCount) {
      this.totalTokens += tokenCount.totalTokens;
      this.totalPromptTokens += tokenCount.promptTokens;
      this.totalCompletionTokens += tokenCount.completionTokens;
    }

    if (isError) {
      this.totalErrors++;
    }

    // Track by endpoint
    let usage = this.endpointUsage.get(endpoint);
    if (!usage) {
      usage = {
        requests: 0,
        totalTokens: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalLatencyMs: 0,
        errors: 0,
      };
      this.endpointUsage.set(endpoint, usage);
    }

    usage.requests++;
    usage.totalLatencyMs += latencyMs;
    if (tokenCount) {
      usage.totalTokens += tokenCount.totalTokens;
      usage.promptTokens += tokenCount.promptTokens;
      usage.completionTokens += tokenCount.completionTokens;
    }
    if (isError) {
      usage.errors++;
    }

    this.logger.debug(
      `Tracked AI request: ${endpoint}, latency=${latencyMs}ms, tokens=${tokenCount?.totalTokens || 0}`,
    );
  }

  getStats(): UsageStats {
    const byEndpoint: Record<string, EndpointUsage> = {};
    for (const [key, value] of this.endpointUsage.entries()) {
      byEndpoint[key] = { ...value };
    }

    return {
      startedAt: this.startedAt,
      totalRequests: this.totalRequests,
      totalTokens: this.totalTokens,
      totalErrors: this.totalErrors,
      averageLatencyMs:
        this.totalRequests > 0
          ? Math.round(this.totalLatencyMs / this.totalRequests)
          : 0,
      byEndpoint,
    };
  }

  getDetailedStats() {
    return {
      ...this.getStats(),
      tokenBreakdown: {
        prompt: this.totalPromptTokens,
        completion: this.totalCompletionTokens,
        total: this.totalTokens,
      },
      uptime: Date.now() - this.startedAt.getTime(),
    };
  }
}