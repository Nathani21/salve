import { describe, expect, it } from 'vitest';
import { sceneIdFromHash } from './routes.js';

describe('sceneIdFromHash', () => {
  it.each<[string, string | null]>([
    ['#/scene/salve-forum', 'salve-forum'],
    ['#/scene/in-foro', 'in-foro'],
    ['#/', null],
    ['', null],
    ['#/scene/', null],
    ['#/scene/Salve', null],
    ['#/scene/in-foro/extra', null],
    ['#/scene/<script>', null],
  ])('%s -> %s', (hash, id) => {
    expect(sceneIdFromHash(hash)).toBe(id);
  });
});
