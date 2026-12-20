/** Log only generated identifiers and source locations, never error messages. */
export function errorDetails(error: unknown) {
  const stack = error instanceof Error ? error.stack || '' : '';
  const frames = stack
    .split('\n')
    .slice(1)
    .flatMap(line => {
      // Drop function arguments, URL query strings and the exception's message.
      const location = line.match(/(?:\/|\\|\b)([\w.-]+\.(?:ts|js|mjs):\d+:\d+)\)?$/)?.[1];
      return location ? [location] : [];
    })
    .slice(0, 8);
  return {frames};
}
