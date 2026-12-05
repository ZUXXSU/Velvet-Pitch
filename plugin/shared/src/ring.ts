export class RingBuffer<T> {
  private items: T[] = [];

  constructor(private readonly capacity: number) {}

  push(item: T): T {
    this.items.push(item);
    if (this.items.length > this.capacity) this.items.splice(0, this.items.length - this.capacity);
    return item;
  }

  all(): T[] {
    return [...this.items];
  }

  latest(limit: number): T[] {
    return this.items.slice(-Math.max(0, limit)).reverse();
  }

  filter(fn: (item: T) => boolean): T[] {
    return this.items.filter(fn);
  }

  find(fn: (item: T) => boolean): T | undefined {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]!;
      if (fn(it)) return it;
    }
    return undefined;
  }

  clear(): void {
    this.items = [];
  }

  replace(items: T[]): void {
    this.items = items.slice(-this.capacity);
  }

  get size(): number {
    return this.items.length;
  }
}
