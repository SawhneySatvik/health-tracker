/** Holds what has arrived until someone reads it. The sender never waits for the reader. */
export class Pipe<T> {
  private ready: T[] = [];
  private over?: { error?: unknown };
  private wake?: () => void;

  put(item: T) { this.ready.push(item); this.wake?.(); }
  end(error?: unknown) { this.over ??= { error }; this.wake?.(); }

  async next(): Promise<IteratorResult<T, undefined>> {
    while (!this.ready.length && !this.over) await new Promise<void>((r) => { this.wake = r; });
    if (this.ready.length) return { done: false, value: this.ready.shift()! };
    const error = this.over!.error;
    // A failure is told once. After that the stream is simply over.
    this.over = {};
    if (error !== undefined) throw error;
    return { done: true, value: undefined };
  }
}
