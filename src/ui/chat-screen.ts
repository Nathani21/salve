import type { Scene } from '../data/scenes.js';
import { WORDS } from '../data/words.js';
import { LIMITS, type GlossaryEntry } from '../lib/chat.js';
import { lookupWord, tokenize } from '../lib/gloss.js';
import { browserStore, chatKey, loadJson, removeKey, saveJson } from '../lib/storage.js';
import {
  addLearnerTurn,
  addReply,
  currentSuggestions,
  parseTranscript,
  removeLastLearnerTurn,
  requestMessages,
  startTranscript,
  type Transcript,
  type Turn,
} from '../lib/transcript.js';
import { sendChat } from './api.js';
import { el, prefersReducedMotion } from './dom.js';

/**
 * The chat screen for one scene. Returns a function that closes it: a reply that arrives
 * after the visitor has left (or started over) is dropped, never shown on the wrong screen.
 */
export function renderChat(root: HTMLElement, scene: Scene): () => void {
  const store = browserStore();
  const key = chatKey(scene.id);
  let transcript: Transcript = parseTranscript(loadJson(store, key), scene.id) ?? startTranscript(scene);
  let waiting = false;
  /** Increases whenever an answer in flight should be ignored (leaving, starting over, a newer send). */
  let generation = 0;
  let controller: AbortController | null = null;

  const log = el('ol', { class: 'log', attrs: { role: 'log', 'aria-live': 'polite', 'aria-label': 'Conversation' } });
  const status = el('p', { class: 'status', attrs: { role: 'status' } });
  const done = el(
    'p',
    { class: 'goal-done' },
    'Scene complete! You can keep chatting, or ',
    el('a', { text: 'try another scene', attrs: { href: '#/' } }),
    '.',
  );
  const suggestions = el('div', { class: 'suggestions', attrs: { 'aria-label': 'Suggested replies' } });
  const input = el('input', {
    class: 'composer-input',
    attrs: {
      type: 'text',
      lang: 'la',
      maxlength: String(LIMITS.maxMessageLength),
      autocomplete: 'off',
      spellcheck: 'false',
      placeholder: 'Write in Latin…',
      'aria-label': 'Your message',
    },
  });
  const send = el('button', { class: 'send', text: 'Send', attrs: { type: 'submit' } });
  const form = el('form', { class: 'composer' }, input, send);
  const restart = el('button', { class: 'restart', text: 'Start over', attrs: { type: 'button' } });

  root.replaceChildren(
    el(
      'main',
      { class: 'chat' },
      el(
        'header',
        { class: 'chat-head' },
        el('a', { class: 'back', text: '← Scenes', attrs: { href: '#/' } }),
        el(
          'div',
          { class: 'chat-title' },
          el('h1', { text: scene.title, attrs: { lang: 'la' } }),
          el('p', { class: 'chat-goal', text: `Goal: ${scene.task}` }),
        ),
        restart,
      ),
      el('p', { class: 'hint', text: 'Tap a Latin word to see what it means. Stuck? Tap a suggestion, or write in English.' }),
      log,
      el('footer', { class: 'chat-foot' }, status, done, suggestions, form),
    ),
  );

  function save(): void {
    saveJson(store, key, transcript);
  }

  function render(): void {
    log.replaceChildren(...transcript.turns.map(renderTurn));
    done.hidden = !transcript.goalReached;
    suggestions.replaceChildren(
      ...(waiting ? [] : currentSuggestions(transcript)).map((s) => {
        const chip = el(
          'button',
          { class: 'chip', attrs: { type: 'button' } },
          el('span', { class: 'chip-latin', text: s.latin, attrs: { lang: 'la' } }),
          el('span', { class: 'chip-english', text: s.english }),
        );
        chip.addEventListener('click', () => useSuggestion(s.latin));
        return chip;
      }),
    );
    input.disabled = waiting;
    send.disabled = waiting;
    log.lastElementChild?.scrollIntoView({ block: 'end', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function renderTurn(turn: Turn): HTMLLIElement {
    if (turn.role === 'learner') {
      return el(
        'li',
        { class: 'turn learner' },
        el('p', { class: 'speaker', text: 'You' }),
        el('p', { class: 'line', text: turn.text, attrs: { lang: 'la' } }),
        turn.corrections && turn.corrections.length > 0 && renderCorrections(turn),
      );
    }
    return renderCharacterTurn(turn);
  }

  function renderCorrections(turn: Turn): HTMLElement {
    return el(
      'ul',
      { class: 'corrections', attrs: { 'aria-label': 'Corrections' } },
      ...(turn.corrections ?? []).map((c) =>
        el(
          'li',
          {},
          el('del', { text: c.youWrote, attrs: { lang: 'la' } }),
          ' → ',
          el('ins', { text: c.better, attrs: { lang: 'la' } }),
          el('span', { class: 'why', text: c.why }),
        ),
      ),
    );
  }

  function renderCharacterTurn(turn: Turn): HTMLLIElement {
    const glossary: GlossaryEntry[] = turn.glossary ?? [];
    const gloss = el('p', { class: 'gloss', attrs: { 'aria-live': 'polite' } });
    gloss.hidden = true;
    let shownWord: string | null = null;

    const line = el('p', { class: 'line', attrs: { lang: 'la' } });
    for (const token of tokenize(turn.text)) {
      if (!token.isWord) {
        line.append(token.text);
        continue;
      }
      const word = el('button', { class: 'word', text: token.text, attrs: { type: 'button' } });
      word.addEventListener('click', () => {
        if (shownWord === token.text && !gloss.hidden) {
          gloss.hidden = true;
          shownWord = null;
          return;
        }
        shownWord = token.text;
        const entry = lookupWord(token.text, glossary, WORDS);
        const parts: (Node | string)[] = [el('strong', { text: entry?.word ?? token.text, attrs: { lang: 'la' } })];
        if (entry && entry.lemma.toLowerCase() !== entry.word.toLowerCase()) {
          parts.push(el('span', { class: 'lemma', text: ` (${entry.lemma})`, attrs: { lang: 'la' } }));
        }
        parts.push(entry ? ` \u2014 ${entry.meaning}` : ' \u2014 no meaning saved for this word');
        gloss.replaceChildren(...parts);
        gloss.hidden = false;
      });
      line.append(word);
    }

    const english = el('p', { class: 'english', text: turn.translation ?? '' });
    english.hidden = true;
    const toggle = el('button', { class: 'toggle', text: 'Show English', attrs: { type: 'button' } });
    toggle.addEventListener('click', () => {
      english.hidden = !english.hidden;
      toggle.textContent = english.hidden ? 'Show English' : 'Hide English';
    });

    return el(
      'li',
      { class: 'turn character' },
      el('p', { class: 'speaker', text: scene.speaker }),
      line,
      gloss,
      turn.translation ? toggle : null,
      english,
    );
  }

  function useSuggestion(latin: string): void {
    input.value = latin;
    input.focus();
    // "Nōmen mihi est …": select the gap so typing replaces it.
    const gap = latin.indexOf('…');
    if (gap >= 0) input.setSelectionRange(gap, gap + 1);
    else input.setSelectionRange(latin.length, latin.length);
  }

  async function submit(text: string): Promise<void> {
    if (waiting || text.trim() === '') return;
    transcript = addLearnerTurn(transcript, text);
    input.value = '';
    waiting = true;
    status.classList.remove('error');
    status.textContent = `${scene.speaker} is writing…`;
    save();
    render();

    const mine = ++generation;
    controller = new AbortController();
    const result = await sendChat({ sceneId: scene.id, messages: requestMessages(transcript) }, fetch, controller.signal);
    if (mine !== generation) return; // left the scene, started over, or a newer send: ignore this answer

    waiting = false;
    controller = null;
    status.classList.toggle('error', !result.ok);
    if (result.ok) {
      transcript = addReply(transcript, result.value);
      status.textContent = '';
      save();
    } else {
      // Take the message back and put it in the box, so trying again is one tap.
      const undone = removeLastLearnerTurn(transcript);
      if (undone) {
        transcript = undone.transcript;
        input.value = undone.text;
      }
      status.textContent = `${result.error} Your message is back in the box.`;
      save();
    }
    render();
    input.focus();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void submit(input.value);
  });

  restart.addEventListener('click', () => {
    if (!confirm('Start this scene again? Your conversation here will be cleared.')) return;
    generation++;
    controller?.abort();
    controller = null;
    waiting = false;
    transcript = startTranscript(scene);
    removeKey(store, key);
    status.classList.remove('error');
    status.textContent = '';
    input.value = '';
    render();
  });

  // A message saved without an answer (the visitor left before it came) goes back in the box.
  const unanswered = removeLastLearnerTurn(transcript);
  if (unanswered) {
    transcript = unanswered.transcript;
    input.value = unanswered.text;
    save();
  }

  render();
  if (!transcript.goalReached) input.focus();

  return () => {
    generation++;
    controller?.abort();
  };
}
