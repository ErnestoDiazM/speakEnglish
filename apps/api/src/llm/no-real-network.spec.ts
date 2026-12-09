import nock from 'nock';
import OpenAI from 'openai';

describe('test network guard', () => {
  it('blocks any call to a real LLM provider', async () => {
    const client = new OpenAI({
      apiKey: 'test-key-not-real',
      baseURL: 'https://api.groq.com/openai/v1',
      maxRetries: 0,
    });

    await expect(
      client.chat.completions.create({ model: 'openai/gpt-oss-20b', messages: [] }),
    ).rejects.toThrow();
    expect(nock.isActive()).toBe(true);
  });

  it('blocks plain fetch to external hosts', async () => {
    await expect(fetch('https://generativelanguage.googleapis.com/')).rejects.toThrow();
  });
});
