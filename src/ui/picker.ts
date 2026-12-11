import { SCENES } from '../data/scenes.js';
import { chatKey, loadJson } from '../lib/storage.js';
import { parseTranscript } from '../lib/transcript.js';
import { browserStore } from './browser-store.js';
import { el } from './dom.js';

/** The home screen: what salve is, and a card for each scene. */
export function renderPicker(root: HTMLElement): void {
  const store = browserStore();

  const cards = SCENES.map((scene) => {
    const saved = parseTranscript(loadJson(store, chatKey(scene.id)), scene.id);
    const badge = saved?.goalReached ? 'Done ✓' : saved && saved.turns.length > 1 ? 'In progress' : null;
    return el(
      'li',
      {},
      el(
        'a',
        { class: 'scene-card', attrs: { href: `#/scene/${scene.id}` } },
        el('span', { class: 'scene-title', text: scene.title, attrs: { lang: 'la' } }),
        badge && el('span', { class: 'badge', text: badge }),
        el('span', { class: 'scene-subtitle', text: scene.subtitle }),
        el('span', { class: 'scene-goal', text: `Goal: ${scene.task}` }),
      ),
    );
  });

  root.replaceChildren(
    el(
      'main',
      { class: 'picker' },
      el(
        'header',
        { class: 'masthead' },
        el('h1', { class: 'wordmark', text: 'salvē', attrs: { lang: 'la' } }),
        el('p', { class: 'tagline', text: 'Learn Latin by talking to Romans. Pick a scene and say hello.' }),
      ),
      el('ol', { class: 'scene-list' }, ...cards),
      el(
        'p',
        { class: 'fine-print' },
        'Replies are written by an AI (Google Gemini), so they can contain mistakes. Your messages are sent to Google to get each reply; please don’t type personal information. Conversations are saved only in this browser. To share the free daily messages fairly, the server counts messages per visitor using a hash of your IP address (never the address itself), kept for up to a day.',
      ),
    ),
  );
}
