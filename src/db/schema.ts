import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const puskesmasUnits = pgTable('puskesmas_units', {
  id: text('id').primaryKey(), // e.g. 'pkm-amparita', 'pkm-lawawoi'
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  kecamatan: text('kecamatan').notNull(),
  kabupaten: text('kabupaten').notNull(),
  provinsi: text('provinsi').notNull(),
  phone: text('phone'),
  kopImageData: text('kop_image_data'),
  villagesJson: jsonb('villages_json'),
  diseasesJson: jsonb('diseases_json'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const adminBoundaries = pgTable('admin_boundaries', {
  layer: text('layer').primaryKey(), // 'kabupaten' | 'kecamatan' | 'desa'
  nameProperty: text('name_property'),
  districtProperty: text('district_property'),
  featureCount: integer('feature_count').notNull().default(0),
  geojson: jsonb('geojson').notNull(),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const unitBoundaries = pgTable('unit_boundaries', {
  puskesmasId: text('puskesmas_id')
    .primaryKey()
    .references(() => puskesmasUnits.id, { onDelete: 'cascade' }),
  nameProperty: text('name_property'),
  featureCount: integer('feature_count').notNull().default(0),
  geojson: jsonb('geojson').notNull(),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase UID or local account UID
  email: text('email').notNull().unique(),
  loginAlias: text('login_alias'), // e.g. herilepid2024@gmailcom alias
  passwordHash: text('password_hash'),
  passwordSalt: text('password_salt'),
  puskesmasId: text('puskesmas_id').references(() => puskesmasUnits.id, { onDelete: 'set null' }),
  role: text('role').notNull().default('admin'), // 'super_admin' | 'admin' | 'surveilans' | 'kapus'
  name: text('name').notNull(),
  nip: text('nip'),
  roleTitle: text('role_title').notNull().default('Petugas Surveilans & SKDR'),
  gender: text('gender').default('Laki-laki'),
  phone: text('phone'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const authSessions = pgTable('auth_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const skdrCases = pgTable(
  'skdr_cases',
  {
    id: serial('id').primaryKey(),
    puskesmasId: text('puskesmas_id')
      .references(() => puskesmasUnits.id, { onDelete: 'cascade' })
      .notNull(),
    clientCaseId: text('client_case_id').notNull(),
    date: text('date').notNull(),
    epiWeek: integer('epi_week').notNull(),
    year: integer('year').notNull(),
    caseCategory: text('case_category').default('Kasus Baru'),
    diseaseCode: text('disease_code').notNull(),
    diseaseName: text('disease_name').notNull(),
    village: text('village').notNull(),
    payload: jsonb('payload').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    uniqueIndex('skdr_cases_pkm_client_id_idx').on(table.puskesmasId, table.clientCaseId),
  ]
);

export const uploadLogs = pgTable(
  'upload_logs',
  {
    id: serial('id').primaryKey(),
    puskesmasId: text('puskesmas_id')
      .references(() => puskesmasUnits.id, { onDelete: 'cascade' })
      .notNull(),
    clientLogId: text('client_log_id').notNull(),
    timestamp: text('timestamp').notNull(),
    fileName: text('file_name').notNull(),
    recordsCount: integer('records_count').notNull().default(0),
    validCount: integer('valid_count').notNull().default(0),
    errorCount: integer('error_count').notNull().default(0),
    uploadedBy: text('uploaded_by').notNull(),
    status: text('status').notNull(),
    importedCaseIds: jsonb('imported_case_ids'),
    dataPeriods: jsonb('data_periods'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    uniqueIndex('upload_logs_pkm_client_id_idx').on(table.puskesmasId, table.clientLogId),
  ]
);

export const ebsReports = pgTable(
  'ebs_reports',
  {
    id: serial('id').primaryKey(),
    puskesmasId: text('puskesmas_id')
      .references(() => puskesmasUnits.id, { onDelete: 'cascade' })
      .notNull(),
    clientReportId: text('client_report_id').notNull(),
    eventDate: text('event_date').notNull(),
    epiWeek: integer('epi_week').notNull(),
    year: integer('year').notNull(),
    title: text('title').notNull(),
    village: text('village').notNull(),
    status: text('status').notNull(),
    payload: jsonb('payload').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    uniqueIndex('ebs_reports_pkm_client_id_idx').on(table.puskesmasId, table.clientReportId),
  ]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    puskesmasId: text('puskesmas_id')
      .references(() => puskesmasUnits.id, { onDelete: 'cascade' })
      .notNull(),
    clientNotifId: text('client_notif_id').notNull(),
    type: text('type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    timestamp: text('timestamp').notNull(),
    read: boolean('read').notNull().default(false),
    linkTab: text('link_tab'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    uniqueIndex('notifications_pkm_client_id_idx').on(table.puskesmasId, table.clientNotifId),
  ]
);
