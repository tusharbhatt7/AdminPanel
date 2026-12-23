import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Loader2 } from 'lucide-react';
import { PageHeader, Tabs, LoadError, Loading } from '../components/CaseBits';
import { useAuth } from '../lib/useAuth';
import {
    CATEGORIES, FINANCIAL_FIELDS, changedFinancial, cleanNumber, notApplied, toForm, validateFinancial, validateSupport,
} from '../lib/settings';
import {
    fetchFinancialSettings, fetchSupportContacts, saveFinancialSettings, saveSupportContacts,
} from '../services/settingsService';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';

export default function Settings() {
    const [params, setParams] = useSearchParams();
    const tab = params.get('tab') === 'support' ? 'support' : 'money';
    return (
        <div className="flex flex-col max-w-3xl gap-4">
            <PageHeader title="Settings">Rules and contact details the rider and driver apps read.</PageHeader>
            <Tabs
                value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })}
                tabs={[{ key: 'money', label: 'Commission and wallet' }, { key: 'support', label: 'Support contacts' }]}
            />
            {tab === 'money' ? <FinancialForm /> : <SupportForm />}
        </div>
    );
}

/** Reads a settings document once on open, and again on demand after a save. */
function useStored(fetcher) {
    const [state, setState] = useState({ stored: null, error: null });
    const reload = useCallback(async () => {
        const stored = await fetcher();
        setState({ stored, error: null });
        return stored;
    }, [fetcher]);
    useEffect(() => {
        let cancelled = false;
        fetcher().then(
            (stored) => { if (!cancelled) setState({ stored, error: null }); },
            (error) => { console.error('Settings read failed:', error); if (!cancelled) setState({ stored: null, error }); },
        );
        return () => { cancelled = true; };
    }, [fetcher]);
    return { ...state, reload };
}

const Input = ({ id, label, help, error, unit, ...props }) => (
    <div>
        <label className="field-label" htmlFor={id}>{label}{unit && ` (${unit})`}</label>
        <input id={id} className="field" aria-invalid={!!error} aria-describedby={`${id}-hint`} {...props} />
        <p id={`${id}-hint`} className={`mt-1 text-[12px] ${error ? 'text-danger' : 'text-fg-3'}`}>{error || help}</p>
    </div>
);

const SaveBar = ({ busy, dirty, valid, onReset }) => (
    <div className="flex items-center justify-end gap-2 pt-4 border-t border-line">
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !dirty} onClick={onReset}>Discard changes</button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !dirty || !valid}>
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save changes
        </button>
    </div>
);

function FinancialForm() {
    const { stored, error, reload } = useStored(fetchFinancialSettings);
    if (error) return <LoadError what="Settings" error={error} />;
    if (!stored) return <Loading />;
    return <FinancialFields stored={stored} reload={reload} />;
}

