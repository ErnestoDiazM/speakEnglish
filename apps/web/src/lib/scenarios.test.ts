import { readFileSync } from 'node:fs';
import { LEVELS, SCENARIOS } from '@speak/shared';
import { describe, expect, it } from 'vitest';
import { LEVEL_INFO, SCENARIO_INFO, parseLevel, parseScenario, practiceHref } from './scenarios';

/** persona del prompt de la API por escenario, leida del archivo fuente. */
function apiPersonas(): Record<string, string> {
  const source = readFileSync(
    new URL('../../../api/src/conversation/prompts/scenarios.ts', import.meta.url),
    'utf8',
  );
  const personas: Record<string, string> = {};
  for (const [, id, persona] of source.matchAll(/'?([a-z-]+)'?:\s*\{\s*persona:\s*'([^']+)'/g)) {
    personas[id as string] = persona as string;
  }
  return personas;
}

describe('SCENARIO_INFO', () => {
  it('cubre exactamente los escenarios de @speak/shared', () => {
    expect(Object.keys(SCENARIO_INFO).sort()).toEqual([...SCENARIOS].sort());
  });

  it('el personaje coincide con el nombre de la persona del prompt de la API', () => {
    const personas = apiPersonas();
    expect(Object.keys(personas).sort()).toEqual([...SCENARIOS].sort());
    for (const scenario of SCENARIOS) {
      expect(personas[scenario]?.startsWith(`${SCENARIO_INFO[scenario].character},`)).toBe(true);
    }
  });

  it('cada nivel tiene descripcion y velocidad', () => {
    expect(Object.keys(LEVEL_INFO).sort()).toEqual([...LEVELS].sort());
  });
});

describe('parseScenario / parseLevel / practiceHref', () => {
  it('acepta valores validos y rechaza el resto', () => {
    expect(parseScenario('restaurant')).toBe('restaurant');
    expect(parseScenario('nope')).toBeNull();
    expect(parseScenario(undefined)).toBeNull();
    expect(parseScenario(['restaurant'])).toBeNull();
    expect(parseLevel('C1')).toBe('C1');
    expect(parseLevel('c1')).toBeNull();
  });

  it('arma la ruta de practica', () => {
    expect(practiceHref('small-talk', 'B1')).toBe('/practica?escenario=small-talk&nivel=B1');
  });
});
