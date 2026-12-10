import { describe, expect, it } from 'vitest';

/**
 * Vercel compiles each function file separately and runs it as an ES module, where
 * `import './x'` fails at runtime (ERR_MODULE_NOT_FOUND) and only `import './x.js'` works.
 * The deploy still goes green, so this test catches a missing extension in CI instead.
 */
const SOURCES = import.meta.glob(['/api/**/*.ts', '/src/**/*.ts', '!/src/**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const RELATIVE_IMPORT = /\bfrom\s+['"](\.{1,2}\/[^'"]+)['"]/g;

describe('relative imports', () => {
  it('finds the source files', () => {
    expect(Object.keys(SOURCES)).toContain('/api/chat.ts');
    expect(Object.keys(SOURCES)).toContain('/src/lib/chat.ts');
  });

  it('all end in an extension (.js for code), so they work on Vercel', () => {
    const missing = Object.entries(SOURCES).flatMap(([file, text]) =>
      [...text.matchAll(RELATIVE_IMPORT)]
        .map((match) => match[1]!)
        .filter((path) => !/\.[a-z]+$/.test(path) || path.endsWith('.ts'))
        .map((path) => `${file}: ${path}`),
    );
    expect(missing).toEqual([]);
  });
});
