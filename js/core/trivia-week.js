// Weekly trivia launches Dec 27. Previous daily records keep their original dates and scores.
export function triviaDate(now = new Date()) {
  const launch = new Date(2026, 11, 27);
  if (now < launch) return now;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
  return monday < launch ? launch : monday;
}
export function nextTriviaReset(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((8 - now.getDay()) % 7 || 7));
}
