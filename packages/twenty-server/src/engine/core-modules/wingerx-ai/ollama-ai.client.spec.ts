import { once } from 'node:events';
import { createServer } from 'node:http';
import { type AddressInfo } from 'node:net';

import { OllamaAiClient } from './ollama-ai.client';

describe('OllamaAiClient HTTP integration', () => {
  const model = 'gemma3:4b';
  const prompt = 'Reply with only the word READY.';
  const requests: Array<{ method?: string; body: unknown }> = [];

  const server = createServer(async (request, response) => {
    if (request.url === '/api/tags') {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ models: [{ name: model }] }));
      return;
    }

    if (request.url !== '/api/chat') {
      response.writeHead(404).end();
      return;
    }

    let payload = '';
    request.setEncoding('utf8');
    for await (const chunk of request) {
      payload += chunk;
    }

    const body = JSON.parse(payload);
    requests.push({ method: request.method, body });

    if (body.messages[0].content === 'timeout fixture') {
      return;
    }

    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ message: { content: 'READY\n' } }));
  });

  let baseUrl: string;

  beforeAll(async () => {
    jest.useRealTimers();
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    if (server.listening) {
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
    }
    jest.useFakeTimers();
  });

  it('checks the model and returns the generated reply over HTTP', async () => {
    const client = new OllamaAiClient(baseUrl, model);

    await expect(client.health()).resolves.toEqual({ status: 'ready' });
    await expect(client.generate(prompt)).resolves.toEqual({
      content: 'READY\n',
    });
    expect(requests[0]).toEqual({
      method: 'POST',
      body: {
        model,
        messages: [{ role: 'user', content: prompt }],
        stream: false,
        options: { num_predict: 512 },
      },
    });
  });

  it('returns a timeout when the upstream request stalls', async () => {
    const client = new OllamaAiClient(baseUrl, model, 150);

    await expect(client.generate('timeout fixture')).rejects.toMatchObject({
      code: 'timeout',
    });
  });
});
