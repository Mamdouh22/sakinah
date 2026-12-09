import type { ReactNode } from "react";

export type Column = { key: string; header: string; numeric?: boolean };
export type Row = { id: string; cells: Record<string, ReactNode> };

/**
 * One markup, two layouts. From 768 it is a table. Below 768 each row becomes a stacked card:
 * the first column is the card title and the other cells are label and value pairs.
 * Dense rows are 36px high and non-interactive; any control inside a cell keeps a 44px hit area.
 */
export function Table({ columns, rows, caption }: { columns: Column[]; rows: Row[]; caption: string }) {
  const [first, ...rest] = columns;
  return (
    <table className="w-full border-collapse text-ui max-md:block">
      <caption className="sr-only">{caption}</caption>
      <thead className="max-md:sr-only">
        <tr className="bg-sand text-start">
          {columns.map((c) => (
            <th key={c.key} scope="col" className={`px-4 py-2 text-start font-semibold text-ink-2 ${c.numeric ? "tabular" : ""}`}>
              {c.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="max-md:flex max-md:flex-col max-md:gap-3">
        {rows.map((r) => (
          <tr
            key={r.id}
            className="border-b border-line md:h-dense max-md:block max-md:rounded-card max-md:border max-md:bg-white max-md:p-4"
          >
            <td className="px-4 py-2 font-medium text-ink max-md:block max-md:px-0 max-md:pb-2 max-md:text-card">{r.cells[first.key]}</td>
            {rest.map((c) => (
              <td
                key={c.key}
                data-label={c.header}
                className={`px-4 py-2 max-md:flex max-md:justify-between max-md:gap-3 max-md:px-0 max-md:py-1 max-md:before:font-medium max-md:before:text-ink-2 max-md:before:content-[attr(data-label)] ${c.numeric ? "tabular" : ""}`}
              >
                {r.cells[c.key]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
