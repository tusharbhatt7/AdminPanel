import {
    collection, doc, onSnapshot, query, where, orderBy, limit, updateDoc, serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import { toDate } from '../lib/rideStatus';
import { UNRESOLVED, FINISHED } from '../lib/cases';

/**
 * SOS alerts, accident reports, complaints and mid-trip cancel requests.
 *
 * The live queues are deliberately unordered queries, sorted here. orderBy
 * silently drops any document missing the field, and an emergency that never
 * reaches the screen because its createdAt was absent is the worst outcome this
 * file could have. It also means the queues need no composite index. Only the
 * finished lists, which grow without bound, are ordered and limited server-side.
 */

const rowOf = (d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) });
const timeOf = (row, field = 'createdAt') => toDate(row[field])?.getTime() ?? Date.now();

const newestFirst = (rows) => rows.sort((a, b) => timeOf(b) - timeOf(a));
const oldestFirst = (rows) => rows.sort((a, b) => timeOf(a) - timeOf(b));

const listen = (label, q, onRows, onError) =>
    onSnapshot(q, (snap) => onRows(snap.docs.map(rowOf)), (error) => {
        console.error(`${label} listen failed:`, error);
        onError?.(error);
    });

// ── SOS ──────────────────────────────────────────────────────────────────────

/**
 * Active alerts. `onData` also receives whether the data came from cache, which
 * is how a dropped connection shows up: Firestore keeps serving the last list
 * without raising an error.
 */
export const listenActiveSos = (onData, onError) =>
    onSnapshot(
        query(collection(db, 'sos_alerts'), where('status', '==', 'active')),
        { includeMetadataChanges: true },
        (snap) => onData(newestFirst(snap.docs.map(rowOf)), { fromCache: snap.metadata.fromCache }),
        (error) => { console.error('SOS listen failed:', error); onError?.(error); },
    );

/** status is 'resolved_by_user' or 'resolved'. */
export const listenSosHistory = (status, onRows, onError, pageSize = 50) =>
    listen('SOS history', query(
        collection(db, 'sos_alerts'), where('status', '==', status), orderBy('createdAt', 'desc'), limit(pageSize),
    ), onRows, onError);

export const resolveSos = (alertId, { resolvedBy, adminNote }) =>
    updateDoc(doc(db, 'sos_alerts', alertId), {
        status: 'resolved',
        resolvedBy,
        resolvedAt: serverTimestamp(),
        ...(adminNote ? { adminNote } : {}),
    });

// ── Accident reports and complaints ──────────────────────────────────────────

/** Everything still open or in progress, open first, newest first within each. */
export const listenUnresolved = (name, onRows, onError) =>
    listen(name, query(collection(db, name), where('status', 'in', UNRESOLVED)), (rows) => onRows(
        newestFirst(rows).sort((a, b) => UNRESOLVED.indexOf(a.status) - UNRESOLVED.indexOf(b.status)),
    ), onError);

export const listenFinished = (name, pageSize, onRows, onError) =>
    listen(`${name} (finished)`, query(
        collection(db, name), where('status', 'in', FINISHED), orderBy('createdAt', 'desc'), limit(pageSize),
    ), onRows, onError);

export const updateAccident = (id, patch) => updateDoc(doc(db, 'accident_reports', id), patch);

export const setComplaintStatus = (id, status) => updateDoc(doc(db, 'complaints', id), { status });

export const replyToComplaint = (id, adminReply, repliedBy) =>
    updateDoc(doc(db, 'complaints', id), { adminReply, repliedBy, repliedAt: serverTimestamp() });

// ── Mid-trip cancel requests ─────────────────────────────────────────────────

export const listenPendingCancelRequests = (onRows, onError) =>
    listen('Cancel requests', query(
        collection(db, 'ride_cancel_requests'), where('status', '==', 'pending'),
    ), (rows) => onRows(oldestFirst(rows)), onError);

/**
 * Approve or reject. Only these four fields may be written, and only on a
 * pending request; the rules refuse anything else. Approving triggers the
 * onCancelRequestReviewed function, which cancels the ride.
 */
export const reviewCancelRequest = (rideId, { approve, reviewedBy, rejectionNote }) =>
    updateDoc(doc(db, 'ride_cancel_requests', rideId), {
        status: approve ? 'approved' : 'rejected',
        reviewedAt: serverTimestamp(),
        reviewedBy,
        ...(approve ? {} : { rejectionNote }),
    });

/** The ride behind a request or report, live. Null when it does not exist. */
export const listenRide = (rideId, onRide, onError) =>
    onSnapshot(doc(db, 'ride_requests', rideId),
        (snap) => onRide(snap.exists() ? { id: snap.id, ...snap.data() } : null),
        (error) => { console.error('Ride listen failed:', error); onError?.(error); });
