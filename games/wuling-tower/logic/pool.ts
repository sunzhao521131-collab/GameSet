/** 极简对象池：预创建、循环使用，避免战斗中产生垃圾 */
export class Pool<T> {
  readonly items: readonly T[];

  constructor(size: number, factory: (index: number) => T) {
    const items: T[] = [];
    for (let i = 0; i < size; i += 1) items.push(factory(i));
    this.items = items;
  }

  /** 取一个空闲对象；池满返回 null（调用方按丢弃处理） */
  obtain(): T | null {
    for (const item of this.items) {
      if (!this.isBusy(item)) return item;
    }
    return null;
  }

  /** 子类/调用方用标记函数判断占用；这里用最通用的「对象上有 active 字段」约定 */
  private isBusy(item: T): boolean {
    const flag = (item as { active?: boolean }).active;
    return flag === true;
  }

  forEachBusy(fn: (item: T) => void): void {
    for (const item of this.items) {
      if (this.isBusy(item)) fn(item);
    }
  }
}
