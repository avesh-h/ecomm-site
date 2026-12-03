/**
 * The message at the top of a long form when some fields have problems. Fields that have no
 * place on screen for their own message (e.g. a tampered hidden value) are spelled out here
 * instead, so no error is ever invisible.
 */
export function fixFieldsMessage(fieldErrors: Record<string, string[] | undefined>, shown: readonly string[]) {
  const hidden = Object.entries(fieldErrors)
    .filter(([k, m]) => !shown.includes(k) && m?.length)
    .map(([, m]) => m![0]);
  return hidden.length ? hidden.join(" ") : "Please fix the highlighted fields below.";
}
