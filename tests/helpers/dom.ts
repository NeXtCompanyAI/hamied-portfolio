/** Small DOM lookup helpers that fail loudly instead of returning null. */

export function requireElement<T extends Element = HTMLElement>(
  root: ParentNode,
  selector: string,
): T {
  const element = root.querySelector<T>(selector);
  if (element === null) {
    throw new Error(`Expected to find an element matching "${selector}"`);
  }
  return element;
}

export function requireById<T extends Element = HTMLElement>(root: ParentNode, id: string): T {
  const element = root.querySelector<T>(`#${id}`);
  if (element === null) {
    throw new Error(`Expected to find an element with id "${id}"`);
  }
  return element;
}

export function attribute(element: Element, name: string): string {
  const value = element.getAttribute(name);
  if (value === null) {
    throw new Error(`Expected <${element.tagName.toLowerCase()}> to have a "${name}" attribute`);
  }
  return value;
}
