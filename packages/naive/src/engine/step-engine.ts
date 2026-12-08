// The engine of a workflow step (EE-254): what decides the step's output. Pure rules that
// packages/naive/src/checks/check-functions.ts enforces and scripts/fill-engines.ts fills by.
//
//   code      a deterministic rule: counts, sums, dates, set differences, schema checks, the gate
//   judge     a classifier within a line a detector calibrates: one of a known set, a yes or no, a level
//   generate  a generative model through the agent harness: new words
//   person    a person: a decision, a value, a commitment or a relationship (EE-179), a one-way door
//
// A rule that can decide it is code. A decision, a value, a commitment, a relationship or a one-way door is a
// person's. One of a known set, a yes or no or a level is a judgment. Only new words are generated, and a
// judgment checks generated words that cite records.

export const ENGINES = ["code", "judge", "generate", "person"] as const;
export type Engine = typeof ENGINES[number];

/**
 * Words that mark arithmetic or a date comparison, which a judgment is weak at and code does exactly. A judge
 * question whose criteria use one is refused. `before` and `after` count only next to a date word or a number,
 * because in plain prose they order the work. Pure.
 */
const ARITHMETIC = /\b(sum|sums|total|totals|count|counts|average|median|percent|percentage|days|date|dates|deadline|overdue)\b|\d\s*%|\b(before|after)\s+(the\s+)?(\d|due|deadline|date|expiry|renewal)/i;
export const arithmeticIn = (text: string): string | null => ARITHMETIC.exec(text)?.[0] ?? null;

/** Words that ask whether two texts are the same, word for word, which code compares exactly. Pure. */
const EQUALITY = /\b(word for word|verbatim|identical to|exactly the same)\b/i;
export const equalityIn = (text: string): string | null => EQUALITY.exec(text)?.[0] ?? null;

/** The words that make a criterion one code settles rather than a judgment: arithmetic, a date, or string equality. Pure. */
export const codeCheckIn = (text: string): string | null => arithmeticIn(text) ?? equalityIn(text);

/** Words that say a step writes words citing records, which a judge step must check after it. Pure. */
const CITES = /\b(cite|cites|cited|citing|citation|citations|quote|quotes|quoted|quoting)\b/i;
export const citesRecords = (text: string): boolean => CITES.test(text);
