/** An official document that a rule or rate was read from. */
export interface SourceRef {
  label: string;
  url: string;
  /** ISO date the source was checked. */
  asOf: string;
}
