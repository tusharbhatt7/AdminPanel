/** Field definitions and validation for the settings screens. */

export const FINANCIAL_FIELDS = [
    { key: 'commissionPercent', group: 'commission', label: 'Main commission rate', unit: '%', fallback: 10, min: 0, max: 50, help: 'Per ride, for drivers without a subscription.' },
    { key: 'walletLowBalanceThreshold', group: 'balance', label: 'Low balance threshold', unit: '₹', fallback: 100, min: 0, help: 'Below this, the driver and the admin team are alerted.' },
    { key: 'walletNegativeLimitDefault', group: 'balance', label: 'Cash ride limit', unit: '₹', fallback: -500, max: 0, help: 'At or below this balance, cash rides stop. Zero or negative.' },
    { key: 'minRechargeAmount', group: 'transfers', label: 'Smallest recharge', unit: '₹', fallback: 100, min: 1 },
    { key: 'minWithdrawalAmount', group: 'transfers', label: 'Smallest withdrawal', unit: '₹', fallback: 100, min: 1 },
];

export const CATEGORIES = [
    ['bike', 'Bike'], ['auto', 'Auto'], ['mini', 'Mini'], ['sedan', 'Sedan'], ['suv', 'SUV'],
    ['parcel', 'Parcel by bike'], ['auto_parcel', 'Parcel by auto'], ['cab_parcel', 'Parcel by cab'],
];

/** Text inputs hold strings; this is the form for a stored document. */
export const toForm = (stored) => ({
    ...Object.fromEntries(FINANCIAL_FIELDS.map((f) => [f.key, String(stored[f.key] ?? f.fallback)])),
    blockRidesWhenLowBalance: stored.blockRidesWhenLowBalance === true,
    categories: Object.fromEntries(CATEGORIES.map(([k]) => [k, String(stored.commissionPercentByCategory?.[k] ?? '')])),
});

const check = (text, { min = -Infinity, max = Infinity }) => {
    const value = Number(text);
    if (String(text).trim() === '' || !Number.isFinite(value)) return 'Enter a number.';
    if (value < min && max !== Infinity) return `Enter a number from ${min} to ${max}.`;
    if (value < min) return `Enter ${min} or more.`;
    if (value > max) return min !== -Infinity ? `Enter a number from ${min} to ${max}.` : `Enter ${max} or less.`;
    return null;
};

export const validateFinancial = (form) => {
    const errors = {};
    for (const f of FINANCIAL_FIELDS) {
        const problem = check(form[f.key], f);
        if (problem) errors[f.key] = problem;
    }
    for (const [key] of CATEGORIES) {
        // Blank means "use the main rate".
        if (form.categories[key].trim() === '') continue;
        const problem = check(form.categories[key], { min: 0, max: 50 });
        if (problem) errors[key] = problem;
    }
    return errors;
};

const sameMap = (a, b) => {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((k) => a[k] === b[k]);
};

/**
 * Only the fields that differ from what is stored. A field missing from the
 * document counts as changed only once it moves off its default.
 */
export const changedFinancial = (form, stored) => {
    const changed = {};
    for (const f of FINANCIAL_FIELDS) {
        const value = Number(form[f.key]);
        if (value !== (stored[f.key] ?? f.fallback)) changed[f.key] = value;
    }
    if (form.blockRidesWhenLowBalance !== (stored.blockRidesWhenLowBalance === true)) {
        changed.blockRidesWhenLowBalance = form.blockRidesWhenLowBalance;
    }
    const before = stored.commissionPercentByCategory ?? {};
    const after = { ...before };
    for (const [key] of CATEGORIES) {
        if (form.categories[key].trim() === '') delete after[key];
        else after[key] = Number(form.categories[key]);
    }
    if (!sameMap(before, after)) changed.commissionPercentByCategory = after;
    return changed;
};

/** Names of sent fields the stored document does not reflect. */
export const notApplied = (sent, stored) => Object.entries(sent)
    .filter(([k, v]) => (k === 'commissionPercentByCategory' ? !sameMap(v, stored[k] ?? {}) : stored[k] !== v))
    .map(([k]) => k);

// ── Support contacts ─────────────────────────────────────────────────────────

export const cleanNumber = (text) => text.replace(/[\s()-]/g, '');

export const validateSupport = ({ phone, email, whatsapp }) => {
    const errors = {};
    const number = /^\+[1-9]\d{7,14}$/;
    const hint = 'Start with + and the country code, e.g. +919876543210.';
    if (phone && !number.test(phone)) errors.phone = hint;
    if (whatsapp && !number.test(whatsapp)) errors.whatsapp = hint;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Enter a full email address.';
    return errors;
};