function FinancialFields({ stored, reload }) {
    const { actor } = useAuth();
    const [form, setForm] = useState(() => toForm(stored));
    const [busy, setBusy] = useState(false);

    const errors = validateFinancial(form);
    const valid = !Object.keys(errors).length;
    const changed = changedFinancial(form, stored);
    const dirty = Object.keys(changed).length > 0;

    const save = async (e) => {
        e.preventDefault();
        if (!valid || !dirty) return;
        setBusy(true);
        try {
            await saveFinancialSettings(changed);
        } catch (err) {
            console.error('adminSaveFinancialSettings failed:', err);
            // The function explains what it rejected; show its words.
            toast.error(err?.message || 'The settings were not saved.');
            setBusy(false);
            return;
        }
        await recordAudit({
            actor, action: AUDIT_ACTIONS.FINANCIAL_SETTINGS_SAVED, targetType: 'app_config', targetId: 'financial_settings',
            metadata: { from: Object.fromEntries(Object.keys(changed).map((k) => [k, stored[k] ?? null])), to: changed },
        });
        try {
            // Read back rather than assume: these numbers decide what drivers
            // are charged, so the form shows what is actually stored.
            const now = await reload();
            setForm(toForm(now));
            const missed = notApplied(changed, now);
            if (missed.length) toast.error(`Saved, but the server kept its own value for: ${missed.join(', ')}`, { duration: 8000 });
            else toast.success('Saved. Applies from the next ride.');
        } catch (err) {
            console.error('Settings re-read failed:', err);
            toast.error('Saved, but the new values could not be read back. Reload the page.');
        }
        setBusy(false);
    };

    return (
        <form onSubmit={save} noValidate className="flex flex-col gap-6 p-5 border rounded-xl bg-surface border-line lift">
            <div className="grid gap-4 sm:grid-cols-2">
                {FINANCIAL_FIELDS.map((f) => (
                    <Input
                        key={f.key} id={f.key} label={f.label} unit={f.unit} help={f.help} error={errors[f.key]} inputMode="text"
                        value={form[f.key]} onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                    />
                ))}
            </div>
            <label className="flex items-start gap-3 cursor-pointer">
                <input
                    type="checkbox" className="mt-1" checked={form.blockRidesWhenLowBalance}
                    onChange={(e) => setForm((p) => ({ ...p, blockRidesWhenLowBalance: e.target.checked }))}
                />
                <span>
                    <span className="block text-[13px] font-medium text-fg">Stop ride requests when the balance is low</span>
                    <span className="block text-[12px] text-fg-3">Applies to every driver below the threshold, unless their own ride access says otherwise.</span>
                </span>
            </label>
            <fieldset>
                <legend className="text-[14px] font-semibold text-fg">Commission by category (%)</legend>
                <p className="mb-3 text-[12px] text-fg-3">Leave one blank to use the main commission rate.</p>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    {CATEGORIES.map(([key, label]) => (
                        <Input
                            key={key} id={`cat-${key}`} label={label} error={errors[key]} inputMode="decimal"
                            placeholder={form.commissionPercent} value={form.categories[key]}
                            onChange={(e) => setForm((p) => ({ ...p, categories: { ...p.categories, [key]: e.target.value } }))}
                        />
                    ))}
                </div>
            </fieldset>
            <p className="text-[12px] text-fg-3">Drivers with an active subscription always pay 0%. Past charges keep the rate they were made at.</p>
            <SaveBar busy={busy} dirty={dirty} valid={valid} onReset={() => setForm(toForm(stored))} />
        </form>
    );
}

const supportForm = (s) => ({ phone: s.phone ?? '', email: s.email ?? '', whatsapp: s.whatsapp ?? '' });

function SupportForm() {
    const { stored, error, reload } = useStored(fetchSupportContacts);
    if (error) return <LoadError what="Support contacts" error={error} />;
    if (!stored) return <Loading />;
    return <SupportFields stored={stored} reload={reload} />;
}

function SupportFields({ stored, reload }) {
    const { actor } = useAuth();
    const [form, setForm] = useState(() => supportForm(stored));
    const [busy, setBusy] = useState(false);

    const clean = { phone: cleanNumber(form.phone), whatsapp: cleanNumber(form.whatsapp), email: form.email.trim() };
    const errors = validateSupport(clean);
    const before = supportForm(stored);
    const dirty = Object.keys(clean).some((k) => clean[k] !== before[k]);

    const save = async (e) => {
        e.preventDefault();
        if (Object.keys(errors).length || !dirty) return;
        setBusy(true);
        try {
            await saveSupportContacts(clean);
            await recordAudit({
                actor, action: AUDIT_ACTIONS.SUPPORT_CONTACTS_SAVED, targetType: 'app_config', targetId: 'support',
                metadata: { from: before, to: clean },
            });
            setForm(supportForm(await reload()));
            toast.success('Saved. Shows the next time someone opens Contact Us.');
        } catch (err) {
            console.error('Support save failed:', err);
            toast.error('The contacts were not saved.');
        } finally {
            setBusy(false);
        }
    };

    const field = (key, label, extra) => (
        <Input
            id={`support-${key}`} label={label} error={errors[key]} help={clean[key] ? '' : 'Empty: this button is hidden in the apps.'}
            value={form[key]} onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))} {...extra}
        />
    );

    return (
        <form onSubmit={save} noValidate className="flex flex-col gap-4 p-5 border rounded-xl bg-surface border-line lift">
            {field('phone', 'Phone', { type: 'tel', placeholder: '+919876543210' })}
            {field('email', 'Email', { type: 'email', placeholder: 'support@firstcabs.com' })}
            {field('whatsapp', 'WhatsApp', { type: 'tel', placeholder: '+919876543210' })}
            <SaveBar busy={busy} dirty={dirty} valid={!Object.keys(errors).length} onReset={() => setForm(before)} />
        </form>
    );
}
