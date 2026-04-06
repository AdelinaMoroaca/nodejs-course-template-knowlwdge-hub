import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';

@Catch(HttpException)
export class RateLimitExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const status = exception.getStatus();

    if (status === HttpStatus.TOO_MANY_REQUESTS) {
      const exceptionResponse = exception.getResponse() as any;
      const retryAfter = exceptionResponse.retryAfter || 60;

      response.setHeader('Retry-After', retryAfter.toString());
      response.status(status).json({
        statusCode: status,
        message: exceptionResponse.message || 'Too Many Requests',
        retryAfter,
      });
      return;
    }

    response.status(status).json(exception.getResponse());
  }
}
