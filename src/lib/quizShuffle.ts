export interface McqLike {
  options: string[];
  correctIndex: number;
}

/**
 * Fisher-Yates unbiased shuffle returning a new array.
 */
export function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Shuffles the answer options of a single MCQ and remaps `correctIndex` accurately,
 * even if duplicate option text exists.
 */
export function shuffleMcqOptions<T extends McqLike>(question: T): T {
  const opts = Array.isArray(question.options) ? question.options : [];
  if (opts.length <= 1) {
    return { ...question, options: [...opts] };
  }
  const safeCorrectIdx = Math.max(0, Math.min(opts.length - 1, question.correctIndex));
  const tagged = opts.map((text, idx) => ({
    text,
    isCorrect: idx === safeCorrectIdx,
  }));
  const shuffled = shuffleArray(tagged);
  const nextCorrectIndex = Math.max(
    0,
    shuffled.findIndex((item) => item.isCorrect)
  );
  return {
    ...question,
    options: shuffled.map((item) => item.text),
    correctIndex: nextCorrectIndex,
  };
}

/**
 * Shuffles both the order of MCQ questions and each question's answer options.
 */
export function shuffleMcqList<T extends McqLike>(questions: readonly T[]): T[] {
  return shuffleArray(questions).map((q) => shuffleMcqOptions(q));
}
