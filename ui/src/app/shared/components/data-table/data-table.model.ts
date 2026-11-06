/** A column of a data table. `field` is a key on the flattened view row. */
export interface DataColumn {
  field: string;
  header: string;
  /** Rendered in a monospace cell (ids, codes, identifiers). */
  mono?: boolean;
  /** Column is not sortable; sortable by default. */
  noSort?: boolean;
  /** Fixed width, e.g. '8rem'. */
  width?: string;
}

/**
 * The minimum a row must expose. Tables flatten their entities into view
 * rows so sorting and filtering operate on the values actually displayed.
 */
export interface DataRow {
  id: number;

  [key: string]: unknown;
}
