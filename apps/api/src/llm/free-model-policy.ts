/**
 * OpenRouter free-pricing verification can only be skipped outside production:
 * in production it always runs, whatever LLM_VERIFY_FREE_MODELS says.
 */
export function shouldVerifyFreeModels(isProduction: boolean, verifyRequested: boolean): boolean {
  return isProduction || verifyRequested;
}
