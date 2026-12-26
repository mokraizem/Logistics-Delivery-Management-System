// What the API accepts. Everything from a browser passes through here.
import { z } from 'zod';
import { COMPANY_ROLES, PLANS } from '../shared/api.ts';

const name = z.string().trim().min(2).max(80);
const email = z.email().max(200).toLowerCase();
const password = z.string().min(12).max(128);

export const NewCompany = z.object({ name, adminName: name, adminEmail: email, password });
export const CompanyChange = z
  .object({ name, plan: z.enum(PLANS), paidUntil: z.iso.date(), active: z.boolean() })
  .partial();
export const NewPerson = z.object({ name, email, role: z.enum(COMPANY_ROLES), password });
export const PersonChange = z
  .object({ name, role: z.enum(COMPANY_ROLES), active: z.boolean() })
  .partial();
