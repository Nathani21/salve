import { describe, expect, it } from 'vitest';
import { findScene } from '../data/scenes.js';
import { LIMITS, type ChatReply } from './chat.js';
import {
  MAX_SAVED_TURNS,
  addLearnerTurn,
  addReply,
  currentSuggestions,
  parseTranscript,
  removeLastLearnerTurn,
  requestMessages,
  startTranscript,
} from './transcript.js';

const scene = findScene('salve-forum')!;

const reply: ChatReply = {
  reply: 'Salvē, Nathaniel! Quōmodo valēs?',
  translation: 'Hello, Nathaniel! How are you?',
  corrections: [{ youWrote: 'Nomen mihi es', better: 'Nōmen mihi est', why: '"est" means "is".' }],
  glossary: [{ word: 'valēs', lemma: 'valeō', meaning: 'to be well' }],
  suggestions: [{ latin: 'Bene valeō.', english: 'I am well.' }],
  goalReached: false,
};

describe('startTranscript', () => {
  it("opens with the character's line and the scene's starters", () => {
    const t = startTranscript(scene);
    expect(t.sceneId).toBe('salve-forum');
    expect(t.goalReached).toBe(false);
    expect(t.turns).toEqual([
      {
        role: 'character',
        text: scene.opening.latin,
        translation: scene.opening.english,
        glossary: [],
        suggestions: scene.starters,
      },
    ]);
    expect(currentSuggestions(t)).toEqual(scene.starters);
  });
});

describe('a conversation', () => {
  const asked = addLearnerTurn(startTranscript(scene), '  Nomen mihi es Nathaniel  ');
  const answered = addReply(asked, reply);

  it('adds the learner line, trimmed, and offers no suggestions while waiting', () => {
    expect(asked.turns[1]).toEqual({ role: 'learner', text: 'Nomen mihi es Nathaniel' });
    expect(currentSuggestions(asked)).toEqual([]);
  });

  it("puts the reply's corrections on the learner line and adds the character line", () => {
    expect(answered.turns[1]?.corrections).toEqual(reply.corrections);
    expect(answered.turns[2]).toEqual({
      role: 'character',
      text: reply.reply,
      translation: reply.translation,
      glossary: reply.glossary,
      suggestions: reply.suggestions,
    });
    expect(currentSuggestions(answered)).toEqual(reply.suggestions);
  });

  it('never changes the transcript it was given', () => {
    expect(asked.turns.length).toBe(2);
    expect(asked.turns[1]?.corrections).toBeUndefined();
  });

  it('remembers once the goal was reached', () => {
    const done = addReply(addLearnerTurn(answered, 'Valē!'), { ...reply, goalReached: true });
    expect(done.goalReached).toBe(true);
    const after = addReply(addLearnerTurn(done, 'Salvē iterum!'), reply);
    expect(after.goalReached).toBe(true);
  });

  it('sends only role and text, oldest first', () => {
    expect(requestMessages(answered)).toEqual([
      { role: 'character', text: scene.opening.latin },
      { role: 'learner', text: 'Nomen mihi es Nathaniel' },
      { role: 'character', text: reply.reply },
    ]);
  });

  it('sends at most the request limit of messages', () => {
    let t = startTranscript(scene);
    for (let i = 0; i < 20; i++) t = addReply(addLearnerTurn(t, `Salvē ${i}`), reply);
    expect(requestMessages(t).length).toBe(LIMITS.maxMessages);
  });

  it('rejects empty learner text', () => {
    expect(() => addLearnerTurn(asked, '   ')).toThrow(RangeError);
  });
});

describe('removeLastLearnerTurn', () => {
  it('takes back the last learner line and returns its text', () => {
    const asked = addLearnerTurn(startTranscript(scene), 'Salvē!');
    expect(removeLastLearnerTurn(asked)).toEqual({ transcript: startTranscript(scene), text: 'Salvē!' });
  });

  it('does nothing when the character spoke last', () => {
    expect(removeLastLearnerTurn(startTranscript(scene))).toBe(null);
  });
});

describe('keeping long conversations small', () => {
  it(`keeps at most ${MAX_SAVED_TURNS} turns, dropping the oldest`, () => {
    let t = startTranscript(scene);
    for (let i = 0; i < MAX_SAVED_TURNS; i++) t = addReply(addLearnerTurn(t, `Salvē ${i}`), reply);
    expect(t.turns.length).toBe(MAX_SAVED_TURNS);
    expect(t.turns[t.turns.length - 1]?.text).toBe(reply.reply);
  });
});

describe('parseTranscript', () => {
  const saved = addReply(addLearnerTurn(startTranscript(scene), 'Nomen mihi es Nathaniel'), reply);

  it('reads back a saved conversation exactly (through JSON, like localStorage)', () => {
    expect(parseTranscript(JSON.parse(JSON.stringify(saved)), 'salve-forum')).toEqual(saved);
  });

  it.each<[string, unknown]>([
    ['nothing', null],
    ['a string', 'hello'],
    ['another scene', { ...saved, sceneId: 'in-foro' }],
    ['no goalReached', { ...saved, goalReached: 'yes' }],
    ['no turns', { ...saved, turns: [] }],
    ['turns not a list', { ...saved, turns: {} }],
    ['an unknown role', { ...saved, turns: [{ role: 'admin', text: 'x' }] }],
    ['an empty line', { ...saved, turns: [{ role: 'learner', text: ' ' }] }],
    ['a learner line too long', { ...saved, turns: [{ role: 'learner', text: 'a'.repeat(LIMITS.maxMessageLength + 1) }] }],
    ['a character line too long', { ...saved, turns: [{ role: 'character', text: 'a'.repeat(LIMITS.maxReplyLength + 1), glossary: [], suggestions: [] }] }],
    ['a glossary that is not a list', { ...saved, turns: [{ role: 'character', text: 'Salvē', glossary: 'x', suggestions: [] }] }],
    ['corrections that are not a list', { ...saved, turns: [{ role: 'learner', text: 'Salvē', corrections: 'x' }] }],
    ['too many turns', { ...saved, turns: Array.from({ length: MAX_SAVED_TURNS + 1 }, () => ({ role: 'learner', text: 'x' })) }],
  ])('rejects %s', (_, data) => {
    expect(parseTranscript(data, 'salve-forum')).toBe(null);
  });

  it('drops broken list items but keeps the conversation', () => {
    const data = { ...saved, turns: [{ role: 'character', text: 'Salvē', glossary: [null, { word: 'salvē' }], suggestions: [] }] };
    expect(parseTranscript(data, 'salve-forum')?.turns[0]?.glossary).toEqual([]);
  });
});
