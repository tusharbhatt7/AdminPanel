import {
    collection, deleteField, doc, getDoc, onSnapshot, query, where, orderBy, limit, setDoc, updateDoc,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../firebase';
import { toDate } from '../lib/rideStatus';

const financialRef = () => doc(db, 'app_config', 'financial_settings');
const supportRef = () => doc(db, 'app_config', 'support');

const read = async (ref) => {
    const snap = await getDoc(ref);
    return snap.exists() ? snap.data() : {};
};

export const fetchFinancialSettings = () => read(financialRef());

/** Only the changed fields. The function validates and writes them. */
export const saveFinancialSettings = async (changed) => {
    if (!functions) throw new Error('Firebase is not configured.');
    await httpsCallable(functions, 'adminSaveFinancialSettings')(changed);
};

export const fetchSupportContacts = () => read(supportRef());

// merge, so the document is created when missing and any other field on it is
// left alone.
export const saveSupportContacts = ({ phone, email, whatsapp }) =>
    setDoc(supportRef(), { phone, email, whatsapp }, { merge: true });

// ── Low balance and ride access ──────────────────────────────────────────────

const rowsOf = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

/** Drivers below the threshold now, longest-standing first. */
export const listenLowBalance = (onRows, onError) =>
    onSnapshot(
        query(collection(db, 'wallet_alerts'), where('status', '==', 'low')),
        (snap) => onRows(rowsOf(snap).sort((a, b) =>
            (toDate(a.since)?.getTime() ?? 0) - (toDate(b.since)?.getTime() ?? 0))),
        (error) => { console.error('Low balance listen failed:', error); onError?.(error); },
    );

export const listenResolvedLowBalance = (onRows, onError) =>
    onSnapshot(
        query(collection(db, 'wallet_alerts'), where('status', '==', 'resolved'), orderBy('resolvedAt', 'desc'), limit(50)),
        (snap) => onRows(rowsOf(snap)),
        (error) => { console.error('Low balance history failed:', error); onError?.(error); },
    );

export const listenDriver = (driverId, onDriver, onError) =>
    onSnapshot(doc(db, 'drivers', driverId),
        (snap) => onDriver(snap.exists() ? { id: snap.id, ...snap.data() } : null),
        (error) => { console.error('Driver listen failed:', error); onError?.(error); });

/** 'allow', 'block', or null to delete the field and follow the global setting. */
export const setRideAccess = (driverId, value) =>
    updateDoc(doc(db, 'drivers', driverId), { walletRideAccess: value ?? deleteField() });
