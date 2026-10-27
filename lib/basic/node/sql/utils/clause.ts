/**
 * SQL text plus the values bound into it.
 *
 * `sql` is a fragment, such as a predicate or an expression. `params` are bound in placeholder
 * order.
 */
export type SqlClause = {
  /** Fragment text. */
  sql: string
  /** Values bound into `sql`, in placeholder order. */
  params: unknown[]
}
