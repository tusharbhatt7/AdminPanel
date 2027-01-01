import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Construction } from 'lucide-react';
import { Empty, PageHeader } from './ui';

export default function ComingSoon({ title, description }) {
    return (
        <div className="flex flex-col gap-6">
            <PageHeader title={title} />
            <section className="card">
                <Empty
                    icon={Construction} title="Not built yet" className="py-20"
                    action={<Link to="/dashboard" className="btn btn-default"><ArrowLeft /> Back to dashboard</Link>}
                >
                    {description || 'This module is still being built.'}
                </Empty>
            </section>
        </div>
    );
}
