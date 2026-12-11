/**
 * Matcher for `getByText` that finds the innermost element whose whole text is `text`, even when the text is split
 * across child spans (folio con prefijo atenuado: `<span>OV-</span>34`). Plain `getByText("OV-34")` only reads an
 * element's own text nodes and would miss it.
 */
export const byFullText = (text: string) => (_content: string, element: Element | null): boolean =>
    !!element
    && element.textContent === text
    && ![...element.children].some((child) => child.textContent === text)
