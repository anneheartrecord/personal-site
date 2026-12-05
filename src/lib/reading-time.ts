const CJK_CHARACTER = /[㐀-鿿豈-﫿]/g;
const LATIN_WORD = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g;

/**
 * Estimates reading time for a Markdown post that mixes Chinese and English.
 *
 * Code blocks, HTML tags and link targets are dropped first, then Chinese is
 * counted at ~400 characters a minute and English at ~230 words a minute.
 *
 * @param markdown - Raw Markdown body of the post.
 * @returns Estimated reading time in whole minutes, never below 1.
 */
export function getReadingMinutes(markdown: string): number {
  const prose = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\]\([^)]*\)/g, "]");
  const cjkCount = prose.match(CJK_CHARACTER)?.length ?? 0;
  const wordCount = prose.replace(CJK_CHARACTER, " ").match(LATIN_WORD)?.length ?? 0;
  return Math.max(1, Math.round(cjkCount / 400 + wordCount / 230));
}
