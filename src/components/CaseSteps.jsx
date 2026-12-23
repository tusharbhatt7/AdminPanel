import React, { useState } from 'react';
import { nextStatuses, STEP_LABEL } from '../lib/cases';

/** The buttons that move a case on. Finishing asks twice, since it cannot be undone. */
export default function CaseSteps({ status, busy, onStep }) {
    const [confirming, setConfirming] = useState(null);
    const steps = nextStatuses(status);
    if (!steps.length) return null;

    if (confirming && steps.includes(confirming)) {
        return (
            <div className="flex flex-wrap items-center gap-2">
                <p className="text-[13px] text-fg-2">This cannot be reopened.</p>
                <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => onStep(confirming)}>{STEP_LABEL[confirming]}</button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setConfirming(null)}>Cancel</button>
            </div>
        );
    }
    return (
        <div className="flex flex-wrap gap-2">
            {steps.map((s) => (
                <button
                    key={s} type="button" disabled={busy}
                    className={`btn btn-sm ${s === 'closed' ? 'btn-default' : 'btn-primary'}`}
                    onClick={() => (s === 'in_progress' ? onStep(s) : setConfirming(s))}
                >
                    {STEP_LABEL[s]}
                </button>
            ))}
        </div>
    );
}
