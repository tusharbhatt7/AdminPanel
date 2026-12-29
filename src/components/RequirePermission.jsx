import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../lib/useAuth';
import { Empty, PageSpinner } from './ui';

/**
 * Hides a route from anyone whose role does not carry the permission. This is
 * presentation only — the matching rule in firestore.rules is what actually
 * stops the data being read, and that one runs on Google's servers.
 */
export default function RequirePermission({ permission, children }) {
    const { can, loading } = useAuth();

    if (loading) return <PageSpinner />;

    if (!can(permission)) {
        return (
            <Empty
                icon={ShieldAlert} title="You do not have access to this" className="min-h-[60vh]"
                action={<Link to="/dashboard" className="btn btn-default"><ArrowLeft /> Back to dashboard</Link>}
            >
                This area needs the <span className="font-mono text-xs text-fg">{permission}</span> permission, which your
                role does not include. Ask a superuser if you need it.
            </Empty>
        );
    }

    return children;
}
