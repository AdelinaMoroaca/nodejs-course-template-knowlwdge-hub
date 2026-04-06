import { IsNotEmpty, IsString, IsOptional, MaxLength, IsUUID } from 'class-validator';

export class GenerateDto {
  @IsNotEmpty({ message: 'prompt is required' })
  @IsString()
  @MaxLength(10000, { message: 'prompt must not exceed 10000 characters' })
  prompt: string;

  @IsOptional()
  @IsUUID()
  sessionId?: string;
}

export interface GenerateResponse {
  text: string;
  sessionId?: string;
}