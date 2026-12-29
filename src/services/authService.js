import {
    signInWithEmailAndPassword, signOut, sendPasswordResetEmail,
    updatePassword, reauthenticateWithCredential, EmailAuthProvider,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { recordAudit, AUDIT_ACTIONS } from './auditService';
import { ROLES } from '../lib/roles';

/**
 * Passwords are never handled by this application. Firebase Auth hashes them
 * server-side with scrypt and issues a short-lived ID token plus a refresh
 * token, which the SDK stores and rotates. Nothing here reads, stores or logs a
 * password, and no password is ever placed in an audit record.
 */

// Client-side lockout. Deliberately modest: it improves the experience and
// records the attempt, but it lives in localStorage and is trivially cleared.
// The protection that actually counts is Firebase Auth's own server-side
// throttling, which this cannot replace.
const LOCKOUT_KEY = 'fc-login-attempts';
export const MAX_ATTEMPTS = 5;
export const LOCKOUT_MS = 5 * 60 * 1000;

const readAttempts = () => {
    try {
        return JSON.parse(localStorage.getItem(LOCKOUT_KEY) || '{}');
    } catch {
        return {};
    }
};

const writeAttempts = (v) => {
    try {
        localStorage.setItem(LOCKOUT_KEY, JSON.stringify(v));
    } catch { /* private mode — lockout simply does not persist */ }
};

export const lockoutState = (email) => {
    const key = (email || '').toLowerCase();
    const rec = readAttempts()[key];
    if (!rec) return { locked: false, remaining: MAX_ATTEMPTS, until: 0 };
    if (rec.until && rec.until > Date.now()) {
        return { locked: true, remaining: 0, until: rec.until };
    }
    return { locked: false, remaining: Math.max(MAX_ATTEMPTS - (rec.count || 0), 0), until: 0 };
};

const noteFailure = (email) => {
    const key = (email || '').toLowerCase();
    const all = readAttempts();
    const rec = all[key] || { count: 0, until: 0 };
    rec.count = (rec.count || 0) + 1;
    if (rec.count >= MAX_ATTEMPTS) rec.until = Date.now() + LOCKOUT_MS;
    all[key] = rec;
    writeAttempts(all);
    return rec;
};

const clearFailures = (email) => {
    const all = readAttempts();
    delete all[(email || '').toLowerCase()];
    writeAttempts(all);
};

export const normaliseEmail = (raw) => String(raw ?? '').trim().toLowerCase();

export const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);

/** The signed-in user's role record. Absent means no panel access. */
export const fetchProfile = async (uid) => {
    const snap = await getDoc(doc(db, 'admin_users', uid));
    return snap.exists() ? { uid, ...snap.data() } : null;
};

export class AuthError extends Error {
    constructor(code, message, firebaseCode = null) {
        super(message);
        this.code = code;
        // The raw Firebase code, shown small under the message so a failed
        // sign-in can be diagnosed without database access.
        this.firebaseCode = firebaseCode;
    }
}

// Firebase codes that really mean "wrong email or password". With email
// enumeration protection on, all of these arrive as auth/invalid-credential.
const CREDENTIAL_ERRORS = new Set([
    'auth/invalid-credential',
    'auth/wrong-password',
    'auth/user-not-found',
    'auth/invalid-login-credentials',
]);

// Everything else used to be reported as "password incorrect" too, which is
// why a correct password (even straight after a reset) appeared to be wrong.
const SIGN_IN_ERROR_MESSAGES = {
    'auth/too-many-requests':
        'Sign-in for this account is temporarily blocked by Firebase after too many attempts. '
        + 'Wait 15–30 minutes and try again with the correct password, or reset the password.',
    'auth/user-disabled':
        'This account is disabled in Firebase Authentication. A superuser must re-enable it in the Firebase console.',
    'auth/network-request-failed':
        'Could not reach the sign-in server. Check your internet connection and try again.',
    'auth/operation-not-allowed':
        'Email/password sign-in is turned off for this Firebase project.',
    'auth/invalid-api-key': 'The panel is misconfigured (invalid Firebase API key).',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'The panel is misconfigured (invalid Firebase API key).',
    'auth/unauthorized-domain': 'This site is not an authorised domain for the Firebase project.',
    'auth/internal-error': 'Firebase returned an internal error. Please try again.',
};

