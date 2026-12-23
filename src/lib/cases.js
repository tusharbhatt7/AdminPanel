/** Status vocabulary shared by accident reports and complaints. */

export const UNRESOLVED = ['open', 'in_progress'];
export const FINISHED = ['resolved', 'closed'];

export const CASE_STATUS = {
    open: { label: 'Open', tone: 'warn' },
    in_progress: { label: 'In progress', tone: 'info' },
    resolved: { label: 'Resolved', tone: 'ok' },
    closed: { label: 'Closed', tone: 'neutral' },
};

export const caseStatusMeta = (status) =>
    CASE_STATUS[status] ?? { label: status || 'Unknown', tone: 'neutral' };

// The same steps are enforced by validCaseStep() in firestore.rules.
const NEXT = { open: ['in_progress'], in_progress: ['resolved', 'closed'] };
export const nextStatuses = (status) => NEXT[status] ?? [];

export const STEP_LABEL = {
    in_progress: 'Start working on it',
    resolved: 'Mark resolved',
    closed: 'Close',
};

export const ROLE_LABEL = { customer: 'Rider', driver: 'Driver' };
export const roleLabel = (role) => ROLE_LABEL[role] ?? role ?? 'Unknown';

// Exactly the strings the apps send.
export const COMPLAINT_CATEGORIES = {
    customer: [
        'Driver behaviour', 'Rash or unsafe driving', 'Overcharged / fare issue', 'Payment or refund',
        'Vehicle condition', 'Lost item', 'App problem', 'Other',
    ],
    driver: [
        'Customer behaviour', 'Payment not received', 'Wallet or commission',
        'Ride or order issue', 'App problem', 'Other',
    ],
};
