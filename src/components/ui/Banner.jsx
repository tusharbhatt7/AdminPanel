import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { toneBgSoft, toneText } from '../../lib/tones';

const ICON = { danger: AlertCircle, warn: AlertTriangle, ok: CheckCircle2, info: Info, brand: Info, neutral: Info };

/** A message about the screen it sits on, with an optional way to act on it. */
export default function Banner({ tone = 'info', title, children, action = null, icon, className = '' }) {
    const Icon = icon ?? ICON[tone] ?? Info;
    return (
        <div
            role={tone === 'danger' ? 'alert' : 'status'}
            className={`flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-2xl px-4 py-3 text-sm ${toneBgSoft(tone)} ${className}`}
        >
            <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
                <Icon className={`mt-px size-[1.125rem] shrink-0 ${toneText(tone)}`} aria-hidden="true" />
                <div className="min-w-0 text-fg-2 [&_strong]:font-semibold [&_strong]:text-fg">
                    {title && <p className="font-medium text-fg">{title}</p>}
                    {children}
                </div>
            </div>
            {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
        </div>
    );
}
