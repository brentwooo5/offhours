import { sql } from 'drizzle-orm';
import {
  pgTable, serial, text, integer, smallint, doublePrecision, timestamp, date,
  uniqueIndex, index,
} from 'drizzle-orm/pg-core';

// Column names mirror the original SQLite schema so API responses keep the same shape.
// Timestamps are timestamptz and serialise to ISO strings in JSON.
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const createdAt = () => ts('created_at').notNull().defaultNow();
const updatedAt = () => ts('updated_at').notNull().defaultNow();

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  name_en: text('name_en'), // optional English display name
  email: text('email').notNull().unique(),
  image: text('image'),
  // 'admin' here grants admin; leaders are derived from clubs.leader_emails.
  role: text('role').notNull().default('employee'),
  absent_count: integer('absent_count').notNull().default(0),
  banned_until: ts('banned_until'),
  created_at: createdAt(),
});

export const clubs = pgTable('clubs', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  name_en: text('name_en'),
  location: text('location').notNull(),
  category: text('category').notNull(),
  description: text('description'),
  description_en: text('description_en'),
  leader_name: text('leader_name'),
  leader_name_en: text('leader_name_en'),
  co_leader_names: text('co_leader_names'),
  co_leader_names_en: text('co_leader_names_en'),
  // Comma-separated or JSON-array string (kept as text for the current admin UI).
  leader_emails: text('leader_emails'),
  co_leader_emails: text('co_leader_emails'),
  status: text('status').notNull().default('active'),
  member_count: integer('member_count').notNull().default(0),
  created_at: createdAt(),
});

export const userClubs = pgTable('user_clubs', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  club_id: integer('club_id').notNull().references(() => clubs.id, { onDelete: 'cascade' }),
  role: text('role').notNull().default('member'),
}, (t) => [uniqueIndex('user_clubs_user_club').on(t.user_id, t.club_id)]);

export const activities = pgTable('activities', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  title_en: text('title_en'),
  category: text('category').notNull(),
  location: text('location').notNull(),
  address: text('address'),
  address_en: text('address_en'),
  start_time: ts('start_time').notNull(),
  end_time: ts('end_time').notNull(),
  capacity: integer('capacity').notNull().default(50),
  // Legacy stored counter; reads return a live count of pending+success registrations instead.
  registered_count: integer('registered_count').notNull().default(0),
  description: text('description'),
  description_en: text('description_en'),
  organizer_name: text('organizer_name').notNull(),
  organizer_name_en: text('organizer_name_en'),
  status: text('status').notNull().default('draft'),
  cancel_deadline_hours: integer('cancel_deadline_hours').notNull().default(24),
  allow_transfer: smallint('allow_transfer').notNull().default(1),
  registration_mode: text('registration_mode').notNull().default('first_come'),
  registration_deadline: ts('registration_deadline'),
  registration_start_time: ts('registration_start_time'),
  club_id: integer('club_id').references(() => clubs.id, { onDelete: 'set null' }),
  intern_quota: integer('intern_quota').notNull().default(0),
  non_intern_quota: integer('non_intern_quota').notNull().default(0),
  cover_image: text('cover_image'),
  checkin_token: text('checkin_token').unique(),
  created_at: createdAt(),
}, (t) => [index('activities_start').on(t.start_time), index('activities_club').on(t.club_id)]);

export const registrations = pgTable('registrations', {
  id: serial('id').primaryKey(),
  activity_id: integer('activity_id').notNull().references(() => activities.id, { onDelete: 'cascade' }),
  user_id: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  user_name: text('user_name').notNull(),
  // pending | success | failed | attended | absent | cancelled | transferred
  reg_status: text('reg_status').notNull().default('pending'),
  created_at: createdAt(),
}, (t) => [
  index('registrations_activity').on(t.activity_id),
  index('registrations_user').on(t.user_id),
  // One live sign-up per person per activity, enforced by the database (not just a pre-check).
  uniqueIndex('registrations_one_live').on(t.activity_id, t.user_id)
    .where(sql`reg_status IN ('pending','success','attended')`),
]);

export const transfers = pgTable('transfers', {
  id: serial('id').primaryKey(),
  registration_id: integer('registration_id').notNull().references(() => registrations.id, { onDelete: 'cascade' }),
  from_user_id: integer('from_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  to_user_id: integer('to_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  created_at: createdAt(),
});

export const clubBudgets = pgTable('club_budgets', {
  id: serial('id').primaryKey(),
  club_id: integer('club_id').notNull().references(() => clubs.id, { onDelete: 'cascade' }),
  annual_budget: doublePrecision('annual_budget').notNull().default(0),
  year: integer('year').notNull(),
  created_at: createdAt(),
  updated_at: updatedAt(),
}, (t) => [uniqueIndex('club_budgets_club_year').on(t.club_id, t.year)]);

export const budgetClaims = pgTable('budget_claims', {
  id: serial('id').primaryKey(),
  club_id: integer('club_id').notNull().references(() => clubs.id, { onDelete: 'cascade' }),
  activity_id: integer('activity_id').references(() => activities.id, { onDelete: 'set null' }),
  activity_title: text('activity_title').notNull(),
  activity_title_en: text('activity_title_en'),
  activity_date: date('activity_date', { mode: 'string' }).notNull(),
  oa_number: text('oa_number'),
  total_cost: doublePrecision('total_cost').notNull().default(0),
  registered_count: integer('registered_count').default(0),
  actual_count: integer('actual_count').default(0),
  cost_detail: text('cost_detail'),
  cost_detail_en: text('cost_detail_en'),
  photos: text('photos'), // JSON array of URLs
  status: text('status').notNull().default('pending'),
  submitter_email: text('submitter_email'),
  created_at: createdAt(),
  updated_at: updatedAt(),
});

export const blacklist = pgTable('blacklist', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id').notNull().unique().references(() => users.id, { onDelete: 'cascade' }),
  reason: text('reason'),
  created_at: createdAt(),
});

export const banners = pgTable('banners', {
  id: serial('id').primaryKey(),
  title: text('title'),
  title_en: text('title_en'),
  image_url: text('image_url').notNull(),
  image_url_en: text('image_url_en'),
  link_url: text('link_url'),
  sort_order: integer('sort_order').notNull().default(0),
  enabled: smallint('enabled').notNull().default(1),
  created_at: createdAt(),
});

// One-row-per-key bookkeeping (e.g. 'seeded') so concurrent cold starts seed only once.
export const appMeta = pgTable('app_meta', {
  key: text('key').primaryKey(),
  value: text('value'),
  created_at: createdAt(),
});
