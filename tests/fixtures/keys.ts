import { isValidElement, type ReactNode } from "react";

/**
 * Keys that repeat inside one list of children, anywhere in an element tree (components are not expanded).
 * Server rendering never reports these, but the browser does, and React may then reuse the wrong element.
 */
export function duplicateKeys(node: ReactNode): string[] {
  const dups: string[] = [];
  const visit = (n: ReactNode) => {
    if (Array.isArray(n)) {
      const keys = n.filter(isValidElement).map((e) => e.key).filter((k): k is string => k !== null);
      dups.push(...keys.filter((k, i) => keys.indexOf(k) !== i));
      n.forEach(visit);
    } else if (isValidElement(n)) {
      visit((n.props as { children?: ReactNode }).children);
    }
  };
  visit(node);
  return dups;
}
