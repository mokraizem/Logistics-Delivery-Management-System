export const people = [
  'super',
  'company',
  'dispatcher',
  'warehouse',
  'driver',
  'customer',
] as const;
export const stateOf = (who: (typeof people)[number]) => `.auth/${who}.json`;
