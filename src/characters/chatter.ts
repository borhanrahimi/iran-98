/** Conversations by name, as lines in Persian and English. The two speakers take turns, line by line. Each city has its own. */
export type Conversations = Record<string, [persian: string, english: string][]>;

/** Turns per second, and the share of a turn that is spoken. */
const RATE = 0.175, SPOKEN = 0.84;

/** Tells where a conversation has got to: whose turn it is, whether they are speaking, and whether goods change hands. */
export function createChatter(conversations: Conversations) {
  const names = Object.keys(conversations);
  return (name: string, clock: number) => {
    const t = clock * RATE + names.indexOf(name) * 0.37, n = Math.floor(t), lines = conversations[name];
    return { part: n % 2, speaking: t - n < SPOKEN, line: lines[n % lines.length], handing: n % 4 === 3 };
  };
}
