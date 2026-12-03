/**
 * Cleans text typed by the public: removes invisible characters that can disguise text
 * (control characters, zero-width spaces, right-to-left overrides) and tidies spaces.
 * Keeps ZWJ/ZWNJ (U+200D/U+200C): Indian scripts and emoji need them.
 */
const INVISIBLE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F​‎‏‪-‮⁠-⁤⁦-⁩﻿]/g;

/** One line (names): no line breaks, single spaces. */
export function cleanLine(v: string): string {
  return v.replace(/[\r\n\t]+/g, " ").replace(INVISIBLE, "").replace(/\s{2,}/g, " ").trim();
}

/** Several lines (messages): keeps line breaks, at most one empty line in a row. */
export function cleanMultiline(v: string): string {
  return v
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(INVISIBLE, "")
    .replace(/[  ]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
