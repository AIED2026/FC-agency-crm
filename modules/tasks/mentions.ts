/**
 * Extracts @mentions from a comment. Mentions use the email local part or a
 * hyphenated name, e.g. "@priya" or "@john-smith". Returns unique, lower-cased handles.
 */
export function extractMentions(text: string): string[] {
  const handles = new Set<string>();
  for (const match of text.matchAll(/(?:^|[^\w@])@([a-z0-9][a-z0-9._-]{0,63})/gi)) {
    handles.add(match[1].replace(/[._-]+$/, "").toLowerCase());
  }
  return [...handles];
}
