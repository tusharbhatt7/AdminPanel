import React from 'react';
import { Download } from 'lucide-react';
import { exportCsv } from '../lib/exportCsv';
import { recordAudit, AUDIT_ACTIONS } from '../services/auditService';

/** Downloads a list as it is filtered now, and records who took it. */
export default function ExportButton({ name, rows, toRow, allowed, actor }) {
    const download = async () => {
        exportCsv(name, rows.map(toRow));
        await recordAudit({
            actor, action: AUDIT_ACTIONS.DATA_EXPORTED, targetType: name, targetLabel: `${rows.length} ${name}`,
        });
    };

    return (
        <button
            type="button" className="btn btn-default" onClick={download} disabled={!allowed || rows.length === 0}
            title={allowed ? undefined : 'Your role cannot export this list'}
        >
            <Download /> Export CSV
        </button>
    );
}
