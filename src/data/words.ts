import type { Word } from '../lib/vocab.js';

/**
 * Starter vocabulary: common beginner words, in the order they are introduced.
 * Macrons mark long vowels. `src/data/words.test.ts` checks every entry.
 */
export const WORDS: readonly Word[] = [
  // Greetings and little words
  { id: 'salve', lemma: 'salvē', pos: 'interjection', meanings: ['hello', 'be well'] },
  { id: 'vale', lemma: 'valē', pos: 'interjection', meanings: ['goodbye', 'farewell'] },
  { id: 'et', lemma: 'et', pos: 'conjunction', meanings: ['and', 'also'] },
  { id: 'sed', lemma: 'sed', pos: 'conjunction', meanings: ['but'] },
  { id: 'non', lemma: 'nōn', pos: 'adverb', meanings: ['not'] },
  { id: 'ego', lemma: 'ego', pos: 'pronoun', meanings: ['I'] },
  { id: 'tu', lemma: 'tū', pos: 'pronoun', meanings: ['you (one person)'] },
  { id: 'in', lemma: 'in', pos: 'preposition', meanings: ['in', 'on', 'into'] },
  { id: 'ad', lemma: 'ad', pos: 'preposition', meanings: ['to', 'towards'] },
  { id: 'cum', lemma: 'cum', pos: 'preposition', meanings: ['with'] },

  // First declension
  { id: 'puella', lemma: 'puella', pos: 'noun', genitive: 'puellae', gender: 'f', declension: 1, meanings: ['girl'] },
  { id: 'femina', lemma: 'fēmina', pos: 'noun', genitive: 'fēminae', gender: 'f', declension: 1, meanings: ['woman'] },
  { id: 'aqua', lemma: 'aqua', pos: 'noun', genitive: 'aquae', gender: 'f', declension: 1, meanings: ['water'] },
  { id: 'via', lemma: 'via', pos: 'noun', genitive: 'viae', gender: 'f', declension: 1, meanings: ['road', 'way'] },
  { id: 'terra', lemma: 'terra', pos: 'noun', genitive: 'terrae', gender: 'f', declension: 1, meanings: ['land', 'earth'] },
  { id: 'vita', lemma: 'vīta', pos: 'noun', genitive: 'vītae', gender: 'f', declension: 1, meanings: ['life'] },
  { id: 'patria', lemma: 'patria', pos: 'noun', genitive: 'patriae', gender: 'f', declension: 1, meanings: ['homeland', 'native land'] },
  { id: 'fortuna', lemma: 'fortūna', pos: 'noun', genitive: 'fortūnae', gender: 'f', declension: 1, meanings: ['fortune', 'luck'] },
  { id: 'insula', lemma: 'īnsula', pos: 'noun', genitive: 'īnsulae', gender: 'f', declension: 1, meanings: ['island'] },
  { id: 'silva', lemma: 'silva', pos: 'noun', genitive: 'silvae', gender: 'f', declension: 1, meanings: ['forest', 'wood'] },
  { id: 'rosa', lemma: 'rosa', pos: 'noun', genitive: 'rosae', gender: 'f', declension: 1, meanings: ['rose'] },
  { id: 'nauta', lemma: 'nauta', pos: 'noun', genitive: 'nautae', gender: 'm', declension: 1, meanings: ['sailor'] },
  { id: 'poeta', lemma: 'poēta', pos: 'noun', genitive: 'poētae', gender: 'm', declension: 1, meanings: ['poet'] },

  // Second declension
  { id: 'amicus', lemma: 'amīcus', pos: 'noun', genitive: 'amīcī', gender: 'm', declension: 2, meanings: ['friend'] },
  { id: 'dominus', lemma: 'dominus', pos: 'noun', genitive: 'dominī', gender: 'm', declension: 2, meanings: ['master', 'lord'] },
  { id: 'servus', lemma: 'servus', pos: 'noun', genitive: 'servī', gender: 'm', declension: 2, meanings: ['slave', 'servant'] },
  { id: 'annus', lemma: 'annus', pos: 'noun', genitive: 'annī', gender: 'm', declension: 2, meanings: ['year'] },
  { id: 'animus', lemma: 'animus', pos: 'noun', genitive: 'animī', gender: 'm', declension: 2, meanings: ['mind', 'spirit', 'courage'] },
  { id: 'deus', lemma: 'deus', pos: 'noun', genitive: 'deī', gender: 'm', declension: 2, meanings: ['god'] },
  { id: 'puer', lemma: 'puer', pos: 'noun', genitive: 'puerī', gender: 'm', declension: 2, meanings: ['boy'] },
  { id: 'ager', lemma: 'ager', pos: 'noun', genitive: 'agrī', gender: 'm', declension: 2, meanings: ['field'] },
  { id: 'vir', lemma: 'vir', pos: 'noun', genitive: 'virī', gender: 'm', declension: 2, meanings: ['man', 'husband'] },
  { id: 'bellum', lemma: 'bellum', pos: 'noun', genitive: 'bellī', gender: 'n', declension: 2, meanings: ['war'] },
  { id: 'donum', lemma: 'dōnum', pos: 'noun', genitive: 'dōnī', gender: 'n', declension: 2, meanings: ['gift'] },
  { id: 'verbum', lemma: 'verbum', pos: 'noun', genitive: 'verbī', gender: 'n', declension: 2, meanings: ['word'] },
  { id: 'caelum', lemma: 'caelum', pos: 'noun', genitive: 'caelī', gender: 'n', declension: 2, meanings: ['sky', 'heaven'] },
  { id: 'oppidum', lemma: 'oppidum', pos: 'noun', genitive: 'oppidī', gender: 'n', declension: 2, meanings: ['town'] },

  // Third declension
  { id: 'rex', lemma: 'rēx', pos: 'noun', genitive: 'rēgis', gender: 'm', declension: 3, meanings: ['king'] },
  { id: 'homo', lemma: 'homō', pos: 'noun', genitive: 'hominis', gender: 'm', declension: 3, meanings: ['person', 'human being'] },
  { id: 'pater', lemma: 'pater', pos: 'noun', genitive: 'patris', gender: 'm', declension: 3, meanings: ['father'] },
  { id: 'mater', lemma: 'māter', pos: 'noun', genitive: 'mātris', gender: 'f', declension: 3, meanings: ['mother'] },
  { id: 'frater', lemma: 'frāter', pos: 'noun', genitive: 'frātris', gender: 'm', declension: 3, meanings: ['brother'] },
  { id: 'soror', lemma: 'soror', pos: 'noun', genitive: 'sorōris', gender: 'f', declension: 3, meanings: ['sister'] },
  { id: 'civis', lemma: 'cīvis', pos: 'noun', genitive: 'cīvis', gender: 'c', declension: 3, meanings: ['citizen'] },
  { id: 'urbs', lemma: 'urbs', pos: 'noun', genitive: 'urbis', gender: 'f', declension: 3, meanings: ['city'] },
  { id: 'lux', lemma: 'lūx', pos: 'noun', genitive: 'lūcis', gender: 'f', declension: 3, meanings: ['light'] },
  { id: 'amor', lemma: 'amor', pos: 'noun', genitive: 'amōris', gender: 'm', declension: 3, meanings: ['love'] },
  { id: 'corpus', lemma: 'corpus', pos: 'noun', genitive: 'corporis', gender: 'n', declension: 3, meanings: ['body'] },
  { id: 'nomen', lemma: 'nōmen', pos: 'noun', genitive: 'nōminis', gender: 'n', declension: 3, meanings: ['name'] },
  { id: 'tempus', lemma: 'tempus', pos: 'noun', genitive: 'temporis', gender: 'n', declension: 3, meanings: ['time'] },

  // Fourth and fifth declension
  { id: 'manus', lemma: 'manus', pos: 'noun', genitive: 'manūs', gender: 'f', declension: 4, meanings: ['hand', 'band (of people)'] },
  { id: 'res', lemma: 'rēs', pos: 'noun', genitive: 'reī', gender: 'f', declension: 5, meanings: ['thing', 'matter', 'affair'] },
  { id: 'dies', lemma: 'diēs', pos: 'noun', genitive: 'diēī', gender: 'm', declension: 5, meanings: ['day'] },

  // Verbs
  { id: 'sum', lemma: 'sum', pos: 'verb', parts: ['sum', 'esse', 'fuī', 'futūrus'], conjugation: 'irregular', meanings: ['to be'] },
  { id: 'possum', lemma: 'possum', pos: 'verb', parts: ['possum', 'posse', 'potuī'], conjugation: 'irregular', meanings: ['to be able', 'can'] },
  { id: 'amo', lemma: 'amō', pos: 'verb', parts: ['amō', 'amāre', 'amāvī', 'amātum'], conjugation: 1, meanings: ['to love', 'to like'] },
  { id: 'laudo', lemma: 'laudō', pos: 'verb', parts: ['laudō', 'laudāre', 'laudāvī', 'laudātum'], conjugation: 1, meanings: ['to praise'] },
  { id: 'voco', lemma: 'vocō', pos: 'verb', parts: ['vocō', 'vocāre', 'vocāvī', 'vocātum'], conjugation: 1, meanings: ['to call'] },
  { id: 'ambulo', lemma: 'ambulō', pos: 'verb', parts: ['ambulō', 'ambulāre', 'ambulāvī', 'ambulātum'], conjugation: 1, meanings: ['to walk'] },
  { id: 'habito', lemma: 'habitō', pos: 'verb', parts: ['habitō', 'habitāre', 'habitāvī', 'habitātum'], conjugation: 1, meanings: ['to live (in a place)', 'to dwell'] },
  { id: 'do', lemma: 'dō', pos: 'verb', parts: ['dō', 'dare', 'dedī', 'datum'], conjugation: 1, meanings: ['to give'] },
  { id: 'video', lemma: 'videō', pos: 'verb', parts: ['videō', 'vidēre', 'vīdī', 'vīsum'], conjugation: 2, meanings: ['to see'] },
  { id: 'habeo', lemma: 'habeō', pos: 'verb', parts: ['habeō', 'habēre', 'habuī', 'habitum'], conjugation: 2, meanings: ['to have', 'to hold'] },
  { id: 'moneo', lemma: 'moneō', pos: 'verb', parts: ['moneō', 'monēre', 'monuī', 'monitum'], conjugation: 2, meanings: ['to warn', 'to advise'] },
  { id: 'timeo', lemma: 'timeō', pos: 'verb', parts: ['timeō', 'timēre', 'timuī'], conjugation: 2, meanings: ['to fear', 'to be afraid'] },
  { id: 'duco', lemma: 'dūcō', pos: 'verb', parts: ['dūcō', 'dūcere', 'dūxī', 'ductum'], conjugation: 3, meanings: ['to lead'] },
  { id: 'scribo', lemma: 'scrībō', pos: 'verb', parts: ['scrībō', 'scrībere', 'scrīpsī', 'scrīptum'], conjugation: 3, meanings: ['to write'] },
  { id: 'lego', lemma: 'legō', pos: 'verb', parts: ['legō', 'legere', 'lēgī', 'lēctum'], conjugation: 3, meanings: ['to read', 'to choose'] },
  { id: 'mitto', lemma: 'mittō', pos: 'verb', parts: ['mittō', 'mittere', 'mīsī', 'missum'], conjugation: 3, meanings: ['to send'] },
  { id: 'capio', lemma: 'capiō', pos: 'verb', parts: ['capiō', 'capere', 'cēpī', 'captum'], conjugation: '3io', meanings: ['to take', 'to capture'] },
  { id: 'audio', lemma: 'audiō', pos: 'verb', parts: ['audiō', 'audīre', 'audīvī', 'audītum'], conjugation: 4, meanings: ['to hear', 'to listen'] },
  { id: 'venio', lemma: 'veniō', pos: 'verb', parts: ['veniō', 'venīre', 'vēnī', 'ventum'], conjugation: 4, meanings: ['to come'] },

  // Adjectives
  { id: 'bonus', lemma: 'bonus', pos: 'adjective', forms: ['bonus', 'bona', 'bonum'], meanings: ['good'] },
  { id: 'malus', lemma: 'malus', pos: 'adjective', forms: ['malus', 'mala', 'malum'], meanings: ['bad', 'evil'] },
  { id: 'magnus', lemma: 'magnus', pos: 'adjective', forms: ['magnus', 'magna', 'magnum'], meanings: ['big', 'great'] },
  { id: 'parvus', lemma: 'parvus', pos: 'adjective', forms: ['parvus', 'parva', 'parvum'], meanings: ['small', 'little'] },
  { id: 'multus', lemma: 'multus', pos: 'adjective', forms: ['multus', 'multa', 'multum'], meanings: ['much', 'many'] },
  { id: 'novus', lemma: 'novus', pos: 'adjective', forms: ['novus', 'nova', 'novum'], meanings: ['new'] },
  { id: 'laetus', lemma: 'laetus', pos: 'adjective', forms: ['laetus', 'laeta', 'laetum'], meanings: ['happy', 'glad'] },
  { id: 'longus', lemma: 'longus', pos: 'adjective', forms: ['longus', 'longa', 'longum'], meanings: ['long'] },
  { id: 'omnis', lemma: 'omnis', pos: 'adjective', forms: ['omnis', 'omne'], meanings: ['all', 'every'] },
  { id: 'fortis', lemma: 'fortis', pos: 'adjective', forms: ['fortis', 'forte'], meanings: ['brave', 'strong'] },
];