/**
 * Role-play scenes. `character`, `setting` and `goal` are written for the AI's instructions;
 * `title`, `subtitle` and `opening` are shown to the learner. Macrons mark long vowels.
 * `src/data/scenes.test.ts` checks every scene.
 */

export interface Phrase {
  latin: string;
  english: string;
}

export interface Scene {
  /** Lowercase with hyphens; used in the URL and in requests. */
  id: string;
  /** Latin title shown on the scene card. */
  title: string;
  /** One line in English under the title. */
  subtitle: string;
  /** Who the AI plays. */
  character: string;
  /** Where and when the scene happens. */
  setting: string;
  /** What the learner has to do; the AI sets goalReached when it is done. */
  goal: string;
  /** The character's first line, shown before the learner types anything. */
  opening: Phrase;
  /** Words and phrases this scene practises, shown as hints and given to the AI. */
  focus: Phrase[];
}

export const SCENES: readonly Scene[] = [
  {
    id: 'salve-forum',
    title: 'Salvē!',
    subtitle: 'Meet Marcus in the Forum',
    character: 'Mārcus, a friendly young Roman merchant who likes meeting new people',
    setting: 'the Forum in Rome on a busy, sunny morning',
    goal: 'The learner tells Mārcus their name, answers how they are, and says goodbye.',
    opening: { latin: 'Salvē! Ego sum Mārcus. Quid est nōmen tibi?', english: 'Hello! I am Marcus. What is your name?' },
    focus: [
      { latin: 'salvē', english: 'hello' },
      { latin: 'nōmen mihi est …', english: 'my name is …' },
      { latin: 'quōmodo valēs?', english: 'how are you?' },
      { latin: 'bene', english: 'well' },
      { latin: 'et tū?', english: 'and you?' },
      { latin: 'valē', english: 'goodbye' },
    ],
  },
  {
    id: 'in-foro',
    title: 'In forō',
    subtitle: 'Buy bread from Iūlia at the market',
    character: 'Iūlia, a cheerful baker who sells bread at a stall in the market',
    setting: 'a market stall in the Forum, with warm loaves of bread on the table',
    goal: 'The learner asks for two loaves of bread, asks the price, and pays.',
    opening: { latin: 'Salvē! Pānem bonum habeō. Quid vīs?', english: 'Hello! I have good bread. What do you want?' },
    focus: [
      { latin: 'pānis', english: 'bread' },
      { latin: 'volō', english: 'I want' },
      { latin: 'ūnus, duo, trēs', english: 'one, two, three' },
      { latin: 'quantī?', english: 'how much?' },
      { latin: 'assēs', english: 'coins (asses)' },
      { latin: 'grātiās tibi', english: 'thank you' },
    ],
  },
  {
    id: 'in-ludo',
    title: 'In lūdō',
    subtitle: 'Answer the strict teacher at school',
    character: 'the magister, a strict but fair schoolteacher who asks short questions',
    setting: 'a small school (lūdus) in Rome, early in the morning',
    goal: 'The learner answers three of the teacher\'s questions in Latin.',
    opening: { latin: 'Salvē! Ego sum magister. Prīma quaestiō: estne aqua bona?', english: 'Hello! I am the teacher. First question: is water good?' },
    focus: [
      { latin: 'ita', english: 'yes' },
      { latin: 'minimē', english: 'no' },
      { latin: 'est', english: 'is' },
      { latin: 'nōn est', english: 'is not' },
      { latin: 'nesciō', english: 'I don\'t know' },
      { latin: 'magister', english: 'teacher' },
    ],
  },
];

/** The scene with this id, if there is one. */
export function findScene(id: string): Scene | undefined {
  return SCENES.find((scene) => scene.id === id);
}