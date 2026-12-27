// What the API accepts. Everything from a browser passes through here.
import { z } from 'zod';
import { COMPANY_ROLES, PLANS } from '../shared/api.ts';
import { COSTS } from '../shared/finances.ts';
import { MAX_PIECES } from '../shared/load.ts';
import { STAGES } from '../shared/orders.ts';
import { PLACES, TRAFFIC } from '../shared/places.ts';
import { MAX_RACKS, STEPS } from '../shared/warehouse.ts';

const name = z.string().trim().min(2).max(80);
const email = z.email().max(200).toLowerCase();
const password = z.string().min(12).max(128);

export const NewCompany = z.object({ name, adminName: name, adminEmail: email, password });
export const CompanyChange = z
  .object({ name, plan: z.enum(PLANS), paidUntil: z.iso.date(), active: z.boolean() })
  .partial();
const most = z.int().min(1).max(1_000_000).nullable();
const dirhams = z.int().min(0).max(1_000_000);
export const PlanChange = z.object({
  price: dirhams,
  ...{ people: most, vehicles: most, orders: most },
});
export const NewPayment = z.object({ months: z.int().min(1).max(36), amount: dirhams });
export const NewPrices = z.object({
  start: dirhams,
  kg: z.int().min(0).max(40_000),
  more: z.int().min(0).max(10_000),
});
export const NewFee = z.object({ fee: dirhams });
export const NewCost = z.object({
  day: z.iso.date(),
  kind: z.enum(COSTS),
  amount: dirhams.min(1),
  note: z.string().trim().max(200).nullable(),
});
const orderIds = z
  .array(z.int().min(1).max(2_147_483_647))
  .min(1)
  .max(5000)
  .refine((all) => new Set(all).size === all.length);
export const Paid = z.object({
  orders: orderIds,
  paid: z.boolean(),
});
export const NewPerson = z.object({ name, email, role: z.enum(COMPANY_ROLES), password });
export const PersonChange = z
  .object({ name, role: z.enum(COMPANY_ROLES), active: z.boolean() })
  .partial();

const cm = z.int().min(1).max(2000);
const hold = z.object({ length: cm, width: cm, height: cm });
const from0 = z.int().min(0).max(2000);
const spot = z.object({
  order: z.int().min(1),
  n: z.int().min(0).max(MAX_PIECES),
  ...{ x: from0, y: from0, z: from0 },
  turned: z.boolean(),
});
export const NewLoad = z.object({ day: z.iso.date(), spots: z.array(spot).max(2000).nullable() });

export const NewVehicle = z.object({
  name: z.string().trim().min(2).max(40),
  capacity: z.int().min(1).max(40_000),
  service: z.iso.date().nullable(),
  hold: hold.nullable().optional(),
});
export const VehicleChange = NewVehicle.partial().refine((c) => Object.keys(c).length > 0);
const post = z
  .object({ driver: z.string().max(64).nullable(), workshop: z.boolean() })
  .refine((p) => !(p.driver && p.workshop));
export const VehicleMove = z.object({ from: post, to: post });
const minute = z.int().min(0).max(1440);
const hours = z.object({ from: minute, to: minute }).refine((s) => s.to - s.from >= 60);
// Spaces and dashes are for people; the number is stored without them.
const phone = z
  .string()
  .max(30)
  .transform((p) => p.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^\+971\d{8,9}$/));
const street = z.string().trim().min(3).max(200);
const trn = z
  .string()
  .transform((n) => n.replace(/[\s-]/g, '') || null)
  .pipe(
    z
      .string()
      .regex(/^\d{15}$/)
      .nullable(),
  );
export const CompanySettings = z
  .object({
    name,
    depot: z.string().refine((t) => Object.hasOwn(PLACES, t)),
    traffic: z.int().min(TRAFFIC.from).max(TRAFFIC.to).multipleOf(TRAFFIC.step),
    hours,
    address: street,
    phone: phone.nullable(),
    trn,
  })
  .partial();
export const NewInvoice = z.object({ orders: orderIds, address: street.nullable(), trn });
export const Shift = z.object({ from: minute, to: minute }).refine((s) => s.from < s.to);
export const DayOff = z.object({ day: z.iso.date(), off: z.boolean() });

const town = z.string().refine((t) => Object.hasOwn(PLACES, t));
export const NewWarehouse = z.object({ name, town, racks: z.int().min(1).max(MAX_RACKS) });
const pieces = z.int().min(1).max(99_999);
const orderId = z.int().min(1).max(2_147_483_647);
const goods = z.string().trim().min(2).max(200);
const expected = { name: goods, day: z.iso.date(), at: z.int().min(0).max(1439) };
export const NewParcel = z.object({
  ...expected,
  warehouse: z.uuid(),
  count: pieces,
  order: orderId.nullable(),
});
/** `was` is the count the sender saw. Zero: nothing is left of it. */
export const ParcelChange = z.object({
  ...expected,
  was: pieces.or(z.literal(0)),
  count: pieces.or(z.literal(0)),
});
export const Pick = z.object({ order: orderId, count: pieces });
const parcelSpot = z
  .object({ warehouse: z.uuid(), step: z.enum(STEPS), shelf: z.string().max(3).nullable() })
  .refine((s) => (s.step === 'shelf') === (s.shelf !== null));
export const ParcelMove = z.object({ from: parcelSpot, to: parcelSpot });

export const NewAddress = z.object({ name, phone, town, address: street });

export const NewCustomer = z.object({ name, email, password, company: z.uuid() });
/** A company that registers by itself says who it is; a Super Admin sees it in the list of companies. */
export const RegisterCompany = z.object({
  name,
  licence: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9][A-Za-z0-9/. -]{2,29}$/),
  trn,
  phone,
  depot: town,
  address: street,
  hours,
  ...{ adminName: name, email, password },
});
export const NewsSeen = z.object({ upTo: z.int().min(0) });

export const NewOrder = z
  .object({
    customer: name,
    customerId: z.string().max(64).nullable(),
    phone,
    town,
    address: street,
    goods,
    kg: z.int().min(1).max(40_000),
    size: hold
      .extend({ pieces: z.int().min(1).max(MAX_PIECES) })
      .nullable()
      .default(null),
    minutes: z.int().min(5).max(480),
    day: z.iso.date(),
    from: z.int().min(0).max(1439),
    to: z.int().min(1).max(1440),
  })
  .refine((o) => o.from < o.to);

/** Characters of a photo in a request: about 1 MB of picture. The page sends about a quarter of that. */
export const PHOTO_LIMIT = 1_400_000;

export const NewStage = z
  .object({
    from: z.enum(STAGES),
    to: z.enum(STAGES),
    driverId: z.string().max(64).optional(),
    /** Why it is on hold, or who received it. */
    note: z.string().trim().min(2).max(300).optional(),
    signature: z
      .string()
      .max(30_000)
      .regex(/^(M\d{1,3} \d{1,3}(L\d{1,3} \d{1,3})+)+$/)
      .optional(),
    photo: z
      .string()
      .max(PHOTO_LIMIT)
      .regex(/^data:image\/jpeg;base64,\/9j\/[\w+/]+=*$/)
      .transform((url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'))
      .optional(),
  })
  .refine((c) => (c.to !== 'assigned' || c.driverId) && (c.to !== 'held' || c.note));

/** Where a driver's phone says it is. */
export const NewPosition = z.object({
  lon: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
  kmh: z.int().min(0).max(300),
});

/** Who took care of a problem, as the sender saw it, and who does from now on. */
export const NewHandler = z.object({
  from: z.string().max(64).nullable(),
  to: z.string().max(64).nullable(),
});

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
