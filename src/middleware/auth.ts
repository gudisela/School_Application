import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { departments, users } from '../db/schema.ts';
import { isValidRole } from '../shared/academicLogic.ts';
import type { UserProfile, UserRole } from '../shared/types.ts';

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  userProfile?: UserProfile;
  effectiveRole?: UserRole;
}

export async function upsertAndLoadUser(
  uid: string,
  email: string,
  displayName?: string,
): Promise<UserProfile> {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const row = existing[0];
      const dept = row.departmentId
        ? await db.select().from(departments).where(eq(departments.id, row.departmentId)).limit(1)
        : [];
      return {
        id: row.id,
        uid: row.uid,
        email: row.email,
        name: row.name,
        role: (isValidRole(row.role) ? row.role : 'teacher') as UserRole,
        departmentId: row.departmentId,
        departmentName: dept[0]?.name ?? null,
        designation: row.designation,
        assignedSubjects: row.assignedSubjects ?? [],
        assignedGrades: row.assignedGrades ?? [],
        active: row.active,
      };
    }

    const adminCountRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'admin'));
    const hasAdmin = (adminCountRes[0]?.count ?? 0) > 0;
    const defaultRole: UserRole = hasAdmin ? 'teacher' : 'admin';
    const fallbackName =
      displayName && displayName.trim().length > 0
        ? displayName.trim()
        : email.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email,
        name: fallbackName,
        role: defaultRole,
        designation: defaultRole === 'admin' ? 'Academic Administrator' : 'Subject Teacher',
        assignedSubjects: ['Physics', 'Mathematics'],
        assignedGrades: ['Grade 9', 'Grade 10'],
        active: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();

    const row = inserted[0];
    return {
      id: row.id,
      uid: row.uid,
      email: row.email,
      name: row.name,
      role: (isValidRole(row.role) ? row.role : 'teacher') as UserRole,
      departmentId: row.departmentId,
      departmentName: null,
      designation: row.designation,
      assignedSubjects: row.assignedSubjects ?? [],
      assignedGrades: row.assignedGrades ?? [],
      active: row.active,
    };
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is missing.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    const profile = await upsertAndLoadUser(
      decoded.uid,
      decoded.email ?? `${decoded.uid}@school.local`,
      decoded.name,
    );
    if (!profile.active) {
      res.status(403).json({ error: 'Your account has been deactivated. Contact the Administrator.' });
      return;
    }
    const previewHeader = String(req.headers['x-preview-role'] ?? '').trim();
    const effectiveRole: UserRole =
      profile.role === 'admin' && isValidRole(previewHeader) ? previewHeader : profile.role;

    req.userProfile = { ...profile, effectiveRole };
    req.effectiveRole = effectiveRole;
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'Your session is invalid or has expired. Please sign in again.' });
  }
};

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const role = req.effectiveRole ?? req.userProfile?.role;
    if (!role || (!allowedRoles.includes(role) && req.userProfile?.role !== 'admin')) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}
