import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Field, LoadError, PageHeader, SkeletonCards, Spinner, Tabs } from '../components/ui';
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
        <div className="flex flex-col gap-6 [&>:not(.hero)]:max-w-5xl">
            <PageHeader title="Settings">Rules and contact details the rider and driver apps read.</PageHeader>
            <Tabs
                label="Settings" value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })}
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

const UNIT_NAME = { '₹': 'in rupees', '%': 'percent' };

function Input({ id, label, help, error, unit, className, ...props }) {
    return (
        <Field
            label={<>{label}{unit && <span className="sr-only">, {UNIT_NAME[unit]}</span>}</>}
            htmlFor={id} hint={help} error={error} className={className}
        >
            <div className="relative">
                {unit === '₹' && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-fg-3">₹</span>}
                <input
                    id={id} className={`field ${unit === '₹' ? 'pl-7' : ''} ${unit === '%' ? 'pr-8' : ''}`}
                    aria-invalid={!!error} aria-describedby={error || help ? `${id}-note` : undefined} {...props}
                />
                {unit === '%' && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-fg-3">%</span>}
            </div>
        </Field>
    );
}

/** One subject: what it is on the left, its fields on the right. */
const Section = ({ title, text, children }) => (
    <section className="grid gap-4 border-b border-line p-4 sm:p-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        <div>
            <h2 className="card-title">{title}</h2>
            {text && <p className="mt-1 text-sm text-fg-2">{text}</p>}
        </div>
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
    </section>
);

/** Ends the form. With unsaved changes it also stays in reach at the bottom of the screen (-10 undoes the page's padding). */
const SaveBar = ({ busy, dirty, valid, onReset }) => (
    <div className={`-mt-px flex flex-wrap items-center justify-end gap-2 rounded-b-2xl border-t border-line bg-surface px-4 py-3 sm:px-6 ${dirty ? 'sticky -bottom-10 z-10' : ''}`}>
        <p role="status" className="mr-auto text-sm text-fg-2 max-sm:w-full">
            {!dirty ? 'No unsaved changes' : valid ? 'You have unsaved changes' : 'Check the fields marked in red'}
        </p>
        <button type="button" className="btn btn-ghost max-sm:flex-1" disabled={busy || !dirty} onClick={onReset}>Discard changes</button>
        <button type="submit" className="btn btn-primary max-sm:flex-1" disabled={busy || !dirty || !valid}>{busy && <Spinner />} Save changes</button>
    </div>
);

function FinancialForm() {
    const { stored, error, reload } = useStored(fetchFinancialSettings);
    if (error) return <LoadError what="Settings" error={error} />;
    if (!stored) return <SkeletonCards className="h-44" />;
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

    const amounts = (group) => (
        <div className="grid gap-4 sm:grid-cols-2">
            {FINANCIAL_FIELDS.filter((f) => f.group === group).map((f) => (
                <Input
                    key={f.key} id={f.key} label={f.label} unit={f.unit} help={f.help} error={errors[f.key]} inputMode="text"
                    value={form[f.key]} onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                />
            ))}
        </div>
    );

    return (
        <form onSubmit={save} noValidate className="card">
            <Section title="Commission" text="Drivers with an active subscription always pay 0%. Past charges keep the rate they were made at.">
                {amounts('commission')}
                <fieldset>
                    <legend className="text-sm font-medium text-fg">Rate by category</legend>
                    <p className="mb-3 text-xs text-fg-3">Leave one blank to use the main commission rate.</p>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                        {CATEGORIES.map(([key, label]) => (
                            <Input
                                key={key} id={`cat-${key}`} label={label} unit="%" error={errors[key]} inputMode="decimal"
                                placeholder={form.commissionPercent} value={form.categories[key]}
                                onChange={(e) => setForm((p) => ({ ...p, categories: { ...p.categories, [key]: e.target.value } }))}
                            />
                        ))}
                    </div>
                </fieldset>
            </Section>

            <Section title="Wallet balance" text="When a driver is warned, and when rides stop.">
                {amounts('balance')}
                <label className="flex cursor-pointer items-start gap-3">
                    <input
                        type="checkbox" role="switch" className="switch" checked={form.blockRidesWhenLowBalance} aria-describedby="block-rides-note"
                        onChange={(e) => setForm((p) => ({ ...p, blockRidesWhenLowBalance: e.target.checked }))}
                    />
                    <span>
                        <span className="block text-sm font-medium text-fg">Stop ride requests when the balance is low</span>
                        <span id="block-rides-note" className="block text-sm text-fg-2">Applies to every driver below the threshold, unless their own ride access says otherwise.</span>
                    </span>
                </label>
            </Section>

            <Section title="Recharges and withdrawals" text="The smallest amount a driver can move in or out.">
                {amounts('transfers')}
            </Section>

            <SaveBar busy={busy} dirty={dirty} valid={valid} onReset={() => setForm(toForm(stored))} />
        </form>
    );
}

const supportForm = (s) => ({ phone: s.phone ?? '', email: s.email ?? '', whatsapp: s.whatsapp ?? '' });

function SupportForm() {
    const { stored, error, reload } = useStored(fetchSupportContacts);
    if (error) return <LoadError what="Support contacts" error={error} />;
    if (!stored) return <SkeletonCards className="h-44" />;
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
        <form onSubmit={save} noValidate className="card">
            <Section title="Contact Us" text="What riders and drivers see on the Contact Us screen of their app.">
                {field('phone', 'Phone', { type: 'tel', placeholder: '+919876543210' })}
                {field('email', 'Email', { type: 'email', placeholder: 'support@firstcabs.com' })}
                {field('whatsapp', 'WhatsApp', { type: 'tel', placeholder: '+919876543210' })}
            </Section>
            <SaveBar busy={busy} dirty={dirty} valid={!Object.keys(errors).length} onReset={() => setForm(before)} />
        </form>
    );
}
