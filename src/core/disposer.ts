export class Disposer {
  private fns: (() => void)[] = [];

  add(fn: () => void): () => void {
    this.fns.push(fn);
    return fn;
  }

  dispose(): void {
    const fns = this.fns;
    this.fns = [];
    let failure: { err: unknown } | null = null;
    // Every cleanup runs even if one throws, so nothing a rule registered is left attached.
    for (let i = fns.length - 1; i >= 0; i--) {
      try {
        fns[i]?.();
      } catch (err) {
        failure ??= { err };
      }
    }
    if (failure) throw failure.err;
  }
}
