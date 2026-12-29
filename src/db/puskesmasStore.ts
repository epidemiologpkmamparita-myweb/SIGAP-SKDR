import crypto from 'crypto';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { db, withDbRetry } from './index.ts';
import {
  adminBoundaries,
  authSessions,
  ebsReports,
  notifications,
  puskesmasUnits,
  skdrCases,
  unitBoundaries,
  uploadLogs,
  users,
} from './schema.ts';
import { VILLAGES_AMPARITA } from '../data/initialSkdrData.ts';
import { sanitizeUploadLogPeriods } from '../utils/uploadLogPeriod.ts';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export const ALL_UNITS_SCOPE_ID = 'all';
export const DEFAULT_DINKES_ID = 'dinkes-sidrap';
export const DEFAULT_AMPARITA_ID = 'pkm-amparita';
export const DEFAULT_MANISA_ID = 'pkm-manisa';
export const DEFAULT_LAWAWOI_ID = 'pkm-lawawoi';
const DEFAULT_ADMIN_EMAIL_CANONICAL = 'herilepid2014@gmail.com';

export function normalizeAuthEmail(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isEnvPasswordConfigured(): boolean {
  return typeof process.env['ADMIN_PASSWORD'] === 'string' && process.env['ADMIN_PASSWORD'].length > 0;
}

export function hashPasswordScrypt(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPasswordScrypt(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyEnvPassword(inputPassword: string, envPassword: string): boolean {
  const a = crypto.createHash('sha256').update(inputPassword, 'utf8').digest();
  const b = crypto.createHash('sha256').update(envPassword, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function slugifyUnitCode(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/^uptd?\s+puskesmas\s+/i, '')
    .replace(/^puskesmas\s+/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || `unit-${Date.now().toString(36)}`;
}

let seedPromise: Promise<void> | null = null;

export async function ensureDefaultAmparitaSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        // 1. Seed Dinas Kesehatan (Admin Utama / Super Admin headquarters)
        await db
          .insert(puskesmasUnits)
          .values({
            id: DEFAULT_DINKES_ID,
            code: 'dinkes',
            name: 'Dinas Kesehatan Kabupaten Sidenreng Rappang',
            kecamatan: 'Maritengngae',
            kabupaten: 'Kab. Sidenreng Rappang',
            provinsi: 'Sulawesi Selatan',
            phone: '0812-4211-9876',
          })
          .onConflictDoNothing({ target: puskesmasUnits.id });

        // 2. Seed core Puskesmas units idempotently (preserving all existing Amparita data)
        const defaultChildUnits = [
          {
            id: DEFAULT_AMPARITA_ID,
            code: 'amparita',
            name: 'UPT Puskesmas Amparita',
            kecamatan: 'Tellulimpo E',
            kabupaten: 'Kab. Sidenreng Rappang',
            provinsi: 'Sulawesi Selatan',
            phone: '0812-4211-9876',
          },
          {
            id: DEFAULT_MANISA_ID,
            code: 'manisa',
            name: 'UPT Puskesmas Manisa',
            kecamatan: 'Baranti',
            kabupaten: 'Kab. Sidenreng Rappang',
            provinsi: 'Sulawesi Selatan',
            phone: '',
          },
          {
            id: DEFAULT_LAWAWOI_ID,
            code: 'lawawoi',
            name: 'UPT Puskesmas Lawawoi',
            kecamatan: 'Watang Pulu',
            kabupaten: 'Kab. Sidenreng Rappang',
            provinsi: 'Sulawesi Selatan',
            phone: '',
          },
        ];

        for (const unit of defaultChildUnits) {
          await db
            .insert(puskesmasUnits)
            .values(unit)
            .onConflictDoNothing({ target: puskesmasUnits.id });
        }

        // Only seed the initial Admin Utama account when no super_admin exists yet,
        // preventing duplicate super_admin accounts from reappearing on restart.
        const existingSuperAdmin = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.role, 'super_admin'))
          .limit(1);

        if (!existingSuperAdmin[0]) {
          const configuredEmail = normalizeAuthEmail(
            process.env['ADMIN_EMAIL'] || DEFAULT_ADMIN_EMAIL_CANONICAL
          );

          await db
            .insert(users)
            .values({
              uid: 'usr-3',
              email: configuredEmail,
              loginAlias: configuredEmail,
              puskesmasId: DEFAULT_DINKES_ID,
              role: 'super_admin',
              name: 'Admin Utama Dinas Kesehatan',
              nip: '19900412 201705 1 003',
              roleTitle: 'Administrator Utama Surveilans Dinas Kesehatan',
              gender: 'Laki-laki',
              phone: '0812-4211-9876',
            })
            .onConflictDoNothing({ target: users.email });
        }

        // Safe one-time hierarchy upgrade: re-home existing super_admin accounts from pkm-amparita
        // to dinkes-sidrap without touching any cases, logs, EBS reports, or unit data of Amparita.
        await db
          .update(users)
          .set({
            puskesmasId: DEFAULT_DINKES_ID,
            roleTitle: 'Administrator Utama Surveilans Dinas Kesehatan',
            updatedAt: new Date(),
          })
          .where(and(eq(users.role, 'super_admin'), eq(users.puskesmasId, DEFAULT_AMPARITA_ID)));
      } catch (error) {
        seedPromise = null;
        console.error('Failed ensuring default hierarchy seed:', error);
        throw new Error('Database initialization failed. Please try again later.', { cause: error });
      }
    })();
  }
  return seedPromise;
}

export async function getPuskesmasUnitById(unitId: string) {
  try {
    return await withDbRetry(async () => {
      await ensureDefaultAmparitaSeeded();
      const cleaned = String(unitId || '').trim();
      if (!cleaned) return null;
      const rows = await db
        .select()
        .from(puskesmasUnits)
        .where(eq(puskesmasUnits.id, cleaned))
        .limit(1);
      return rows[0] || null;
    });
  } catch (error) {
    console.error('Failed looking up Puskesmas unit by id:', error);
    return null;
  }
}

