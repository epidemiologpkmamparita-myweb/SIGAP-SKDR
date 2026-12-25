import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  ALL_UNITS_SCOPE_ID,
  formatClientUser,
  getPuskesmasUnitById,
  syncFirebaseUser,
  verifyAppSession,
} from '../db/puskesmasStore.ts';

export interface ActiveUnitInfo {
  id: string;
  code: string;
  name: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
}

export interface AuthContext {
  user: ReturnType<typeof formatClientUser>;
  authMethod: 'firebase' | 'session';
  rawToken: string;
  activePuskesmasId: string | null;
  activeUnit: ActiveUnitInfo | null;
}

export interface AuthRequest extends Request {
  authContext?: AuthContext;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function toActiveUnitInfo(
  user: ReturnType<typeof formatClientUser>,
  override?: Awaited<ReturnType<typeof getPuskesmasUnitById>>
): ActiveUnitInfo | null {
  if (override) {
    return {
      id: override.id,
      code: override.code,
      name: override.name,
      kecamatan: override.kecamatan,
      kabupaten: override.kabupaten,
      provinsi: override.provinsi,
    };
  }
  if (!user.puskesmasId) return null;
  return {
    id: user.puskesmasId,
    code: user.puskesmasCode || '',
    name: user.unit,
    kecamatan: user.kecamatan,
    kabupaten: user.kabupaten,
    provinsi: user.provinsi,
  };
}

async function resolveScopedUnitContext(
  req: Request,
  user: ReturnType<typeof formatClientUser>
): Promise<{ activePuskesmasId: string | null; activeUnit: ActiveUnitInfo | null }> {
  // Security boundary: ONLY Dinas Kesehatan super_admin may switch active unit scope via header.
  // Non-super_admin Puskesmas accounts are always locked to their own assigned puskesmasId.
  if (user.role === 'super_admin') {
    const rawHeader = req.headers['x-active-unit-id'];
    const requestedId =
      typeof rawHeader === 'string' && rawHeader.trim() ? rawHeader.trim().slice(0, 80) : '';
    if (requestedId === ALL_UNITS_SCOPE_ID) {
      return {
        activePuskesmasId: ALL_UNITS_SCOPE_ID,
        activeUnit: {
          id: ALL_UNITS_SCOPE_ID,
          code: ALL_UNITS_SCOPE_ID,
          name: user.unit || 'Semua Unit (Rekap Kabupaten)',
          kecamatan: '',
          kabupaten: user.kabupaten || 'Kab. Sidenreng Rappang',
          provinsi: user.provinsi || 'Sulawesi Selatan',
        },
      };
    }
    if (requestedId && requestedId !== user.puskesmasId) {
      const targetUnit = await getPuskesmasUnitById(requestedId);
      if (targetUnit) {
        return {
          activePuskesmasId: targetUnit.id,
          activeUnit: toActiveUnitInfo(user, targetUnit),
        };
      }
    }
  }

  return {
    activePuskesmasId: user.puskesmasId,
    activeUnit: toActiveUnitInfo(user),
  };
}

export async function resolveAuthFromRequest(req: Request): Promise<AuthContext | null> {
  const token = extractBearerToken(req);
  if (!token) return null;

  if (token.startsWith('skdr_sess_')) {
    const verified = await verifyAppSession(token);
    if (!verified) return null;
    const formattedUser = formatClientUser(verified.user, verified.unit);
    const scoped = await resolveScopedUnitContext(req, formattedUser);
    return {
      user: formattedUser,
      authMethod: 'session',
      rawToken: token,
      ...scoped,
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) {
      return null;
    }
    const synced = await syncFirebaseUser({
      uid: decoded.uid,
      email: decoded.email,
      displayName: decoded.name || null,
    });
    const formattedUser = formatClientUser(synced.user, synced.unit);
    const scoped = await resolveScopedUnitContext(req, formattedUser);
    return {
      user: formattedUser,
      authMethod: 'firebase',
      rawToken: token,
      ...scoped,
    };
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const context = await resolveAuthFromRequest(req);
    if (!context) {
      res.status(401).json({
        error: 'Sesi autentikasi tidak valid atau telah berakhir. Silakan login kembali.',
      });
      return;
    }
    req.authContext = context;
    next();
  } catch (error) {
    console.error('Auth middleware failure:', error);
    res.status(500).json({ error: 'Gagal memverifikasi sesi autentikasi.' });
  }
};

export const requireAssignedPuskesmas = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.authContext) {
    res.status(401).json({ error: 'Sesi autentikasi tidak valid.' });
    return;
  }
  if (!req.authContext.activePuskesmasId) {
    res.status(403).json({
      error: 'Akun Anda belum terhubung ke unit Puskesmas. Silakan daftarkan unit Puskesmas Anda terlebih dahulu.',
      needsOnboarding: true,
    });
    return;
  }
  next();
};

export const requireSuperAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.authContext) {
    res.status(401).json({ error: 'Sesi autentikasi tidak valid.' });
    return;
  }
  if (req.authContext.user.role !== 'super_admin') {
    res.status(403).json({
      error: 'Akses ditolak. Hanya Admin Utama Dinas Kesehatan yang dapat mengelola daftar unit dan akun Puskesmas.',
    });
    return;
  }
  next();
};
