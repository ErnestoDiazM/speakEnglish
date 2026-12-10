import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../config/env.validation';
import type { QuotaLimits } from '../quota/quota-limits';
import { QUOTA_LIMITS } from '../quota/quota.service';
import { QuotaModule } from '../quota/quota.module';
import { ExhaustionRegistry } from './exhaustion-registry';
import { shouldVerifyFreeModels } from './free-model-policy';
import { FreeModelVerifier } from './free-model-verifier.service';
import type { ChainEntry } from './free-models';
import { resolveChain } from './llm-chain';
import {
  LLM_BASE_URLS,
  LLM_PROVIDER_NAMES,
  type LlmProviderName,
  parseLlmProviders,
} from './llm-providers';
import {
  LLM_CHAIN,
  LLM_MAX_TOKENS,
  LLM_PROVIDER_REGISTRY,
  LlmRouterService,
} from './llm-router.service';
import type { LlmProvider } from './llm.types';
import { OpenAiCompatibleProvider } from './openai-compatible.provider';

type Config = ConfigService<EnvironmentVariables, true>;

const API_KEY_VARIABLES = {
  groq: 'GROQ_API_KEY',
  gemini: 'GEMINI_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
} as const satisfies Record<LlmProviderName, keyof EnvironmentVariables>;

/** Providers without an API key are simply disabled. */
function buildProviders(config: Config): ReadonlyMap<LlmProviderName, LlmProvider> {
  const providers = new Map<LlmProviderName, LlmProvider>();
  for (const name of LLM_PROVIDER_NAMES) {
    const apiKey = config.get(API_KEY_VARIABLES[name], { infer: true });
    if (apiKey) {
      providers.set(
        name,
        new OpenAiCompatibleProvider({
          name,
          baseURL: LLM_BASE_URLS[name],
          apiKey,
          timeoutMs: config.get('LLM_TIMEOUT_MS', { infer: true }),
        }),
      );
    }
  }
  if (providers.size === 0) {
    new Logger('LlmModule').warn(
      `No LLM provider has an API key (${Object.values(API_KEY_VARIABLES).join(', ')}): chat is unavailable (in production the API refuses to start)`,
    );
  }
  return providers;
}

@Module({
  imports: [QuotaModule],
  providers: [
    ExhaustionRegistry,
    FreeModelVerifier,
    LlmRouterService,
    {
      provide: LLM_PROVIDER_REGISTRY,
      inject: [ConfigService],
      useFactory: buildProviders,
    },
    {
      provide: LLM_MAX_TOKENS,
      inject: [ConfigService],
      useFactory: (config: Config) => config.get('LLM_MAX_TOKENS', { infer: true }),
    },
    {
      // Async: it may query OpenRouter's catalog. Throwing here aborts the app boot.
      provide: LLM_CHAIN,
      inject: [ConfigService, QUOTA_LIMITS, LLM_PROVIDER_REGISTRY, FreeModelVerifier],
      useFactory: async (
        config: Config,
        limits: QuotaLimits,
        providers: ReadonlyMap<LlmProviderName, LlmProvider>,
        verifier: FreeModelVerifier,
      ): Promise<ChainEntry[]> => {
        const logger = new Logger('LlmModule');
        const timeoutMs = config.get('LLM_TIMEOUT_MS', { infer: true });
        const isProduction = config.get('NODE_ENV', { infer: true }) === 'production';
        let chain = resolveChain({
          limits,
          providerOrder: parseLlmProviders(config.get('LLM_PROVIDERS', { infer: true })),
          enabled: new Set(providers.keys()),
          requireProvider: isProduction,
        });
        const verifyRequested = config.get('LLM_VERIFY_FREE_MODELS', { infer: true });
        if (!verifyRequested) {
          logger.warn(
            isProduction
              ? 'LLM_VERIFY_FREE_MODELS=false ignored in production: OpenRouter pricing is always verified'
              : 'OpenRouter free-pricing verification is disabled: models are not checked as free',
          );
        }
        if (shouldVerifyFreeModels(isProduction, verifyRequested)) {
          chain = await verifier.retainVerifiedFree(chain, timeoutMs);
        }
        if (chain.length === 0) {
          logger.warn('No LLM provider available: every chat request will answer 429');
        }
        logger.log(`LLM chain: ${chain.map((e) => `${e.provider}/${e.model}`).join(' -> ')}`);
        return chain;
      },
    },
  ],
  exports: [LlmRouterService, ExhaustionRegistry],
})
export class LlmModule {}