export function formatClientUser(
  userRow: typeof users.$inferSelect,
  unitRow: typeof puskesmasUnits.$inferSelect | null
) {
  return {
    id: userRow.uid || String(userRow.id),
    dbId: userRow.id,
    name: userRow.name,
    nip: userRow.nip || '',
    role: userRow.role as 'super_admin' | 'admin' | 'surveilans' | 'kapus',
    roleTitle: userRow.roleTitle,
    email: userRow.loginAlias || userRow.email,
    gender: (userRow.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki') as 'Laki-laki' | 'Perempuan',
    phone: userRow.phone || unitRow?.phone || '',
    puskesmasId: userRow.puskesmasId || null,
    puskesmasCode: unitRow?.code || null,
    unit: unitRow?.name || '',
    kecamatan: unitRow?.kecamatan || '',
    kabupaten: unitRow?.kabupaten || '',
    provinsi: unitRow?.provinsi || '',
  };
}

export async function getAuthStatusSummary() {
  try {
    return await withDbRetry(async () => {
      await ensureDefaultAmparitaSeeded();
      const envConfigured = isEnvPasswordConfigured();
      const adminRows = await db
        .select({
          id: users.id,
          passwordHash: users.passwordHash,
        })
        .from(users)
        .where(eq(users.role, 'super_admin'))
        .limit(1);

      const primaryAdmin = adminRows[0];
      const needsInitialSetup = !envConfigured && (!primaryAdmin || !primaryAdmin.passwordHash);
      return {
        needsInitialSetup,
        managedByEnv: envConfigured && (!primaryAdmin || !primaryAdmin.passwordHash),
      };
    });
  } catch (error) {
    console.error('Failed fetching auth status summary:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserWithUnitByEmailOrAlias(rawEmail: string) {
  try {
    return await withDbRetry(async () => {
      await ensureDefaultAmparitaSeeded();
      const normalized = normalizeAuthEmail(rawEmail);
      const trimmedLower = String(rawEmail || '').trim().toLowerCase();

      const rows = await db
        .select({
          user: users,
          unit: puskesmasUnits,
        })
        .from(users)
        .leftJoin(puskesmasUnits, eq(users.puskesmasId, puskesmasUnits.id))
        .where(
          sql`lower(${users.email}) = ${normalized} OR lower(coalesce(${users.loginAlias}, '')) = ${trimmedLower}`
        )
        .limit(1);

      return rows[0] || null;
    });
  } catch (error) {
    console.error('Failed looking up user by email:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserWithUnitById(userId: number) {
  try {
    return await withDbRetry(async () => {
      await ensureDefaultAmparitaSeeded();
      const rows = await db
        .select({
          user: users,
          unit: puskesmasUnits,
        })
        .from(users)
        .leftJoin(puskesmasUnits, eq(users.puskesmasId, puskesmasUnits.id))
        .where(eq(users.id, userId))
        .limit(1);

      return rows[0] || null;
    });
  } catch (error) {
    console.error('Failed looking up user by id:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createPasswordResetRequestNotification(params: {
  userName: string;
  userEmail: string;
  unitName?: string | null;
}) {
  try {
    await ensureDefaultAmparitaSeeded();
    const unitLabel = params.unitName?.trim() || 'Belum Terhubung Unit';
    await db.insert(notifications).values({
      puskesmasId: DEFAULT_DINKES_ID,
      clientNotifId: `notif-pwd-reset-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      type: 'alert',
      title: 'Permintaan Reset Kata Sandi',
      message: `Akun ${params.userName} (${params.userEmail}) - ${unitLabel} meminta reset kata sandi login. Buka menu Kelola Unit & Akun untuk menetapkan sandi baru.`,
      timestamp: new Date().toISOString(),
      read: false,
      linkTab: 'settings',
    });
  } catch (error) {
    console.error('Failed recording password reset request notification:', error);
  }
}

export async function claimInitialAdminPassword(rawEmail: string, password: string) {
  try {
    await ensureDefaultAmparitaSeeded();
    const normalized = normalizeAuthEmail(rawEmail);
    const found = await getUserWithUnitByEmailOrAlias(rawEmail);

    if (!found || found.user.role !== 'super_admin') {
      return { ok: false as const, status: 403, error: 'Gunakan alamat email Admin Utama Dinas Kesehatan terdaftar untuk aktivasi awal.' };
    }
    if (found.user.passwordHash) {
      return { ok: false as const, status: 409, error: 'Akun admin sudah diaktifkan. Silakan masuk melalui formulir login.' };
    }

    const { salt, hash } = hashPasswordScrypt(password);
    const updated = await db
      .update(users)
      .set({
        passwordHash: hash,
        passwordSalt: salt,
        loginAlias: String(rawEmail).trim(),
        email: normalized,
        updatedAt: new Date(),
      })
      .where(eq(users.id, found.user.id))
      .returning();

    return { ok: true as const, user: updated[0], unit: found.unit };
  } catch (error) {
    console.error('Failed claiming initial admin password:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function syncFirebaseUser(params: {
  uid: string;
  email: string;
  displayName?: string | null;
}) {
  try {
    return await withDbRetry(async () => {
    await ensureDefaultAmparitaSeeded();
    const normalizedEmail = normalizeAuthEmail(params.email);

    // 1. Check by Firebase UID first
    const byUid = await db
      .select({ user: users, unit: puskesmasUnits })
      .from(users)
      .leftJoin(puskesmasUnits, eq(users.puskesmasId, puskesmasUnits.id))
      .where(eq(users.uid, params.uid))
      .limit(1);

    if (byUid[0]) {
      return byUid[0];
    }

    // 2. Check by email (in case Super Admin pre-created the Puskesmas account before first Google sign-in)
    const byEmail = await db
      .select({ user: users, unit: puskesmasUnits })
      .from(users)
      .leftJoin(puskesmasUnits, eq(users.puskesmasId, puskesmasUnits.id))
      .where(sql`lower(${users.email}) = ${normalizedEmail}`)
      .limit(1);

    if (byEmail[0]) {
      const updated = await db
        .update(users)
        .set({
          uid: params.uid,
          updatedAt: new Date(),
        })
        .where(eq(users.id, byEmail[0].user.id))
        .returning();
      return { user: updated[0], unit: byEmail[0].unit };
    }

    // 3. Auto-bind configured primary admin email to Dinas Kesehatan ONLY if no super_admin exists yet;
    //    any other new Google account starts unassigned (puskesmasId: null) so they register their own unit.
    const isOwnerEmail =
      normalizedEmail === normalizeAuthEmail(process.env['ADMIN_EMAIL'] || DEFAULT_ADMIN_EMAIL_CANONICAL);
    let canBindAsSuperAdmin = false;
    if (isOwnerEmail) {
      const existingSuperAdmin = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, 'super_admin'))
        .limit(1);
      canBindAsSuperAdmin = !existingSuperAdmin[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: normalizedEmail,
        loginAlias: params.email.trim(),
        puskesmasId: canBindAsSuperAdmin ? DEFAULT_DINKES_ID : null,
        role: canBindAsSuperAdmin ? 'super_admin' : 'admin',
        name: params.displayName?.trim() || normalizedEmail.split('@')[0],
        roleTitle: canBindAsSuperAdmin ? 'Administrator Utama Surveilans Dinas Kesehatan' : 'Petugas Surveilans & SKDR',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: normalizedEmail, updatedAt: new Date() },
      })
      .returning();

    const unit = inserted[0].puskesmasId
      ? (
          await db
            .select()
            .from(puskesmasUnits)
            .where(eq(puskesmasUnits.id, inserted[0].puskesmasId))
            .limit(1)
        )[0] || null
      : null;

    return { user: inserted[0], unit };
    });
  } catch (error) {
    console.error('Failed syncing Firebase user:', error);
    throw new Error('Database authentication sync failed. Please try again later.', { cause: error });
  }
}

export async function createAppSession(userId: number): Promise<string> {
  try {
    return await withDbRetry(async () => {
    const rawToken = `skdr_sess_${crypto.randomBytes(32).toString('hex')}`;
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await db.insert(authSessions).values({
      tokenHash,
      userId,
      expiresAt,
    });

    return rawToken;
    });
  } catch (error) {
    console.error('Failed creating auth session:', error);
    throw new Error('Session creation failed. Please try again later.', { cause: error });
  }
}

export async function verifyAppSession(rawToken: string) {
  try {
    return await withDbRetry(async () => {
    const tokenHash = hashSessionToken(rawToken);
    const rows = await db
      .select({
        session: authSessions,
        user: users,
        unit: puskesmasUnits,
      })
      .from(authSessions)
      .innerJoin(users, eq(authSessions.userId, users.id))
      .leftJoin(puskesmasUnits, eq(users.puskesmasId, puskesmasUnits.id))
      .where(eq(authSessions.tokenHash, tokenHash))
      .limit(1);

    const record = rows[0];
    if (!record) return null;

    if (new Date() > record.session.expiresAt) {
      await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
      return null;
    }

    return { user: record.user, unit: record.unit };
    });
  } catch (error) {
    console.error('Failed verifying auth session:', error);
    throw new Error('Session verification failed. Please try again later.', { cause: error });
  }
}

export async function revokeAppSession(rawToken: string): Promise<void> {
  try {
    const tokenHash = hashSessionToken(rawToken);
    await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
  } catch (error) {
    console.error('Failed revoking auth session:', error);
  }
}

export async function revokeOtherUserSessions(userId: number, keepRawToken: string | null): Promise<void> {
  try {
    if (keepRawToken) {
      const keepHash = hashSessionToken(keepRawToken);
      await db
        .delete(authSessions)
        .where(and(eq(authSessions.userId, userId), ne(authSessions.tokenHash, keepHash)));
    } else {
      await db.delete(authSessions).where(eq(authSessions.userId, userId));
    }
  } catch (error) {
    console.error('Failed revoking other sessions:', error);
  }
}

export async function updateUserPasswordById(userId: number, newPassword: string): Promise<void> {
  try {
    const { salt, hash } = hashPasswordScrypt(newPassword);
    await db
      .update(users)
      .set({ passwordHash: hash, passwordSalt: salt, updatedAt: new Date() })
      .where(eq(users.id, userId));
  } catch (error) {
    console.error('Failed updating user password:', error);
    throw new Error('Failed updating password. Please try again later.', { cause: error });
  }
}

export async function updateUserAndUnitProfile(
  userId: number,
  puskesmasId: string | null,
  input: {
    name?: string;
    nip?: string;
    roleTitle?: string;
    gender?: string;
    phone?: string;
    email?: string;
    unit?: string;
    kecamatan?: string;
    kabupaten?: string;
    provinsi?: string;
  }
) {
  try {
    const existingRows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    const existingUser = existingRows[0];
    if (!existingUser) {
      throw new Error('User not found.');
    }

    const cleanStr = (val: unknown, fallback: string, maxLen = 160) =>
      typeof val === 'string' && val.trim() ? val.trim().slice(0, maxLen) : fallback;

    const nextEmailRaw = cleanStr(input.email, existingUser.loginAlias || existingUser.email, 160);
    const nextEmailNorm = normalizeAuthEmail(nextEmailRaw);

    if (nextEmailNorm !== normalizeAuthEmail(existingUser.email)) {
      const conflictRows = await db
        .select({ id: users.id })
        .from(users)
        .where(and(sql`lower(${users.email}) = ${nextEmailNorm}`, ne(users.id, userId)))
        .limit(1);
      if (conflictRows[0]) {
        const conflictErr: any = new Error('Email tersebut sudah digunakan oleh akun lain.');
        conflictErr.statusCode = 409;
        throw conflictErr;
      }
    }

    const updatedUserRows = await db
      .update(users)
      .set({
        name: cleanStr(input.name, existingUser.name, 160),
        nip: typeof input.nip === 'string' ? input.nip.trim().slice(0, 64) : existingUser.nip,
        roleTitle: cleanStr(input.roleTitle, existingUser.roleTitle, 120),
        gender: input.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
        phone: typeof input.phone === 'string' ? input.phone.trim().slice(0, 40) : existingUser.phone,
        email: nextEmailNorm,
        loginAlias: nextEmailRaw,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();

    let updatedUnit: typeof puskesmasUnits.$inferSelect | null = null;
    if (puskesmasId) {
      const unitRows = await db
        .select()
        .from(puskesmasUnits)
        .where(eq(puskesmasUnits.id, puskesmasId))
        .limit(1);
      const currentUnit = unitRows[0];
      if (currentUnit) {
        const resUnit = await db
          .update(puskesmasUnits)
          .set({
            name: cleanStr(input.unit, currentUnit.name, 160),
            kecamatan: cleanStr(input.kecamatan, currentUnit.kecamatan, 120),
            kabupaten: cleanStr(input.kabupaten, currentUnit.kabupaten, 120),
            provinsi: cleanStr(input.provinsi, currentUnit.provinsi, 120),
            phone: typeof input.phone === 'string' ? input.phone.trim().slice(0, 40) : currentUnit.phone,
            updatedAt: new Date(),
          })
          .where(eq(puskesmasUnits.id, puskesmasId))
          .returning();
        updatedUnit = resUnit[0] || currentUnit;
      }
    }

    return formatClientUser(updatedUserRows[0], updatedUnit);
  } catch (error: any) {
    if (error?.statusCode === 409) {
      throw error;
    }
    if (error?.code === '23505' || error?.cause?.code === '23505') {
      const conflictErr: any = new Error('Email tersebut sudah digunakan oleh akun lain.');
      conflictErr.statusCode = 409;
      throw conflictErr;
    }
    console.error('Failed updating profile:', error);
    throw new Error('Failed updating profile. Please try again later.', { cause: error });
  }
}

export async function getTenantWorkspaceData(
  puskesmasId: string,
  options?: { includeAdminAlerts?: boolean }
) {
  try {
    return await withDbRetry(async () => {
    const unitRows = await db
      .select({
        id: puskesmasUnits.id,
        code: puskesmasUnits.code,
        name: puskesmasUnits.name,
        kecamatan: puskesmasUnits.kecamatan,
        kabupaten: puskesmasUnits.kabupaten,
        provinsi: puskesmasUnits.provinsi,
        phone: puskesmasUnits.phone,
        kopImageData: puskesmasUnits.kopImageData,
        villagesJson: puskesmasUnits.villagesJson,
        diseasesJson: puskesmasUnits.diseasesJson,
        versionMs: sql<string>`floor(extract(epoch from coalesce(${puskesmasUnits.updatedAt}, now())) * 1000)::bigint::text`,
      })
      .from(puskesmasUnits)
      .where(eq(puskesmasUnits.id, puskesmasId))
      .limit(1);
    const unit = unitRows[0];
    if (!unit) {
      throw new Error('Puskesmas unit not found.');
    }

    const shouldMergeDinkesAlerts =
      Boolean(options?.includeAdminAlerts) && puskesmasId !== DEFAULT_DINKES_ID;

    const [caseRows, logRows, ebsRows, notifRows, dinkesNotifRows, dinkesUnitRows] = await Promise.all([
      db.select().from(skdrCases).where(eq(skdrCases.puskesmasId, puskesmasId)).orderBy(desc(skdrCases.id)),
      db.select().from(uploadLogs).where(eq(uploadLogs.puskesmasId, puskesmasId)).orderBy(desc(uploadLogs.id)),
      db.select().from(ebsReports).where(eq(ebsReports.puskesmasId, puskesmasId)).orderBy(desc(ebsReports.id)),
      db.select().from(notifications).where(eq(notifications.puskesmasId, puskesmasId)).orderBy(desc(notifications.id)).limit(100),
      shouldMergeDinkesAlerts
        ? db
            .select()
            .from(notifications)
            .where(eq(notifications.puskesmasId, DEFAULT_DINKES_ID))
            .orderBy(desc(notifications.id))
            .limit(40)
        : Promise.resolve([]),
      puskesmasId !== DEFAULT_DINKES_ID
        ? db
            .select({ diseasesJson: puskesmasUnits.diseasesJson })
            .from(puskesmasUnits)
            .where(eq(puskesmasUnits.id, DEFAULT_DINKES_ID))
            .limit(1)
        : Promise.resolve([]),
    ]);
    const centralDiseasesJson =
      puskesmasId === DEFAULT_DINKES_ID
        ? unit.diseasesJson || null
        : dinkesUnitRows[0]?.diseasesJson || null;

    const seenNotifIds = new Set<string>();
    let mappedNotifs = [...dinkesNotifRows, ...notifRows]
      .filter((n) => {
        if (seenNotifIds.has(n.clientNotifId)) return false;
        seenNotifIds.add(n.clientNotifId);
        return true;
      })
      .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
      .slice(0, 100)
      .map((n) => ({
        id: n.clientNotifId,
        type: n.type,
        title: n.title,
        message: n.message,
        timestamp: n.timestamp,
        read: n.read,
        linkTab: n.linkTab || undefined,
      }));

    if (mappedNotifs.length === 0) {
      const nowIso = new Date().toISOString();
      const defaults = [
        {
          puskesmasId,
          clientNotifId: `notif-init-1-${puskesmasId}`,
          type: 'update',
          title: `Sistem SKDR ${unit.name} Aktif`,
          message: `Ruang data ${unit.name} terhubung ke database permanen dan terisolasi aman.`,
          timestamp: nowIso,
          read: true,
          linkTab: 'upload-logs',
        },
        {
          puskesmasId,
          clientNotifId: `notif-init-2-${puskesmasId}`,
          type: 'ai',
          title: 'Modul Analisis AI & EWS Siap',
          message: `Model AI Epidemiologi siap menganalisis data surveilans khusus ${unit.name}.`,
          timestamp: nowIso,
          read: true,
          linkTab: 'ai',
        },
      ];
      await db.insert(notifications).values(defaults).onConflictDoNothing();
      mappedNotifs = defaults.map((d) => ({
        id: d.clientNotifId,
        type: d.type,
        title: d.title,
        message: d.message,
        timestamp: d.timestamp,
        read: d.read,
        linkTab: d.linkTab,
      }));
    }

    return {
      unit: {
        id: unit.id,
        code: unit.code,
        name: unit.name,
        kecamatan: unit.kecamatan,
        kabupaten: unit.kabupaten,
        provinsi: unit.provinsi,
        phone: unit.phone || '',
        kopImageData: unit.kopImageData || null,
        villagesJson: unit.villagesJson || null,
        diseasesJson: centralDiseasesJson,
      },
      cases: caseRows.map((c) => c.payload),
      uploadLogs: logRows.map((l) => ({
        id: l.clientLogId,
        timestamp: l.timestamp,
        fileName: l.fileName,
        recordsCount: l.recordsCount,
        validCount: l.validCount,
        errorCount: l.errorCount,
        uploadedBy: l.uploadedBy,
        status: l.status,
        importedCaseIds: Array.isArray(l.importedCaseIds) ? l.importedCaseIds : undefined,
        dataPeriods: sanitizeUploadLogPeriods(l.dataPeriods),
      })),
      ebsReports: ebsRows.map((r) => r.payload),
      notifications: mappedNotifs,
      dataVersion: unit.versionMs || null,
    };
    });
  } catch (error) {
    console.error('Failed loading tenant workspace:', error);
    throw new Error('Failed loading Puskesmas workspace data. Please try again later.', { cause: error });
  }
}

export async function getAggregateWorkspaceData() {
  try {
    return await withDbRetry(async () => {
    await ensureDefaultAmparitaSeeded();

    const [allUnits, allCases, allLogs, allEbs, allNotifs] = await Promise.all([
      db.select().from(puskesmasUnits),
      db.select().from(skdrCases).orderBy(desc(skdrCases.id)),
      db.select().from(uploadLogs).orderBy(desc(uploadLogs.id)),
      db.select().from(ebsReports).orderBy(desc(ebsReports.id)),
      db.select().from(notifications).orderBy(desc(notifications.id)).limit(150),
    ]);

    const dinkesUnit =
      allUnits.find((u) => u.id === DEFAULT_DINKES_ID || u.code === 'dinkes') || null;
    const childUnits = allUnits.filter(
      (u) => u.id !== DEFAULT_DINKES_ID && u.code !== 'dinkes'
    );
    const childUnitIds = new Set(childUnits.map((u) => u.id));
    const unitNameMap = new Map(childUnits.map((u) => [u.id, u.name]));

    // Combine villages across all subordinate units with source unit attribution.
    // Merge duplicate "Luar Wilayah" entries into one county-wide summary row.
    const sortedChildUnits = [...childUnits].sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'id')
    );
    const mergedVillages: any[] = [];
    let hasAnyLuarWilayah = false;
    for (const unit of sortedChildUnits) {
      const unitVillages =
        Array.isArray(unit.villagesJson) && unit.villagesJson.length > 0
          ? (unit.villagesJson as any[])
          : unit.id === DEFAULT_AMPARITA_ID
          ? VILLAGES_AMPARITA
          : [];

      unitVillages.forEach((v, idx) => {
        if (!v || !String(v?.name || '').trim()) return;
        const nameLower = String(v.name).trim().toLowerCase();
        const isLuar =
          v.type === 'Luar Wilayah' ||
          v.id === 'v-10' ||
          nameLower.includes('luar wilayah');

        if (isLuar) {
          hasAnyLuarWilayah = true;
          return;
        }

        mergedVillages.push({
          ...v,
          id: `${unit.id}::${String(v.id || idx)}`,
          sourceUnitId: unit.id,
          sourceUnitName: unit.name,
        });
      });
    }

    if (hasAnyLuarWilayah || mergedVillages.length > 0 || sortedChildUnits.length > 0) {
      mergedVillages.push({
        id: 'luar-wilayah-all',
        name: 'Luar Wilayah Kerja',
        officeName: 'Luar Wilayah Kerja (Lintas Unit)',
        type: 'Luar Wilayah',
        population: 0,
        coordinates: [-4.01, 119.81],
        kemendagriCode: '-',
        bpsCode: '-',
        areaKm2: 0,
        areaPercentage: 0,
        sourceUnitName: 'Seluruh Unit',
      });
    }

    const mappedCases = allCases
      .filter((c) => childUnitIds.has(c.puskesmasId))
      .map((c) => ({
        ...(c.payload && typeof c.payload === 'object' ? (c.payload as Record<string, any>) : {}),
        sourceUnitId: c.puskesmasId,
        sourceUnitName: unitNameMap.get(c.puskesmasId) || c.puskesmasId,
      }));

    const mappedLogs = allLogs
      .filter((l) => childUnitIds.has(l.puskesmasId))
      .map((l) => ({
        id: l.clientLogId,
        timestamp: l.timestamp,
        fileName: l.fileName,
        recordsCount: l.recordsCount,
        validCount: l.validCount,
        errorCount: l.errorCount,
        uploadedBy: l.uploadedBy,
        status: l.status,
        importedCaseIds: Array.isArray(l.importedCaseIds) ? l.importedCaseIds : undefined,
        dataPeriods: sanitizeUploadLogPeriods(l.dataPeriods),
        sourceUnitId: l.puskesmasId,
        sourceUnitName: unitNameMap.get(l.puskesmasId) || l.puskesmasId,
      }));

    const mappedEbs = allEbs
      .filter((r) => childUnitIds.has(r.puskesmasId))
      .map((r) => ({
        ...(r.payload && typeof r.payload === 'object' ? (r.payload as Record<string, any>) : {}),
        sourceUnitId: r.puskesmasId,
        sourceUnitName: unitNameMap.get(r.puskesmasId) || r.puskesmasId,
      }));

    const seenNotifIds = new Set<string>();
    const mappedNotifs = allNotifs
      .filter((n) => {
        if (seenNotifIds.has(n.clientNotifId)) return false;
        seenNotifIds.add(n.clientNotifId);
        return true;
      })
      .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
      .slice(0, 100)
      .map((n) => ({
        id: n.clientNotifId,
        type: n.type,
        title: n.title,
        message: n.message,
        timestamp: n.timestamp,
        read: n.read,
        linkTab: n.linkTab || undefined,
      }));

    return {
      unit: {
        id: ALL_UNITS_SCOPE_ID,
        code: ALL_UNITS_SCOPE_ID,
        name: dinkesUnit?.name || 'Dinas Kesehatan Kabupaten Sidenreng Rappang',
        kecamatan: '',
        kabupaten: dinkesUnit?.kabupaten || 'Kab. Sidenreng Rappang',
        provinsi: dinkesUnit?.provinsi || 'Sulawesi Selatan',
        phone: dinkesUnit?.phone || '',
        kopImageData: dinkesUnit?.kopImageData || null,
        villagesJson: mergedVillages.length > 0 ? mergedVillages : null,
        diseasesJson: dinkesUnit?.diseasesJson || null,
        isAggregate: true,
        totalUnits: childUnits.length,
      },
      cases: mappedCases,
      uploadLogs: mappedLogs,
      ebsReports: mappedEbs,
      notifications: mappedNotifs,
    };
    });
  } catch (error) {
    console.error('Failed loading aggregate county workspace:', error);
    throw new Error('Failed loading aggregate surveillance data. Please try again later.', { cause: error });
  }
}

export async function syncTenantWorkspaceData(
  puskesmasId: string,
  payload: {
    cases?: any[];
    uploadLogs?: any[];
    ebsReports?: any[];
    newNotification?: any;
    villagesJson?: any;
    diseasesJson?: any;
    kopImageData?: string | null;
    baseVersion?: string | null;
  }
) {
  try {
    let nextVersionMs: string | null = null;
    const hasRecordMutation =
      Array.isArray(payload.cases) ||
      Array.isArray(payload.uploadLogs) ||
      Array.isArray(payload.ebsReports);

    await db.transaction(async (tx) => {
      // Atomic row lock per unit so two officers using the same unit cannot race and silently overwrite each other.
      const locked = await tx.execute(
        sql`SELECT floor(extract(epoch from coalesce(updated_at, now())) * 1000)::bigint::text AS version_ms FROM puskesmas_units WHERE id = ${puskesmasId} FOR UPDATE`
      );
      const currentVersionMs = String((locked.rows?.[0] as any)?.version_ms || '').trim() || null;
      nextVersionMs = currentVersionMs;

      if (
        hasRecordMutation &&
        typeof payload.baseVersion === 'string' &&
        payload.baseVersion.trim() &&
        currentVersionMs &&
        payload.baseVersion.trim() !== currentVersionMs
      ) {
        const conflictErr: any = new Error(
          'Data unit ini baru saja diperbarui oleh petugas lain. Halaman akan memuat ulang data terbaru agar tidak saling menimpa.'
        );
        conflictErr.statusCode = 409;
        conflictErr.conflict = true;
        conflictErr.currentVersion = currentVersionMs;
        throw conflictErr;
      }

      if (Array.isArray(payload.cases)) {
        await tx.delete(skdrCases).where(eq(skdrCases.puskesmasId, puskesmasId));
        if (payload.cases.length > 0) {
          const rows = payload.cases.map((c: any, idx: number) => ({
            puskesmasId,
            clientCaseId: String(c?.id || `CS-${Date.now()}-${idx}`),
            date: String(c?.date || new Date().toISOString().slice(0, 10)),
            epiWeek: Number(c?.epiWeek || 1),
            year: Number(c?.year || new Date().getFullYear()),
            caseCategory: String(c?.caseCategory || 'Kasus Baru'),
            diseaseCode: String(c?.diseaseCode || '-'),
            diseaseName: String(c?.diseaseName || 'Lainnya'),
            village: String(c?.village || 'Luar Wilayah Kerja'),
            payload: c,
          }));
          // Insert in chunks to avoid parameter limits
          for (let i = 0; i < rows.length; i += 200) {
            await tx.insert(skdrCases).values(rows.slice(i, i + 200)).onConflictDoNothing();
          }
        }
      }

      if (Array.isArray(payload.uploadLogs)) {
        await tx.delete(uploadLogs).where(eq(uploadLogs.puskesmasId, puskesmasId));
        if (payload.uploadLogs.length > 0) {
          const rows = payload.uploadLogs.map((l: any, idx: number) => ({
            puskesmasId,
            clientLogId: String(l?.id || `upl-${Date.now()}-${idx}`),
            timestamp: String(l?.timestamp || new Date().toISOString()),
            fileName: String(l?.fileName || 'import.xlsx'),
            recordsCount: Number(l?.recordsCount || 0),
            validCount: Number(l?.validCount || 0),
            errorCount: Number(l?.errorCount || 0),
            uploadedBy: String(l?.uploadedBy || 'Petugas'),
            status: String(l?.status || 'Success'),
            importedCaseIds: Array.isArray(l?.importedCaseIds) ? l.importedCaseIds : null,
            dataPeriods: (() => {
              const sanitized = sanitizeUploadLogPeriods(l?.dataPeriods);
              return sanitized.length > 0 ? sanitized : null;
            })(),
          }));
          for (let i = 0; i < rows.length; i += 200) {
            await tx.insert(uploadLogs).values(rows.slice(i, i + 200)).onConflictDoNothing();
          }
        }
      }

      if (Array.isArray(payload.ebsReports)) {
        await tx.delete(ebsReports).where(eq(ebsReports.puskesmasId, puskesmasId));
        if (payload.ebsReports.length > 0) {
          const rows = payload.ebsReports.map((r: any, idx: number) => ({
            puskesmasId,
            clientReportId: String(r?.id || `ebs-${Date.now()}-${idx}`),
            eventDate: String(r?.eventDate || new Date().toISOString().slice(0, 10)),
            epiWeek: Number(r?.epiWeek || 1),
            year: Number(r?.year || new Date().getFullYear()),
            title: String(r?.title || 'Laporan EBS'),
            village: String(r?.village || 'Luar Wilayah Kerja'),
            status: String(r?.status || 'Rumor Baru'),
            payload: r,
          }));
          for (let i = 0; i < rows.length; i += 200) {
            await tx.insert(ebsReports).values(rows.slice(i, i + 200)).onConflictDoNothing();
          }
        }
      }

      if (payload.newNotification && typeof payload.newNotification === 'object') {
        const n = payload.newNotification;
        await tx
          .insert(notifications)
          .values({
            puskesmasId,
            clientNotifId: String(n.id || `notif-${Date.now()}`),
            type: String(n.type || 'update'),
            title: String(n.title || 'Pembaruan Sistem').slice(0, 200),
            message: String(n.message || '').slice(0, 1000),
            timestamp: String(n.timestamp || new Date().toISOString()),
            read: Boolean(n.read),
            linkTab: n.linkTab ? String(n.linkTab) : null,
          })
          .onConflictDoNothing();
      }

      const unitUpdates: Record<string, any> = {};
      if (Array.isArray(payload.villagesJson)) {
        unitUpdates.villagesJson = payload.villagesJson;
      }
      if (payload.kopImageData !== undefined) {
        unitUpdates.kopImageData =
          typeof payload.kopImageData === 'string' ? payload.kopImageData : null;
      }
      if (Object.keys(unitUpdates).length > 0 || hasRecordMutation) {
        // Guarantee strictly monotonic version bump even for sub-millisecond sequential writes,
        // and read versionMs back via PostgreSQL SQL so timezone settings never cause drift.
        const currentMsNum = currentVersionMs ? Number(currentVersionMs) : 0;
        const bumpedDate = new Date(Math.max(Date.now(), currentMsNum + 1));
        unitUpdates.updatedAt = bumpedDate;
        const updatedUnitRows = await tx
          .update(puskesmasUnits)
          .set(unitUpdates)
          .where(eq(puskesmasUnits.id, puskesmasId))
          .returning({
            versionMs: sql<string>`floor(extract(epoch from coalesce(${puskesmasUnits.updatedAt}, now())) * 1000)::bigint::text`,
          });
        nextVersionMs = updatedUnitRows[0]?.versionMs || String(bumpedDate.getTime());
      }
    });

    return {
      lastUpdated: new Date().toISOString(),
      dataVersion: nextVersionMs,
    };
  } catch (error: any) {
    if (error?.statusCode === 409 && error?.conflict) {
      throw error;
    }
    console.error('Failed syncing tenant workspace:', error);
    throw new Error('Failed syncing data to database. Please try again later.', { cause: error });
  }
}

export async function saveCentralMasterDiseases(diseases: any[]) {
  try {
    await ensureDefaultAmparitaSeeded();
    const cleaned = Array.isArray(diseases) ? diseases : [];
    await db
      .update(puskesmasUnits)
      .set({
        diseasesJson: cleaned,
        updatedAt: new Date(),
      })
      .where(eq(puskesmasUnits.id, DEFAULT_DINKES_ID));
    return {
      diseases: cleaned,
      lastUpdated: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Failed saving central master diseases:', error);
    throw new Error('Failed saving central master diseases. Please try again later.', { cause: error });
  }
}

export async function markTenantNotificationRead(
  puskesmasId: string,
  id: string,
  includeAdminAlerts = false
): Promise<void> {
  try {
    const targetIds =
      includeAdminAlerts && puskesmasId !== DEFAULT_DINKES_ID
        ? [puskesmasId, DEFAULT_DINKES_ID]
        : [puskesmasId];

    for (const targetId of targetIds) {
      if (id === 'all') {
        await db
          .update(notifications)
          .set({ read: true })
          .where(eq(notifications.puskesmasId, targetId));
      } else if (id) {
        await db
          .update(notifications)
          .set({ read: true })
          .where(and(eq(notifications.puskesmasId, targetId), eq(notifications.clientNotifId, id)));
      }
    }
  } catch (error) {
    console.error('Failed marking notification read:', error);
    throw new Error('Failed updating notification state.', { cause: error });
  }
}

function buildInitialVillagesFromNames(namesInput?: string[], kabupaten?: string) {
  const cleanNames = (namesInput || [])
    .map((n) => String(n || '').trim())
    .filter(Boolean);

  const items = cleanNames.map((name, idx) => {
    const isKelurahan = name.toLowerCase().startsWith('kelurahan');
    const isDesa = name.toLowerCase().startsWith('desa');
    return {
      id: `v-unit-${idx + 1}`,
      name: isKelurahan || isDesa ? name : `Desa ${name}`,
      officeName: `Kantor ${name}`,
      type: (isKelurahan ? 'Kelurahan' : 'Desa') as 'Kelurahan' | 'Desa',
      population: 3500,
      coordinates: [-3.95 + idx * 0.012, 119.8 + idx * 0.01] as [number, number],
      isCustom: true,
    };
  });

  items.push({
    id: 'v-10',
    name: 'Luar Wilayah Kerja',
    officeName: `Luar Wilayah (${kabupaten || 'Sekitarnya'})`,
    type: 'Luar Wilayah' as any,
    population: 0,
    coordinates: [-3.98, 119.82],
    isCustom: false,
  });

  return items;
}

export async function registerPuskesmasForUser(
  userId: number,
  input: {
    unitName: string;
    kecamatan: string;
    kabupaten: string;
    provinsi: string;
    phone?: string;
    officerName?: string;
    villageNames?: string[];
  }
) {
  try {
    const existingRows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    const existingUser = existingRows[0];
    if (!existingUser) {
      throw new Error('User not found.');
    }
    if (existingUser.puskesmasId) {
      const uRows = await db
        .select()
        .from(puskesmasUnits)
        .where(eq(puskesmasUnits.id, existingUser.puskesmasId))
        .limit(1);
      return formatClientUser(existingUser, uRows[0] || null);
    }

    const baseSlug = slugifyUnitCode(input.unitName);
    const uniqueSuffix = crypto.randomBytes(2).toString('hex');
    const code = `${baseSlug}-${uniqueSuffix}`;
    const puskesmasId = `pkm-${code}`;
    const villagesJson = buildInitialVillagesFromNames(input.villageNames, input.kabupaten);

    const createdUnits = await db
      .insert(puskesmasUnits)
      .values({
        id: puskesmasId,
        code,
        name: input.unitName.trim().slice(0, 160),
        kecamatan: input.kecamatan.trim().slice(0, 120),
        kabupaten: input.kabupaten.trim().slice(0, 120),
        provinsi: input.provinsi.trim().slice(0, 120),
        phone: (input.phone || '').trim().slice(0, 40),
        villagesJson,
      })
      .returning();

    const updatedUsers = await db
      .update(users)
      .set({
        puskesmasId,
        name: input.officerName?.trim() ? input.officerName.trim().slice(0, 160) : existingUser.name,
        phone: (input.phone || '').trim().slice(0, 40) || existingUser.phone,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();

    return formatClientUser(updatedUsers[0], createdUnits[0]);
  } catch (error) {
    console.error('Failed registering Puskesmas for user:', error);
    throw new Error('Failed registering Puskesmas unit. Please try again later.', { cause: error });
  }
}

export async function listPuskesmasDirectory() {
  try {
    return await withDbRetry(async () => {
    await ensureDefaultAmparitaSeeded();
    const units = await db.select().from(puskesmasUnits).orderBy(puskesmasUnits.createdAt);
    const allUsers = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        loginAlias: users.loginAlias,
        puskesmasId: users.puskesmasId,
        role: users.role,
        name: users.name,
        roleTitle: users.roleTitle,
        hasPassword: sql<boolean>`${users.passwordHash} IS NOT NULL`,
      })
      .from(users);

    const caseCounts = await db
      .select({
        puskesmasId: skdrCases.puskesmasId,
        totalCases: sql<number>`count(*)::int`,
      })
      .from(skdrCases)
      .groupBy(skdrCases.puskesmasId);

    const ebsCounts = await db
      .select({
        puskesmasId: ebsReports.puskesmasId,
        totalEbs: sql<number>`count(*)::int`,
      })
      .from(ebsReports)
      .groupBy(ebsReports.puskesmasId);

    const caseMap = new Map(caseCounts.map((c) => [c.puskesmasId, Number(c.totalCases || 0)]));
    const ebsMap = new Map(ebsCounts.map((e) => [e.puskesmasId, Number(e.totalEbs || 0)]));

    const sortedUnits = [...units].sort((a, b) => {
      const aIsHq = a.id === DEFAULT_DINKES_ID || a.code === 'dinkes';
      const bIsHq = b.id === DEFAULT_DINKES_ID || b.code === 'dinkes';
      if (aIsHq && !bIsHq) return -1;
      if (!aIsHq && bIsHq) return 1;
      return a.name.localeCompare(b.name, 'id-ID');
    });

    const envConfigured = isEnvPasswordConfigured();

    return sortedUnits.map((u) => ({
      id: u.id,
      code: u.code,
      name: u.name,
      kecamatan: u.kecamatan,
      kabupaten: u.kabupaten,
      provinsi: u.provinsi,
      phone: u.phone || '',
      isHeadquarters: u.id === DEFAULT_DINKES_ID || u.code === 'dinkes',
      totalCases: caseMap.get(u.id) || 0,
      totalEbs: ebsMap.get(u.id) || 0,
      accounts: allUsers
        .filter((usr) => usr.puskesmasId === u.id)
        .map((usr) => ({
          id: usr.id,
          name: usr.name,
          email: usr.loginAlias || usr.email,
          role: usr.role,
          roleTitle: usr.roleTitle,
          hasPassword: Boolean(usr.hasPassword),
          managedByEnv:
            envConfigured &&
            !usr.hasPassword &&
            usr.role === 'super_admin' &&
            (u.id === DEFAULT_DINKES_ID || u.id === DEFAULT_AMPARITA_ID),
        })),
    }));
    });
  } catch (error) {
    console.error('Failed listing Puskesmas directory:', error);
    throw new Error('Failed loading Puskesmas directory. Please try again later.', { cause: error });
  }
}

export async function createPuskesmasWithAccount(input: {
  unitName: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  phone?: string;
  officerName: string;
  email: string;
  password?: string;
  villageNames?: string[];
}) {
  try {
    await ensureDefaultAmparitaSeeded();
    const rawEmail = input.email.trim();
    const normEmail = normalizeAuthEmail(rawEmail);

    const existingUser = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${normEmail}`)
      .limit(1);

    if (existingUser[0]) {
      return {
        ok: false as const,
        status: 409,
        error: `Email '${rawEmail}' sudah terdaftar pada akun Puskesmas lain. Gunakan email berbeda untuk tiap Puskesmas.`,
      };
    }

    const baseSlug = slugifyUnitCode(input.unitName);
    const existingSlug = await db
      .select({ id: puskesmasUnits.id })
      .from(puskesmasUnits)
      .where(eq(puskesmasUnits.code, baseSlug))
      .limit(1);

    const code = existingSlug[0] ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}` : baseSlug;
    const puskesmasId = `pkm-${code}`;
    const villagesJson = buildInitialVillagesFromNames(input.villageNames, input.kabupaten);

    let passwordHash: string | null = null;
    let passwordSalt: string | null = null;
    if (input.password && input.password.trim().length > 0) {
      const hashed = hashPasswordScrypt(input.password);
      passwordHash = hashed.hash;
      passwordSalt = hashed.salt;
    }

    await db.transaction(async (tx) => {
      await tx.insert(puskesmasUnits).values({
        id: puskesmasId,
        code,
        name: input.unitName.trim().slice(0, 160),
        kecamatan: input.kecamatan.trim().slice(0, 120),
        kabupaten: input.kabupaten.trim().slice(0, 120),
        provinsi: input.provinsi.trim().slice(0, 120),
        phone: (input.phone || '').trim().slice(0, 40),
        villagesJson,
      });

      await tx.insert(users).values({
        uid: `local-${crypto.randomUUID()}`,
        email: normEmail,
        loginAlias: rawEmail,
        passwordHash,
        passwordSalt,
        puskesmasId,
        role: 'admin',
        name: input.officerName.trim().slice(0, 160),
        roleTitle: 'Petugas Surveilans & SKDR',
        phone: (input.phone || '').trim().slice(0, 40),
      });
    });

    return { ok: true as const, puskesmasId };
  } catch (error) {
    console.error('Failed creating Puskesmas unit & account:', error);
    throw new Error('Failed creating Puskesmas account. Please try again later.', { cause: error });
  }
}

export async function createAccountForExistingUnit(input: {
  puskesmasId: string;
  officerName: string;
  email: string;
  password?: string;
  phone?: string;
}) {
  try {
    await ensureDefaultAmparitaSeeded();
    const unitRows = await db
      .select()
      .from(puskesmasUnits)
      .where(eq(puskesmasUnits.id, input.puskesmasId))
      .limit(1);
    const targetUnit = unitRows[0];
    if (!targetUnit) {
      return {
        ok: false as const,
        status: 404,
        error: 'Unit Puskesmas tujuan tidak ditemukan.',
      };
    }

    const isHeadquarters = targetUnit.id === DEFAULT_DINKES_ID || targetUnit.code === 'dinkes';

    // Strict 1-account-per-unit policy for Admin Utama and every subordinate unit
    const existingUnitAccounts = await db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.puskesmasId, targetUnit.id));

    if (Number(existingUnitAccounts[0]?.cnt || 0) >= 1) {
      return {
        ok: false as const,
        status: 409,
        error: isHeadquarters
          ? 'Dinas Kesehatan (Admin Utama) hanya diperbolehkan memiliki 1 akun login.'
          : `Unit ${targetUnit.name} sudah memiliki 1 akun login. Setiap unit hanya diperbolehkan memiliki 1 akun.`,
      };
    }

    const rawEmail = input.email.trim();
    const normEmail = normalizeAuthEmail(rawEmail);

    const existingUser = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${normEmail}`)
      .limit(1);

    if (existingUser[0]) {
      return {
        ok: false as const,
        status: 409,
        error: `Email '${rawEmail}' sudah terdaftar pada akun lain. Gunakan alamat email berbeda.`,
      };
    }

    let passwordHash: string | null = null;
    let passwordSalt: string | null = null;
    if (input.password && input.password.trim().length > 0) {
      const hashed = hashPasswordScrypt(input.password);
      passwordHash = hashed.hash;
      passwordSalt = hashed.salt;
    }

    await db.insert(users).values({
      uid: `local-${crypto.randomUUID()}`,
      email: normEmail,
      loginAlias: rawEmail,
      passwordHash,
      passwordSalt,
      puskesmasId: targetUnit.id,
      role: isHeadquarters ? 'super_admin' : 'admin',
      name: input.officerName.trim().slice(0, 160),
      roleTitle: isHeadquarters
        ? 'Administrator Utama Surveilans Dinas Kesehatan'
        : 'Petugas Surveilans & SKDR',
      phone: (input.phone || targetUnit.phone || '').trim().slice(0, 40),
    });

    return { ok: true as const, unitName: targetUnit.name };
  } catch (error) {
    console.error('Failed creating account for existing unit:', error);
    throw new Error('Failed creating unit account. Please try again later.', { cause: error });
  }
}

export async function deleteUserAccountById(targetUserId: number, requesterUserId?: number) {
  try {
    await ensureDefaultAmparitaSeeded();
    const targetRows = await db
      .select({
        user: users,
        unit: puskesmasUnits,
      })
      .from(users)
      .leftJoin(puskesmasUnits, eq(users.puskesmasId, puskesmasUnits.id))
      .where(eq(users.id, targetUserId))
      .limit(1);

    const found = targetRows[0];
    if (!found) {
      return { ok: false as const, status: 404, error: 'Akun tidak ditemukan.' };
    }

    if (requesterUserId && found.user.id === requesterUserId) {
      return {
        ok: false as const,
        status: 400,
        error: 'Anda tidak dapat menghapus akun yang sedang Anda gunakan saat ini.',
      };
    }

    if (found.user.role === 'super_admin') {
      const superAdmins = await db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(users)
        .where(eq(users.role, 'super_admin'));
      const totalSuperAdmins = Number(superAdmins[0]?.cnt || 0);
      if (totalSuperAdmins <= 1) {
        return {
          ok: false as const,
          status: 400,
          error: 'Minimal harus tersisa satu akun Admin Utama Dinas Kesehatan.',
        };
      }
    }

    await db.transaction(async (tx) => {
      await tx.delete(authSessions).where(eq(authSessions.userId, found.user.id));
      await tx.delete(users).where(eq(users.id, found.user.id));
    });

    return {
      ok: true as const,
      deletedEmail: found.user.loginAlias || found.user.email,
      unitName: found.unit?.name || null,
    };
  } catch (error) {
    console.error('Failed deleting user account:', error);
    throw new Error('Failed deleting account. Please try again later.', { cause: error });
  }
}

export async function deletePuskesmasUnitById(unitId: string, requesterUserId?: number) {
  try {
    await ensureDefaultAmparitaSeeded();
    const cleanedId = String(unitId || '').trim();
    if (!cleanedId) {
      return { ok: false as const, status: 400, error: 'ID unit tidak valid.' };
    }

    const unitRows = await db
      .select()
      .from(puskesmasUnits)
      .where(eq(puskesmasUnits.id, cleanedId))
      .limit(1);
    const targetUnit = unitRows[0];
    if (!targetUnit) {
      return { ok: false as const, status: 404, error: 'Unit Puskesmas tidak ditemukan.' };
    }

    if (targetUnit.id === DEFAULT_DINKES_ID || targetUnit.code === 'dinkes') {
      return {
        ok: false as const,
        status: 400,
        error: 'Unit utama Dinas Kesehatan tidak dapat dihapus.',
      };
    }

    const unitUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.puskesmasId, targetUnit.id));

    if (requesterUserId && unitUsers.some((u) => u.id === requesterUserId)) {
      return {
        ok: false as const,
        status: 400,
        error: 'Tidak dapat menghapus unit yang terhubung langsung dengan akun aktif Anda.',
      };
    }

    await db.transaction(async (tx) => {
      for (const u of unitUsers) {
        await tx.delete(authSessions).where(eq(authSessions.userId, u.id));
      }
      await tx.delete(users).where(eq(users.puskesmasId, targetUnit.id));
      await tx.delete(skdrCases).where(eq(skdrCases.puskesmasId, targetUnit.id));
      await tx.delete(uploadLogs).where(eq(uploadLogs.puskesmasId, targetUnit.id));
      await tx.delete(ebsReports).where(eq(ebsReports.puskesmasId, targetUnit.id));
      await tx.delete(notifications).where(eq(notifications.puskesmasId, targetUnit.id));
      await tx.delete(puskesmasUnits).where(eq(puskesmasUnits.id, targetUnit.id));
    });

    return {
      ok: true as const,
      deletedUnitId: targetUnit.id,
      deletedUnitName: targetUnit.name,
      deletedAccountsCount: unitUsers.length,
    };
  } catch (error) {
    console.error('Failed deleting Puskesmas unit:', error);
    throw new Error('Failed deleting Puskesmas unit. Please try again later.', { cause: error });
  }
}

export type BoundaryLayerKey = 'kabupaten' | 'kecamatan' | 'desa';

export interface StoredBoundaryRecord {
  layer: BoundaryLayerKey;
  nameProperty: string | null;
  districtProperty: string | null;
  featureCount: number;
  geojson: any;
  updatedBy: string | null;
  updatedAt: string | null;
}

export async function getCentralAdminBoundaries(): Promise<{
  kabupaten: StoredBoundaryRecord | null;
  kecamatan: StoredBoundaryRecord | null;
  desa: StoredBoundaryRecord | null;
}> {
  try {
    return await withDbRetry(async () => {
      const rows = await db.select().from(adminBoundaries);
      const out: {
        kabupaten: StoredBoundaryRecord | null;
        kecamatan: StoredBoundaryRecord | null;
        desa: StoredBoundaryRecord | null;
      } = {
        kabupaten: null,
        kecamatan: null,
        desa: null,
      };
      for (const r of rows) {
        if (r.layer === 'kabupaten' || r.layer === 'kecamatan' || r.layer === 'desa') {
          out[r.layer] = {
            layer: r.layer,
            nameProperty: r.nameProperty || null,
            districtProperty: r.districtProperty || null,
            featureCount: Number(r.featureCount || 0),
            geojson: r.geojson,
            updatedBy: r.updatedBy || null,
            updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : null,
          };
        }
      }
      return out;
    });
  } catch (error) {
    console.error('Failed loading central admin boundaries:', error);
    throw new Error('Failed loading official boundary layers. Please try again later.', { cause: error });
  }
}

export async function saveCentralAdminBoundaryLayer(input: {
  layer: BoundaryLayerKey;
  nameProperty: string | null;
  districtProperty: string | null;
  featureCount: number;
  geojson: any;
  updatedBy: string;
}): Promise<StoredBoundaryRecord> {
  try {
    const now = new Date();
    await withDbRetry(async () => {
      await db
        .insert(adminBoundaries)
        .values({
          layer: input.layer,
          nameProperty: input.nameProperty,
          districtProperty: input.districtProperty,
          featureCount: input.featureCount,
          geojson: input.geojson,
          updatedBy: input.updatedBy,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: adminBoundaries.layer,
          set: {
            nameProperty: input.nameProperty,
            districtProperty: input.districtProperty,
            featureCount: input.featureCount,
            geojson: input.geojson,
            updatedBy: input.updatedBy,
            updatedAt: now,
          },
        });
    });

    return {
      layer: input.layer,
      nameProperty: input.nameProperty,
      districtProperty: input.districtProperty,
      featureCount: input.featureCount,
      geojson: input.geojson,
      updatedBy: input.updatedBy,
      updatedAt: now.toISOString(),
    };
  } catch (error) {
    console.error('Failed saving central admin boundary layer:', error);
    throw new Error('Failed saving official boundary layer. Please try again later.', { cause: error });
  }
}

export async function deleteCentralAdminBoundaryLayer(layer: BoundaryLayerKey): Promise<void> {
  try {
    await withDbRetry(async () => {
      await db.delete(adminBoundaries).where(eq(adminBoundaries.layer, layer));
    });
  } catch (error) {
    console.error('Failed deleting central admin boundary layer:', error);
    throw new Error('Failed deleting official boundary layer. Please try again later.', { cause: error });
  }
}

export interface StoredUnitBoundaryRecord {
  puskesmasId: string;
  nameProperty: string | null;
  featureCount: number;
  geojson: any;
  updatedBy: string | null;
  updatedAt: string | null;
}

export async function getUnitBoundaryById(
  puskesmasId: string
): Promise<StoredUnitBoundaryRecord | null> {
  try {
    return await withDbRetry(async () => {
      const cleaned = String(puskesmasId || '').trim();
      if (!cleaned || cleaned === ALL_UNITS_SCOPE_ID) return null;
      const rows = await db
        .select()
        .from(unitBoundaries)
        .where(eq(unitBoundaries.puskesmasId, cleaned))
        .limit(1);
      const r = rows[0];
      if (!r) return null;
      return {
        puskesmasId: r.puskesmasId,
        nameProperty: r.nameProperty || null,
        featureCount: Number(r.featureCount || 0),
        geojson: r.geojson,
        updatedBy: r.updatedBy || null,
        updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : null,
      };
    });
  } catch (error) {
    console.error('Failed loading unit boundary:', error);
    throw new Error('Failed loading unit boundary. Please try again later.', { cause: error });
  }
}

export async function saveUnitBoundary(input: {
  puskesmasId: string;
  nameProperty: string | null;
  featureCount: number;
  geojson: any;
  updatedBy: string;
}): Promise<StoredUnitBoundaryRecord> {
  try {
    const now = new Date();
    await withDbRetry(async () => {
      await db
        .insert(unitBoundaries)
        .values({
          puskesmasId: input.puskesmasId,
          nameProperty: input.nameProperty,
          featureCount: input.featureCount,
          geojson: input.geojson,
          updatedBy: input.updatedBy,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: unitBoundaries.puskesmasId,
          set: {
            nameProperty: input.nameProperty,
            featureCount: input.featureCount,
            geojson: input.geojson,
            updatedBy: input.updatedBy,
            updatedAt: now,
          },
        });
    });

    return {
      puskesmasId: input.puskesmasId,
      nameProperty: input.nameProperty,
      featureCount: input.featureCount,
      geojson: input.geojson,
      updatedBy: input.updatedBy,
      updatedAt: now.toISOString(),
    };
  } catch (error) {
    console.error('Failed saving unit boundary:', error);
    throw new Error('Failed saving unit boundary. Please try again later.', { cause: error });
  }
}

export async function deleteUnitBoundary(puskesmasId: string): Promise<void> {
  try {
    await withDbRetry(async () => {
      await db.delete(unitBoundaries).where(eq(unitBoundaries.puskesmasId, puskesmasId));
    });
  } catch (error) {
    console.error('Failed deleting unit boundary:', error);
    throw new Error('Failed deleting unit boundary. Please try again later.', { cause: error });
  }
}

