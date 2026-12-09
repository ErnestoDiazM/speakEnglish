import { Logger } from '@nestjs/common';
import nock from 'nock';
import { DEFAULT_CHAIN } from './free-models';
import { FreeModelVerifier } from './free-model-verifier.service';

const OPENROUTER_MODEL = 'google/gemma-4-31b-it:free';

function catalog(pricing: Record<string, string> | undefined, id = OPENROUTER_MODEL): object {
  return { data: [{ id, pricing }] };
}

describe('FreeModelVerifier', () => {
  const verifier = new FreeModelVerifier();
  const openrouterOf = (chain: readonly { provider: string }[]): number =>
    chain.filter((e) => e.provider === 'openrouter').length;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    nock.cleanAll();
    jest.restoreAllMocks();
  });

  it('keeps a model whose prompt and completion price are zero', async () => {
    nock('https://openrouter.ai')
      .get('/api/v1/models')
      .reply(200, catalog({ prompt: '0', completion: '0' }));

    const chain = await verifier.retainVerifiedFree(DEFAULT_CHAIN, 1000);

    expect(chain).toEqual([...DEFAULT_CHAIN]);
  });

  it.each([
    ['priced', catalog({ prompt: '0.000001', completion: '0' })],
    ['without pricing', catalog(undefined)],
    ['with blank pricing', catalog({ prompt: '', completion: '' })],
    ['with a priced extra field', catalog({ prompt: '0', completion: '0', request: '0.01' })],
    ['with a non-numeric field', catalog({ prompt: '0', completion: 'free' })],
    ['without a completion price', catalog({ prompt: '0' })],
    ['without a prompt price', catalog({ completion: '0' })],
    ['missing from the catalog', catalog({ prompt: '0', completion: '0' }, 'other/model:free')],
  ])('excludes a model that is %s (fail closed)', async (_name, body) => {
    const scope = nock('https://openrouter.ai').get('/api/v1/models').reply(200, body);

    const chain = await verifier.retainVerifiedFree(DEFAULT_CHAIN, 1000);

    // The catalog must really be read: exclusion alone would also happen on a fetch failure.
    expect(scope.isDone()).toBe(true);
    expect(openrouterOf(chain)).toBe(0);
    expect(chain).toHaveLength(DEFAULT_CHAIN.length - 1);
  });

  it('keeps a model whose extra pricing fields are all zero', async () => {
    nock('https://openrouter.ai')
      .get('/api/v1/models')
      .reply(200, catalog({ prompt: '0', completion: '0', request: '0', image: '0.0' }));

    expect(await verifier.retainVerifiedFree(DEFAULT_CHAIN, 1000)).toEqual([...DEFAULT_CHAIN]);
  });

  it.each([500, 404])('excludes OpenRouter models when the catalog answers %s', async (status) => {
    const scope = nock('https://openrouter.ai').get('/api/v1/models').reply(status, {});

    const chain = await verifier.retainVerifiedFree(DEFAULT_CHAIN, 1000);

    expect(scope.isDone()).toBe(true);
    expect(openrouterOf(chain)).toBe(0);
  });

  it('excludes OpenRouter models when the catalog is unreachable', async () => {
    nock('https://openrouter.ai').get('/api/v1/models').replyWithError('offline');

    expect(openrouterOf(await verifier.retainVerifiedFree(DEFAULT_CHAIN, 1000))).toBe(0);
  });

  it('makes no request when the chain has no OpenRouter model', async () => {
    const withoutOpenrouter = DEFAULT_CHAIN.filter((e) => e.provider !== 'openrouter');

    // No interceptor is registered: any request would be blocked by nock and fail the exclusion.
    await expect(verifier.retainVerifiedFree(withoutOpenrouter, 1000)).resolves.toEqual(
      withoutOpenrouter,
    );
  });
});
