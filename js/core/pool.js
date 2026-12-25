// Fixed-capacity-friendly object pool. Active items are kept in a dense array so the
// hot loop can iterate without holes; releaseAt() swaps with the tail (order is irrelevant).
export class Pool {
  constructor(factory) {
    this.factory = factory;
    this.free = [];
    this.active = [];
  }

  acquire() {
    const item = this.free.pop() || this.factory();
    this.active.push(item);
    return item;
  }

  releaseAt(i) {
    const a = this.active;
    const item = a[i];
    const last = a.pop();
    if (i < a.length) a[i] = last;
    this.free.push(item);
  }

  clear() {
    while (this.active.length) this.free.push(this.active.pop());
  }

  get size() {
    return this.active.length + this.free.length;
  }
}
