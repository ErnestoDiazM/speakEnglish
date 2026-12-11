import { describe, expect, it } from 'vitest';
import { formatWait } from './format';

describe('formatWait', () => {
  it('segundos hasta 2 minutos y minutos redondeados hacia arriba despues', () => {
    expect(formatWait(12)).toBe('12 s');
    expect(formatWait(119)).toBe('119 s');
    expect(formatWait(120)).toBe('2 min');
    expect(formatWait(3541)).toBe('60 min');
    expect(formatWait(-3)).toBe('0 s');
  });
});
