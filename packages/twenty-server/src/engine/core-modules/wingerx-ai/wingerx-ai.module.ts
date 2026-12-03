import {
  BadRequestException,
  Body,
  Controller,
  GatewayTimeoutException,
  Get,
  HttpCode,
  Module,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';

import { WorkspaceAuthGuard } from 'src/engine/guards/workspace-auth.guard';

import {
  DEFAULT_OLLAMA_TIMEOUT_MS,
  OllamaAiClient,
  OllamaGatewayError,
} from './ollama-ai.client';

@Controller('internal/ai')
@UseGuards(WorkspaceAuthGuard)
class WingerXAiController {
  constructor(private readonly ollama: OllamaAiClient) {}

  @Get('health')
  health() {
    return this.ollama.health();
  }

  @Post('generate')
  @HttpCode(200)
  async generate(@Body('prompt') prompt: unknown) {
    try {
      return await this.ollama.generate(prompt);
    } catch (error) {
      if (error instanceof OllamaGatewayError) {
        if (error.code === 'invalid-input') {
          throw new BadRequestException(
            'Provide a non-empty prompt of at most 16 KiB.',
          );
        }
        if (error.code === 'timeout') {
          throw new GatewayTimeoutException('AI service timed out.');
        }
      }

      throw new ServiceUnavailableException('AI service is unavailable.');
    }
  }
}

@Module({
  controllers: [WingerXAiController],
  providers: [
    {
      provide: OllamaAiClient,
      useFactory: () => {
        const timeout = Number(
          process.env.OLLAMA_TIMEOUT_MS ?? DEFAULT_OLLAMA_TIMEOUT_MS,
        );
        // The direct Ollama client is for local validation. Deployments use
        // the team LLM Service once its API contract is available.
        const baseUrl =
          process.env.NODE_ENV === 'production'
            ? undefined
            : (process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434');

        return new OllamaAiClient(
          baseUrl,
          process.env.OLLAMA_MODEL ?? 'gemma3:4b',
          Number.isInteger(timeout) && timeout > 0 && timeout <= 300_000
            ? timeout
            : DEFAULT_OLLAMA_TIMEOUT_MS,
        );
      },
    },
  ],
})
export class WingerXAiModule {}
