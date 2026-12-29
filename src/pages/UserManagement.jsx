import React, { useState, useEffect, useCallback } from 'react';
import {
    UserPlus, ShieldCheck, Shield, Eye, MoreHorizontal, KeyRound, UserX, UserCheck, Trash2, Send, UserCog,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../lib/useAuth';
import {
    fetchUsers, createUser, setUserActive, changeUserRole,
    removeUserAccess, sendUserPasswordReset, resendInvite,
} from '../services/adminUserService';
import {
    Avatar, Banner, ConfirmDialog, DataTable, DateCell, Dialog, Empty, Field, LoadError, Menu, PageHeader, SearchField, Spinner,
} from '../components/ui';
import { ROLES, ROLE_LABELS, ROLE_DESCRIPTIONS, canManageUser, assignableRoles } from '../lib/roles';

const ROLE_STYLE = {
    [ROLES.SUPERADMIN]: { tone: 'pill-brand', icon: ShieldCheck },
    [ROLES.ADMIN]: { tone: 'pill-info', icon: Shield },
    [ROLES.VIEWER]: { tone: 'pill-neutral', icon: Eye },
};

const RolePill = ({ role }) => {
    const { tone, icon: Icon } = ROLE_STYLE[role] || ROLE_STYLE[ROLES.VIEWER];
    return <span className={`pill pill-tag ${tone}`}><Icon className="size-3.5" aria-hidden="true" /> {ROLE_LABELS[role] || role}</span>;
};

const StatusPill = ({ user }) => {
    if (user.removed) return <span className="pill pill-neutral">Removed</span>;
    if (user.isActive === false) return <span className="pill pill-danger">Deactivated</span>;
    if (!user.lastLoginAt) return <span className="pill pill-warn">Invited</span>;
    return <span className="pill pill-ok">Active</span>;
};

const Person = ({ user, isMe }) => (
    <div className="flex min-w-0 items-center gap-3">
        <Avatar name={user.name || user.email} />
        <div className="min-w-0">
            <p className="flex items-center gap-2 font-medium text-fg">
                <span className="truncate">{user.name || user.email?.split('@')[0]}</span>
                {isMe && <span className="pill pill-tag pill-neutral">You</span>}
            </p>
            <p className="truncate text-xs text-fg-3">{user.email}</p>
        </div>
    </div>
);

const BLANK_FORM = { email: '', name: '', role: ROLES.VIEWER };

export default function UserManagement() {
    const { actor, role: myRole, user: me } = useAuth();
    const [users, setUsers] = useState(null);
    const [search, setSearch] = useState('');
    const [busy, setBusy] = useState(null);
    const [showInvite, setShowInvite] = useState(false);
    const [removing, setRemoving] = useState(null);
    const [loadError, setLoadError] = useState(null);

    const [form, setForm] = useState(BLANK_FORM);
    const [creating, setCreating] = useState(false);

    const load = useCallback(async () => {
        try {
            setUsers(await fetchUsers());
            setLoadError(null);
        } catch (error) {
            console.error('Users failed:', error);
            setUsers((prev) => prev ?? []);
            setLoadError(error);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const act = async (label, fn) => {
        setBusy(label);
        try {
            await fn();
            await load();
        } catch (error) {
            console.error(error);
            toast.error(error.message || 'Action failed');
        } finally {
            setBusy(null);
        }
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        setCreating(true);
        try {
            const created = await createUser(form, actor);
            toast.success(
                created.reinstated
                    ? `${created.email} is reinstated. A set-password email is on its way.`
                    : `Invited ${created.email}. They set their own password by email.`,
                { duration: 6000 },
            );
            setShowInvite(false);
            setForm(BLANK_FORM);
            await load();
        } catch (error) {
            toast.error(error.message || 'Could not create the user');
        } finally {
            setCreating(false);
        }
    };

    const q = search.trim().toLowerCase();
    const rows = (users ?? []).filter((u) =>
        !q || [u.email, u.name, u.role].some((f) => f && String(f).toLowerCase().includes(q)));

    const run = (user, fn, done) => act(user.uid, async () => { await fn(); toast.success(done); });

    const actionsFor = (u) => {
        const manageable = canManageUser(myRole, me?.uid, u);
        const inactive = u.isActive === false;
        return (
            <Menu
                label={`Actions for ${u.email}`} className="w-60"
                trigger={(props) => (
                    <button
                        {...props} disabled={!manageable || busy === u.uid} className="btn btn-ghost btn-icon"
                        aria-label={manageable ? `Actions for ${u.email}` : 'No actions available'}
                        title={manageable ? undefined : u.uid === me?.uid ? 'You cannot change your own access' : 'Your role cannot manage this user'}
                    >
                        {busy === u.uid ? <Spinner /> : <MoreHorizontal />}
                    </button>
                )}
            >
                {(close) => {
                    const pick = (fn) => () => { close(); fn(); };
                    return (
                        <>
                            {assignableRoles(myRole).filter((r) => r !== u.role).map((r) => (
                                <button
                                    key={r} type="button" className="menu-item"
                                    onClick={pick(() => run(u, () => changeUserRole(u, r, actor), `${u.email} is now ${ROLE_LABELS[r]}`))}
                                >
                                    <Shield /> Make {ROLE_LABELS[r]}
                                </button>
                            ))}
                            {!u.lastLoginAt && !u.removed && (
                                <button type="button" className="menu-item" onClick={pick(() => run(u, () => resendInvite(u, actor), `Invitation sent again to ${u.email}`))}>
                                    <Send /> Resend invitation
                                </button>
                            )}
                            <button type="button" className="menu-item" onClick={pick(() => run(u, () => sendUserPasswordReset(u, actor), `Reset link sent to ${u.email}`))}>
                                <KeyRound /> Send password reset
                            </button>
                            <button
                                type="button" className="menu-item"
                                onClick={pick(() => run(u, () => setUserActive(u, inactive, actor), inactive ? 'User reactivated' : 'User deactivated'))}
                            >
                                {inactive ? <><UserCheck /> Reactivate</> : <><UserX /> Deactivate</>}
                            </button>
                            <div className="my-1 border-t border-line" />
                            <button type="button" className="menu-item menu-item-danger" onClick={pick(() => setRemoving(u))}><Trash2 /> Remove access</button>
                        </>
                    );
                }}
            </Menu>
        );
    };

    const columns = [
        { key: 'user', header: 'User', cell: (u) => <Person user={u} isMe={u.uid === me?.uid} /> },
        { key: 'role', header: 'Role', cell: (u) => <RolePill role={u.role} /> },
        { key: 'status', header: 'Status', cell: (u) => <StatusPill user={u} /> },
        { key: 'last', header: 'Last sign-in', cell: (u) => <DateCell value={u.lastLoginAt} missing="Never" /> },
        { key: 'added', header: 'Added', cell: (u) => <DateCell value={u.createdAt} /> },
        { key: 'actions', header: 'Actions', hideHeader: true, num: true, pin: true, width: '4rem', cell: actionsFor },
    ];

    const closeInvite = creating ? undefined : () => setShowInvite(false);

    return (
        <div className="flex flex-col gap-5">
            <PageHeader
                title="Users and roles"
                actions={<button type="button" onClick={() => setShowInvite(true)} className="btn btn-primary"><UserPlus /> Add user</button>}
            >
                Who can sign in to this panel, and what each of them may do.
            </PageHeader>

            {loadError && <LoadError error={loadError} what="Users" />}

            <section className="card overflow-hidden">
                <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-3 sm:px-4">
                    <SearchField value={search} onChange={setSearch} placeholder="Search name, email or role" className="w-full md:max-w-xs" />
                    {users && (
                        <p className="ml-auto text-sm text-fg-2 max-md:w-full">
                            <span className="font-semibold text-fg tabular-nums">{rows.length}</span> {rows.length === 1 ? 'user' : 'users'}
                        </p>
                    )}
                </div>
                <DataTable
                    label="Users" columns={columns} rows={rows} rowKey={(u) => u.uid} loading={users === null} skeletonRows={3} minWidth="44rem"
                    empty={<Empty icon={UserCog} title="No users found">{q && 'Try a different search.'}</Empty>}
                    card={(u) => (
                        <div className="flex items-start gap-2">
                            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                                <Person user={u} isMe={u.uid === me?.uid} />
                                <p className="flex flex-wrap gap-2"><RolePill role={u.role} /><StatusPill user={u} /></p>
                            </div>
                            {actionsFor(u)}
                        </div>
                    )}
                />
            </section>

            <Banner tone="neutral">
                Removing access works immediately and ends any open session. The record is kept, so adding the same email
                again reinstates the person. Erasing the underlying Firebase Auth account is a separate step in the
                Firebase console. Invitations come from <span className="font-mono text-xs break-all text-fg">noreply@firstcabs-5ef3e.firebaseapp.com</span>:
                tell new users to check spam, and use <strong>Resend invitation</strong> if one never arrives.
            </Banner>

            {removing && (
                <ConfirmDialog
                    title="Remove panel access?" danger confirmLabel="Remove access" busyLabel="Removing…" busy={busy === removing.uid}
                    onClose={() => setRemoving(null)}
                    onConfirm={async () => {
                        await run(removing, () => removeUserAccess(removing, actor), 'Access removed');
                        setRemoving(null);
                    }}
                >
                    <strong>{removing.email}</strong> will not be able to sign in. You can add them again later with the same email.
                </ConfirmDialog>
            )}

            {showInvite && (
                <Dialog
                    size="md" title="Add a user" description="They receive an email to set their own password. You never see it."
                    onClose={closeInvite} onSubmit={handleCreate}
                    footer={(
                        <>
                            <button type="button" disabled={creating} onClick={closeInvite} className="btn btn-ghost">Cancel</button>
                            <button type="submit" disabled={creating} className="btn btn-primary">{creating && <Spinner />}{creating ? 'Creating…' : 'Create user'}</button>
                        </>
                    )}
                >
                    <Field label="Email" htmlFor="nu-email" required hint="Must be a real mailbox. A mistyped address is accepted without any error and the invitation never arrives.">
                        <input
                            id="nu-email" type="email" required autoFocus className="field" value={form.email} aria-describedby="nu-email-note" autoComplete="off"
                            onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="person@firstcabs.com"
                        />
                    </Field>
                    <Field label="Name (optional)" htmlFor="nu-name">
                        <input id="nu-name" type="text" className="field" value={form.name} autoComplete="off" onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    </Field>
                    <Field label="Role" htmlFor="nu-role" hint={ROLE_DESCRIPTIONS[form.role]}>
                        <select id="nu-role" className="field" value={form.role} aria-describedby="nu-role-note" onChange={(e) => setForm({ ...form, role: e.target.value })}>
                            {assignableRoles(myRole).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                        </select>
                    </Field>
                </Dialog>
            )}
        </div>
    );
}
