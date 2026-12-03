// Original, tiny B2 fixtures (not exam content), built to the shape of the B2 exam-spec slots.
// There is no B2 content in content/ yet; these let the tests exercise the B2 formats.

export const B2_LISTENING_MC_ID = 'b2-listening-multiple-choice-0001';
export const B2_READING_MATCHING_ID = 'b2-reading-matching-0001';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const source = { origin: 'original', author: 'Claude Code' };

/** listening-2 of B2: 10 multiple-choice items with 3 options each, audio stimulus. */
export function b2ListeningMultipleChoice(): Record<string, unknown> {
  return {
    id: B2_LISTENING_MC_ID,
    level: 'B2',
    activity: 'listening',
    slot: 'listening-2',
    topic: 'travel',
    title: 'Listen and choose',
    instructions: 'Choose the correct answer (A, B or C).',
    source,
    stimulus: {
      kind: 'audio',
      script: [
        { speaker: 'Ann', voice: 'en_GB-fixture', text: 'Hello, are you ready for the trip?' },
        { speaker: 'Bob', voice: 'en_US-fixture', text: 'Yes, I packed my bag last night.' },
      ],
      audio: `content-audio/b2/${B2_LISTENING_MC_ID}.opus`,
      durationSeconds: 4,
      scriptHash: 'c22d6b062e15964f159b77a1c0741bc1a758cb24c1892e7db66580a6edf41aa3',
    },
    type: 'multiple-choice',
    items: Array.from({ length: 10 }, (_, i) => ({
      id: String(i + 1),
      prompt: `Question ${i + 1}: what does the speaker say?`,
      options: ['A', 'B', 'C'].map((id) => ({ id, text: `Statement ${id}${i + 1}` })),
      answer: ['A', 'B', 'C'][i % 3],
      explanation: `The speaker says statement ${i + 1}.`,
    })),
  };
}

/** reading-2 of B2: 10 items, 5 reusable options; some options are the key of several items. */
export function b2ReadingMatching(): Record<string, unknown> {
  const keys = ['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D', 'E', 'A'];
  return {
    id: B2_READING_MATCHING_ID,
    level: 'B2',
    activity: 'reading',
    slot: 'reading-2',
    topic: 'work',
    title: 'Read and match',
    instructions:
      'Match each statement with a speaker (A-E). A speaker can be chosen more than once.',
    source,
    stimulus: {
      kind: 'text',
      title: 'Five opinions',
      paragraphs: [{ text: 'Five people talk about their jobs.' }],
    },
    type: 'matching',
    reusableOptions: true,
    options: LETTERS.map((id) => ({ id, text: `Speaker ${id}` })),
    items: keys.map((answer, i) => ({
      id: String(i + 1),
      prompt: `Statement ${i + 1}`,
      answer,
      explanation: `Statement ${i + 1} is what Speaker ${answer} says.`,
    })),
  };
}

export const b2FixtureFiles: Record<string, unknown> = {
  [`/content/b2/listening/${B2_LISTENING_MC_ID}.json`]: b2ListeningMultipleChoice(),
  [`/content/b2/reading/${B2_READING_MATCHING_ID}.json`]: b2ReadingMatching(),
};
