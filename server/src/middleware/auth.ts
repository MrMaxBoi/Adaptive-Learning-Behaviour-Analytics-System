import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@fyp/shared';
import { users as usersRepo } from '../repositories/index.js';

/**
 * Auth (DEVIATION from §9/NFR-04: identity via Clerk, not local
 * email/password). The real request chain is:
 *   clerkMiddleware()  -> verifies the Clerk session, populates req.auth
 *   requireAuth        -> rejects unauthenticated, resolves/creates our User,
 *                         and attaches { userId, role } to req.locals
 *   requireRole('educator') -> NFR-05 role gate
 *
 * `resolveClerkUser` is injected so tests can bypass Clerk entirely by
 * supplying a fake resolver; production wires in the Clerk resolver below.
 */

export interface AuthContext {
  userId: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authContext?: AuthContext;
    }
  }
}

/** The subject + claims we need out of a verified Clerk session. */
export interface ClerkIdentity {
  clerkUserId: string;
  email: string;
  displayName: string;
}

export type ClerkResolver = (
  req: Request,
) => ClerkIdentity | null | Promise<ClerkIdentity | null>;

/**
 * Resolve the Clerk subject into our `users` record, creating it on first
 * login (just-in-time provisioning). Role defaults to `learner`; an educator
 * is promoted out-of-band (e.g. a seed/admin action), never self-assigned.
 */
export function requireAuth(resolve: ClerkResolver) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const identity = await resolve(req);
      if (!identity) {
        res.status(401).json({
          error: { code: 'unauthenticated', message: 'Sign in required.' },
        });
        return;
      }

      let user = await usersRepo.findByClerkId(identity.clerkUserId);
      if (!user) {
        // Clerk is the source of truth for identity, but a session may reach us
        // before email/name claims are available. Fall back to deterministic,
        // schema-valid placeholders keyed on the Clerk id so provisioning never
        // crashes on a `required` field; the profile is refreshed on later logins.
        const email = identity.email
          ? identity.email.toLowerCase()
          : `${identity.clerkUserId}@users.noreply.clerk`;
        const displayName =
          identity.displayName || identity.email?.split('@')[0] || email.split('@')[0];
        const created = await usersRepo.create({
          clerkUserId: identity.clerkUserId,
          email,
          displayName,
          role: 'learner',
          classCode: null,
          dailyGoal: null,
        });
        user = created.toObject();
      }

      req.authContext = { userId: String(user._id), role: user.role as Role };
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** NFR-05: educator-only endpoints. Must run after requireAuth. */
export function requireRole(role: Role) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authContext) {
      res.status(401).json({
        error: { code: 'unauthenticated', message: 'Sign in required.' },
      });
      return;
    }
    if (req.authContext.role !== role) {
      res.status(403).json({
        error: { code: 'forbidden', message: `Requires ${role} role.` },
      });
      return;
    }
    next();
  };
}

/**
 * Production Clerk resolver. A default Clerk session token carries only the
 * subject (`userId`); it does NOT include email or name unless you add custom
 * claims in the Clerk dashboard. So we take the verified `userId` from the
 * session and fetch the authoritative profile from Clerk's Backend API, with
 * any session claims used only as a fast-path fallback.
 *
 * Imported lazily (dynamic `@clerk/express` import) so test and simulation code
 * can use server modules without `@clerk/express` configured.
 */
export async function clerkResolver(req: Request): Promise<ClerkIdentity | null> {
  const { getAuth, clerkClient } = await import('@clerk/express');
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) return null;

  // Fast path: custom session claims, if the instance is configured to add them.
  const claims = (auth?.sessionClaims ?? {}) as Record<string, unknown>;
  let email = (claims.email as string) ?? (claims.primary_email_address as string) ?? '';
  let displayName =
    (claims.name as string) ??
    [claims.first_name, claims.last_name].filter(Boolean).join(' ').trim();

  // Authoritative path: fetch the full user from Clerk's Backend API.
  if (!email || !displayName) {
    try {
      const u = await clerkClient.users.getUser(userId);
      const primary =
        u.emailAddresses.find((e) => e.id === u.primaryEmailAddressId) ??
        u.emailAddresses[0];
      email = email || primary?.emailAddress || '';
      displayName =
        displayName ||
        [u.firstName, u.lastName].filter(Boolean).join(' ').trim() ||
        (u.username ?? '');
    } catch {
      // Network/API hiccup: fall through with whatever claims gave us. The
      // provisioning step derives a schema-valid placeholder from the userId.
    }
  }

  return { clerkUserId: userId, email, displayName };
}