export const login = async (rawEmail, password) => {
    const email = normaliseEmail(rawEmail);

    if (!isValidEmail(email)) throw new AuthError('invalid-email', 'Enter a valid email address.');
    if (!password) throw new AuthError('missing-password', 'Enter your password.');

    const lock = lockoutState(email);
    if (lock.locked) {
        const mins = Math.ceil((lock.until - Date.now()) / 60000);
        throw new AuthError('locked', `Too many failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`);
    }

    let credential;
    try {
        credential = await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
        const code = error?.code || 'unknown';
        const isCredentialError = CREDENTIAL_ERRORS.has(code);
        // Only a genuinely wrong email/password counts toward the local lockout;
        // a throttle, a network drop or a config fault is not the user's guess.
        const rec = isCredentialError ? noteFailure(email) : null;
        await recordAudit({
            actor: { uid: null, email, role: null },
            action: AUDIT_ACTIONS.LOGIN_FAILED,
            targetType: 'account',
            targetLabel: email,
            status: 'failure',
            metadata: { reason: code, attempt: rec?.count ?? null },
        });
        if (isCredentialError) {
            // Deliberately coarse: never echo which half was wrong.
            throw new AuthError('invalid-credentials', 'Email or password is incorrect.', code);
        }
        console.warn('[auth] sign-in failed:', code, error?.message);
        throw new AuthError(code, SIGN_IN_ERROR_MESSAGES[code]
            ?? 'Sign-in failed. Please try again or contact a superuser.', code);
    }

    // The password was accepted by this point. A failure here is a server-side
    // access fault, most often a rules deploy without the admin_users block, so
    // say that rather than sending the person off to reset a correct password.
    let profile;
    try {
        profile = await fetchProfile(credential.user.uid);
    } catch (error) {
        const code = error?.code ? `firestore/${error.code}` : 'unknown';
        console.error('[auth] role record unreadable after sign-in:', code, error?.message);
        await signOut(auth);
        throw new AuthError(
            'role-unreadable',
            error?.code === 'permission-denied'
                ? 'Your password is correct, but the database refused to load your panel role. '
                    + 'Do not reset the password: the live Firestore rules need to be checked.'
                : 'Your password is correct, but your panel role could not be loaded. '
                    + 'Check your connection and try again.',
            code,
        );
    }

    // An account with no role record, or a deactivated one, is not allowed in —
    // even though Firebase Auth accepted the password.
    if (!profile || profile.isActive === false) {
        await recordAudit({
            actor: { uid: credential.user.uid, email, role: profile?.role ?? null },
            action: AUDIT_ACTIONS.LOGIN_FAILED,
            targetType: 'account',
            targetId: credential.user.uid,
            targetLabel: email,
            status: 'failure',
            metadata: { reason: profile ? 'account_deactivated' : 'no_role_assigned' },
        });
        await signOut(auth);
        throw new AuthError(
            profile ? 'deactivated' : 'no-access',
            profile
                ? 'This account has been deactivated. Contact a superuser.'
                : 'This account has no panel access. Ask a superuser to add you.',
        );
    }

    clearFailures(email);

    // Only a "last seen" stamp; failing to write it must not block a sign-in.
    try {
        await setDoc(
            doc(db, 'admin_users', credential.user.uid),
            { lastLoginAt: serverTimestamp() },
            { merge: true },
        );
    } catch (error) {
        console.warn('[auth] could not stamp lastLoginAt:', error?.code);
    }

    await recordAudit({
        actor: { uid: credential.user.uid, email, role: profile.role },
        action: AUDIT_ACTIONS.LOGIN,
        targetType: 'account',
        targetId: credential.user.uid,
        targetLabel: email,
    });

    return { user: credential.user, profile };
};

export const logout = async (actor) => {
    await recordAudit({ actor, action: AUDIT_ACTIONS.LOGOUT, targetType: 'account', targetId: actor?.uid });
    await signOut(auth);
};

/** Sends a reset link. Never reveals whether the address is registered. */
export const requestPasswordReset = async (rawEmail, actor = null) => {
    const email = normaliseEmail(rawEmail);
    if (!isValidEmail(email)) throw new AuthError('invalid-email', 'Enter a valid email address.');
    try {
        await sendPasswordResetEmail(auth, email);
    } catch (error) {
        if (error.code !== 'auth/user-not-found') throw error;
    }
    // A fresh password should not walk straight into a stale local lockout.
    clearFailures(email);
    await recordAudit({
        actor: actor ?? { uid: null, email, role: null },
        action: AUDIT_ACTIONS.PASSWORD_RESET_SENT,
        targetType: 'account',
        targetLabel: email,
    });
    return true;
};

/** Changing your own password. Firebase requires a recent sign-in, so re-auth first. */
export const changeOwnPassword = async (currentPassword, newPassword, actor) => {
    const user = auth.currentUser;
    if (!user) throw new AuthError('no-session', 'You are not signed in.');
    if (!newPassword || newPassword.length < 8) {
        throw new AuthError('weak-password', 'Use at least 8 characters.');
    }
    try {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
    } catch {
        await recordAudit({
            actor, action: AUDIT_ACTIONS.PASSWORD_CHANGED, targetType: 'account',
            targetId: user.uid, status: 'failure', metadata: { reason: 'reauth_failed' },
        });
        throw new AuthError('reauth-failed', 'Current password is incorrect.');
    }
    await updatePassword(user, newPassword);
    await recordAudit({ actor, action: AUDIT_ACTIONS.PASSWORD_CHANGED, targetType: 'account', targetId: user.uid });
    return true;
};

export const DEFAULT_ROLE = ROLES.VIEWER;
