// POST /api/chat on Vercel. Thin on purpose: the logic is in src/server/chat-handler.ts,
// which is tested with a fake Gemini and fake limits. Relative imports need ".js" (Vercel
// compiles each file separately, and without the extension Node can't find the module).
import { handleChat } from '../src/server/chat-handler.js';
import { DEFAULT_MODEL } from '../src/server/gemini.js';
import { rateLimitConfig } from '../src/server/limits.js';
import { upstashLimits } from '../src/server/upstash-limits.js';

// Vercel's Node runtime provides process.env; declared here so the site's tsconfig
// doesn't need Node's types.
declare const process: { env: Record<string, string | undefined> };

// Built once per warm function instance, so Upstash's in-memory cache is reused.
const config = rateLimitConfig(process.env);
const limits = config.kind === 'upstash' ? upstashLimits(config.url, config.token) : config.kind === 'off' ? [] : 'missing';

export default {
  async fetch(request: Request): Promise<Response> {
    return handleChat(request, {
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || DEFAULT_MODEL,
      fetch,
      limits,
    });
  },
};
