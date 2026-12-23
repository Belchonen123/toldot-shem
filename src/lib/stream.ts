// Reads a response line by line while it is still downloading.

/** The lines of a response body, in order, each given as soon as it is complete. */
export async function* linesOf(res: Response): AsyncGenerator<string> {
  if (!res.body) { yield* (await res.text()).split('\n'); return; }
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');   // keeps a letter whole when a chunk ends inside it
  let rest = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    rest += decoder.decode(value, { stream: true });
    let end = rest.indexOf('\n');
    if (end < 0) continue;
    let start = 0;
    while (end >= 0) {
      yield rest.slice(start, end);
      start = end + 1;
      end = rest.indexOf('\n', start);
    }
    rest = rest.slice(start);
  }
  rest += decoder.decode();
  yield rest;
}
