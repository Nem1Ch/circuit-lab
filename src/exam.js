// Пробный экзамен: 10 случайных вопросов из банка вопросов по лекциям.
// Вариант ответа — краткий эталон этого вопроса, неверные варианты — краткие ответы
// на другие вопросы (сначала из той же темы, чтобы было не слишком просто).
// Чистые функции без DOM — проверяются в tests/.

export const EXAM_SIZE = 10;
export const EXAM_SECONDS = 15 * 60;
export const OPTIONS = 4;

export function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// В экзамен берём только вопросы, ответ на которые полностью есть в лекциях
export const examPool = (questions) => questions.filter(q => q.sourceCoverage === 'полностью');

export function buildExam(questions, { size = EXAM_SIZE, rng = Math.random } = {}) {
  const pool = examPool(questions);
  return shuffle(pool, rng).slice(0, size).map(q => {
    const others = questions.filter(o => o.id !== q.id && o.shortAnswer !== q.shortAnswer);
    const same = shuffle(others.filter(o => o.topic === q.topic), rng);
    const rest = shuffle(others.filter(o => o.topic !== q.topic), rng);
    const wrong = [...same, ...rest].slice(0, OPTIONS - 1).map(o => o.id);
    return { id: q.id, options: shuffle([q.id, ...wrong], rng) };
  });
}

// answers: { [questionId]: выбранный id варианта }
export function scoreExam(exam, answers) {
  return exam.filter(item => answers[item.id] === item.id).length;
}

export function grade(score, total = EXAM_SIZE) {
  const p = score / total;
  if (p >= 0.9) return 'excellent';
  if (p >= 0.7) return 'good';
  if (p >= 0.5) return 'pass';
  return 'fail';
}

export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
