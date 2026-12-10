import { describe, expect, it } from 'vitest';
import { AudioStore } from './audio-store';

function setup(limit = 8) {
  const revoked: string[] = [];
  let n = 0;
  const store = new AudioStore(
    { createObjectURL: () => `blob:${++n}`, revokeObjectURL: (url) => revoked.push(url) },
    limit,
  );
  return { store, revoked };
}

const blob = new Blob(['a']);

describe('AudioStore', () => {
  it('revoca la grabacion en espera cuando se reemplaza o se descarta', () => {
    const { store, revoked } = setup();
    store.stage(blob, 3);
    store.stage(blob, 4);
    expect(revoked).toEqual(['blob:1']);
    store.discardStaged();
    expect(revoked).toEqual(['blob:1', 'blob:2']);
  });

  it('conserva como maximo 8 y revoca las mas antiguas', () => {
    const { store, revoked } = setup();
    const evicted = [];
    for (let i = 0; i < 9; i += 1) {
      store.stage(blob, i);
      evicted.push(...store.commit().evicted);
    }
    expect(evicted.map((a) => a.url)).toEqual(['blob:1']);
    expect(revoked).toEqual(['blob:1']);
  });

  it('commit sin audio en espera no hace nada', () => {
    const { store } = setup();
    expect(store.commit()).toEqual({ audio: null, evicted: [] });
  });

  it('revokeAll libera todo, incluido lo que esta en espera', () => {
    const { store, revoked } = setup();
    store.stage(blob, 1);
    store.commit();
    store.stage(blob, 2);
    store.revokeAll();
    expect(revoked.sort()).toEqual(['blob:1', 'blob:2']);
  });

  it('release revoca un audio conservado', () => {
    const { store, revoked } = setup();
    const audio = store.stage(blob, 1);
    store.commit();
    store.release(audio);
    expect(revoked).toEqual(['blob:1']);
  });
});
