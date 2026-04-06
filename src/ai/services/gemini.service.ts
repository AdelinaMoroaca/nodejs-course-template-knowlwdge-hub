import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom, timeout, retry, catchError } from 'rxjs';
import { AxiosError } from 'axios';

export interface GeminiResponse {
  text: string;
  tokenCount?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private readonly apiKey: string;
  private readonly apiBaseUrl: string;
  private readonly model: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.apiKey = this.configService.get<string>('gemini.apiKey');
    this.apiBaseUrl = this.configService.get<string>('gemini.apiBaseUrl');
    this.model = this.configService.get<string>('gemini.model');

    if (!this.apiKey) {
      this.logger.warn('GEMINI_API_KEY is not configured');
    }
  }

  async generateContent(prompt: string, retryCount = 3): Promise<GeminiResponse> {
    const url = `${this.apiBaseUrl}/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`;

    const requestBody = {
      contents: [
        {
          parts: [
            {
              text: prompt,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.7,
        topK: 40,
        topP: 0.95,
        maxOutputTokens: 2048,
      },
    };

    const startTime = Date.now();

    try {
      const response = await firstValueFrom(
        this.httpService
          .post(url, requestBody, {
            headers: {
              'Content-Type': 'application/json',
            },
          })
          .pipe(
            timeout(30000),
            retry({
              count: retryCount,
              delay: (error, retryAttempt) => {
                const isRateLimitError =
                  error?.response?.status === 429 ||
                  error?.response?.data?.error?.code === 429;

                if (isRateLimitError) {
                  const delay = Math.pow(2, retryAttempt) * 1000;
                  this.logger.warn(
                    `Rate limited by Gemini API, retrying in ${delay}ms (attempt ${retryAttempt}/${retryCount})`,
                  );
                  return new Promise((resolve) => setTimeout(resolve, delay));
                }

                throw error;
              },
            }),
            catchError((error: AxiosError) => {
              throw this.handleGeminiError(error);
            }),
          ),
      );

      const latency = Date.now() - startTime;
      this.logger.debug(`Gemini API call completed in ${latency}ms`);

      const data = response.data;

      if (!data.candidates || data.candidates.length === 0) {
        throw new HttpException(
          'No response generated from AI',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }

      const text = data.candidates[0]?.content?.parts?.[0]?.text || '';
      const usageMetadata = data.usageMetadata;

      return {
        text,
        tokenCount: usageMetadata
          ? {
              promptTokens: usageMetadata.promptTokenCount || 0,
              completionTokens: usageMetadata.candidatesTokenCount || 0,
              totalTokens: usageMetadata.totalTokenCount || 0,
            }
          : undefined,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw this.handleGeminiError(error);
    }
  }

  private handleGeminiError(error: AxiosError | Error): HttpException {
    if (error instanceof HttpException) {
      return error;
    }

    const axiosError = error as AxiosError;

    if (axiosError.code === 'ECONNABORTED' || axiosError.code === 'ETIMEDOUT') {
      this.logger.error('Gemini API timeout');
      return new HttpException(
        'AI service temporarily unavailable (timeout)',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (axiosError.code === 'ENOTFOUND' || axiosError.code === 'ECONNREFUSED') {
      this.logger.error('Gemini API network error');
      return new HttpException(
        'AI service temporarily unavailable (network error)',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const status = axiosError.response?.status;
    const errorData = axiosError.response?.data as any;

    if (status === 401 || status === 403) {
      this.logger.error('Gemini API authentication error');
      return new HttpException(
        'AI service configuration error',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    if (status === 429) {
      this.logger.warn('Gemini API rate limit exceeded after retries');
      return new HttpException(
        'AI service rate limit exceeded, please try again later',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (status === 400) {
      this.logger.error(`Gemini API bad request: ${errorData?.error?.message || 'Unknown'}`);
      return new HttpException(
        'Invalid request to AI service',
        HttpStatus.BAD_REQUEST,
      );
    }

    this.logger.error(`Gemini API error: ${error.message}`);
    return new HttpException(
      'AI service error',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
}