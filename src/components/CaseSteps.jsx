import React, { useState } from 'react';
import { nextStatuses, STEP_LABEL } from '../lib/cases';

/** The buttons that move a case on. Finishing asks twice, since it cannot be undone. */
export default function CaseSteps({ status, busy, onStep }) {
    const [confirming, setConfirming] = useState(null);
    const steps = nextStatuses(status);
    if (!steps.length) return null;

    if (confirming && steps.includes(confirming)) {
        return (
            <div className="flex flex-wrap items-center justify-end gap-2">
                <p className="mr-auto text-sm text-fg-2">This cannot be reopened.</p>
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setConfirming(null)}>Cancel</button>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => onStep(confirming)}>{STEP_LABEL[confirming]}</button>
            </div>
        );
    }
    return (
        <div className="flex flex-wrap justify-end gap-2">
            {[...steps].reverse().map((step) => (
                <button
                    key={step} type="button" disabled={busy} className={`btn ${step === 'closed' ? 'btn-default' : 'btn-primary'}`}
                    onClick={() => (step === 'in_progress' ? onStep(step) : setConfirming(step))}
                >
                    {STEP_LABEL[step]}
                </button>
            ))}
        </div>
    );
}
