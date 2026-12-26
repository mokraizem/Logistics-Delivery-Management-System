export const people = ['super', 'company', 'dispatcher', 'driver'] as const;
export const stateOf = (who: (typeof people)[number]) => `.auth/${who}.json`;
