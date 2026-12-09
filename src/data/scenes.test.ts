import { describe, expect, it } from 'vitest';
import { SCENES, findScene } from './scenes';

describe('the scenes', () => {
  it('have unique, URL-friendly ids', () => {
    const ids = SCENES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it('have every text filled in, trimmed and NFC-normalised', () => {
    for (const scene of SCENES) {
      const texts = [
        scene.title,
        scene.subtitle,
        scene.character,
        scene.setting,
        scene.goal,
        scene.opening.latin,
        scene.opening.english,
        ...scene.focus.flatMap((p) => [p.latin, p.english]),
      ];
      for (const text of texts) {
        expect(text.trim()).toBe(text);
        expect(text).not.toBe('');
        expect(text.normalize('NFC')).toBe(text);
      }
    }
  });

  it('each practise 3 to 10 focus phrases', () => {
    for (const scene of SCENES) {
      expect(scene.focus.length).toBeGreaterThanOrEqual(3);
      expect(scene.focus.length).toBeLessThanOrEqual(10);
    }
  });
});

describe('findScene', () => {
  it('finds a scene by id', () => {
    expect(findScene('in-foro')?.title).toBe('In forō');
  });

  it('returns undefined for an unknown id', () => {
    expect(findScene('mars')).toBeUndefined();
  });
});