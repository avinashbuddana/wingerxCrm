export const DEFAULT_OLLAMA_TIMEOUT_MS = 30_000;
const MAX_PROMPT_BYTES = 16 * 1024;
const MAX_GENERATION_TOKENS = 512;

export class OllamaGatewayError extends Error {
  constructor(readonly code: 'invalid-input' | 'timeout' | 'unavailable') {
    super(code);
    this.name = 'OllamaGatewayError';
  }
}

export class OllamaAiClient {
  constructor(
    private readonly baseUrl: string | undefined,
    private readonly model: string,
    private readonly timeoutMs = DEFAULT_OLLAMA_TIMEOUT_MS,
  ) {}

  async health(): Promise<{ status: 'ready' | 'unavailable' }> {
    try {
      const response = await this.request('/api/tags');
      const ready =
        Array.isArray(response?.models) &&
        response.models.some(
          (model: { name?: string } | null) => model?.name === this.model,
        );

      return { status: ready ? 'ready' : 'unavailable' };
    } catch {
      return { status: 'unavailable' };
    }
  }

  async generate(prompt: unknown): Promise<{ content: string }> {
    if (
      typeof prompt !== 'string' ||
      !prompt.trim() ||
      Buffer.byteLength(prompt, 'utf8') > MAX_PROMPT_BYTES
    ) {
      throw new OllamaGatewayError('invalid-input');
    }

    const response = await this.request('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        messages: [{ role: 'user', content: prompt }],
        stream: false,
        options: { num_predict: MAX_GENERATION_TOKENS },
      }),
    });

    const content = response?.message?.content;

    if (typeof content !== 'string' || !content.trim()) {
      throw new OllamaGatewayError('unavailable');
    }

    return { content };
  }

  private async request(path: string, init?: RequestInit): Promise<{
    models?: unknown;
    message?: { content?: unknown };
  } | null> {
    if (!this.baseUrl) {
      throw new OllamaGatewayError('unavailable');
    }

    const signal = AbortSignal.timeout(this.timeoutMs);

    try {
      const response = await fetch(new URL(path, this.baseUrl), {
        ...init,
        signal,
        redirect: 'error',
      });

      if (!response.ok) {
        await response.body?.cancel();
        throw new OllamaGatewayError('unavailable');
      }

      return await response.json();
    } catch {
      throw new OllamaGatewayError(signal.aborted ? 'timeout' : 'unavailable');
    }
  }
}
