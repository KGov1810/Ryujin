export class Part extends EventTarget {
  hidden = false;
  disabled = false;
  textContent = '';
  readonly dataset: Record<string, string> = {};
  readonly children: Part[] = [];
  readonly style = { getPropertyValue: () => '', setProperty: () => {} };
  readonly names = new Set<string>();
  readonly classList = {
    add: (name: string) => this.names.add(name),
    remove: (name: string) => this.names.delete(name),
    contains: (name: string) => this.names.has(name),
    toggle: (name: string, on: boolean) => (on ? this.names.add(name) : this.names.delete(name)),
  };
  private readonly attributes = new Map<string, string>();
  private readonly parts = new Map<string, Part>();

  get childElementCount(): number {
    return this.children.length;
  }

  append(...parts: Part[]): void {
    this.children.push(...parts);
  }

  replaceChildren(...parts: Part[]): void {
    this.children.splice(0, Infinity, ...parts);
  }

  after(): void {}

  focus(): void {}

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  querySelector(selector: string): Part {
    if (!this.parts.has(selector)) this.parts.set(selector, new Part());
    return this.parts.get(selector)!;
  }
}
