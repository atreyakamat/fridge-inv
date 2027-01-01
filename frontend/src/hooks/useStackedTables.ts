import { useEffect } from "react";

/**
 * On a phone each table row is shown as a card (see index.css). This copies every
 * column heading onto its cells so the card can label the values.
 */
export function useStackedTables() {
  useEffect(() => {
    const label = () => {
      document.querySelectorAll<HTMLTableElement>("main table").forEach((table) => {
        const headings = [...table.querySelectorAll("thead th")].map((th) => th.textContent?.trim() ?? "");
        if (!headings.length) return;
        table.classList.add("stack");
        table.querySelectorAll("tbody tr").forEach((row) => {
          [...row.children].forEach((cell, i) => ((cell as HTMLElement).dataset.label = headings[i] ?? ""));
        });
      });
    };
    label();
    const observer = new MutationObserver(label);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
}
