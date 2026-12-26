// What the API accepts. Everything from a browser passes through here.
import { z } from 'zod';
import { COMPANY_ROLES, PLANS } from '../shared/api.ts';
import { STAGES } from '../shared/orders.ts';
import { PLACES } from '../shared/places.ts';

const name = z.string().trim().min(2).max(80);
const email = z.email().max(200).toLowerCase();
const password = z.string().min(12).max(128);

export const NewCompany = z.object({ name, adminName: name, adminEmail: email, password });
export const CompanyChange = z
  .object({ name, plan: z.enum(PLANS), paidUntil: z.iso.date(), active: z.boolean() })
  .partial();
const minute = z.int().min(0).max(1440);
/** What a driver drives and when. Only the form for drivers sends it. */
const work = z.object({
  vehicle: z.string().trim().max(40),
  capacity: z.int().min(0).max(40_000),
  shiftFrom: minute,
  shiftTo: minute,
});
const shift = (p: { shiftFrom?: number; shiftTo?: number }) =>
  p.shiftFrom === undefined || p.shiftTo === undefined
    ? p.shiftFrom === p.shiftTo
    : p.shiftFrom < p.shiftTo;
export const NewPerson = z
  .object({ name, email, role: z.enum(COMPANY_ROLES), password, ...work.partial().shape })
  .refine(shift);
export const PersonChange = z
  .object({ name, role: z.enum(COMPANY_ROLES), active: z.boolean(), ...work.shape })
  .partial()
  .refine(shift);

export const NewOrder = z
  .object({
    customer: name,
    customerId: z.string().max(64).nullable(),
    // Spaces and dashes are for people; the number is stored without them.
    phone: z
      .string()
      .max(30)
      .transform((p) => p.replace(/[\s()-]/g, ''))
      .pipe(z.string().regex(/^\+971\d{8,9}$/)),
    town: z.string().refine((t) => Object.hasOwn(PLACES, t)),
    address: z.string().trim().min(3).max(200),
    goods: z.string().trim().min(2).max(200),
    kg: z.int().min(1).max(40_000),
    minutes: z.int().min(5).max(480),
    day: z.iso.date(),
    from: z.int().min(0).max(1439),
    to: z.int().min(1).max(1440),
  })
  .refine((o) => o.from < o.to);

export const NewStage = z
  .object({
    from: z.enum(STAGES),
    to: z.enum(STAGES),
    driverId: z.string().max(64).optional(),
    note: z.string().trim().min(3).max(300).optional(),
  })
  .refine((c) => (c.to !== 'assigned' || c.driverId) && (c.to !== 'held' || c.note));

const slot = {
  driver: z.string().max(64).nullable(),
  start: z.int().min(0).max(1439).nullable(),
  minutes: z.int().min(5).max(480),
};
export const PlanChanges = z.object({
  day: z.iso.date(),
  changes: z
    .array(
      z.object({
        id: z.int().min(1).max(2_147_483_647),
        /** The order as the sender saw it. */
        was: z.object({ ...slot, stage: z.enum(STAGES) }),
        to: z
          .object({ ...slot, hold: z.string().trim().min(3).max(300).nullable() })
          .refine((t) => (t.hold ? t.start === null : (t.start === null) === (t.driver === null))),
      }),
    )
    .min(1)
    .max(50)
    .refine((all) => new Set(all.map((c) => c.id)).size === all.length),
});

export const SORTS = ['id', 'customer', 'town', 'kg', 'day', 'stage', 'driver'] as const;
export const OrderSearch = z.object({
  find: z.string().trim().max(100).default(''),
  stage: z.enum(STAGES).optional(),
  sort: z.enum(SORTS).default('day'),
  down: z.stringbool().default(false),
});
