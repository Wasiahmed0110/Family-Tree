'use client';

import { useEffect, useRef, useState } from 'react';
import { Person, PersonFormValues } from '@/lib/types';
import { useTreeSync, TreeRole } from '@/lib/useTreeSync';
import { useAdmins } from '@/lib/admins';
import { logActivity, actorName, changedFields } from '@/lib/activity';
import { ActivityBoard } from './ActivityBoard';
import { lookupProfileByEmail } from '@/lib/profileLookup';
import type { TreeOption } from '@/lib/access';
import { RelationRow, applyRelationRows, normalizeTree } from '@/lib/relationEngine';
import {
  emptyTree,
  addPerson,
  updatePerson,
  deletePerson,
} from '@/lib/treeUtils';

import { FamilyTree } from './FamilyTree';
import { SearchBar } from './SearchBar';
import { AddMemberForm } from './AddMemberForm';
import { EditMemberForm } from './EditMemberForm';
import { RelationshipDialog } from './RelationshipDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { PersonDetailDialog } from './PersonDetailDialog';
import { RelationshipCalculator } from './RelationshipCalculator';
import { ExportImport } from './ExportImport';
import { ThemeToggle } from './ThemeToggle';
import { Button } from './ui/button';
import { useSupabase } from './SupabaseProvider';
import { Select } from './ui/select';
import { UserPlus, GitBranch, RotateCcw, TreePine, LogOut, Cloud, CloudOff, Loader2, Crown, ShieldCheck, X, History, Eye } from 'lucide-react';

interface FamilyAppProps {
  ownerId: string;
  role: TreeRole;
  options: TreeOption[];
  onSwitch: (ownerId: string) => void;
  /** Re-read which trees are shared with this account (shares can change while the app is open). */
  onRefreshAccess?: () => void;
}

export function FamilyApp({ ownerId, role, options, onSwitch, onRefreshAccess }: FamilyAppProps) {
  const { supabase, user, signOut } = useSupabase();
  const isCreator = role === 'creator';
  const { tree, setTree, loaded, status, retry, rejected, clearRejected } = useTreeSync(supabase, ownerId, role);
  const { admins, makeAdmin, demoteAdmin, shareWithMembers, removeAdmin, updateEmail } = useAdmins(supabase, ownerId, true);
  const [showActivity, setShowActivity] = useState(false);
  const canEdit = role !== 'viewer';
  const [adminMessage, setAdminMessage] = useState('');
  const [claimId, setClaimId] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [matches, setMatches] = useState<Set<string> | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [showRelationship, setShowRelationship] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);

  const treeContainerRef = useRef<HTMLDivElement | null>(null);

  const selectedPerson: Person | null = selectedId ? tree.people[selectedId] || null : null;
  const peopleCount = Object.keys(tree.people).length;

  const creatorId = tree.creatorId && tree.people[tree.creatorId] ? tree.creatorId : undefined;
  const shareByPerson = new Map(admins.map((a) => [a.person_id, a.email])); // any shared member
  const adminByPerson = new Map(admins.filter((a) => a.role === 'admin').map((a) => [a.person_id, a.email]));
  const adminPersonIds = new Set(adminByPerson.keys());
  const me = actorName(tree, user.email);
  /** An Admin may not touch the Creator's own profile. */
  const creatorLocked = role === 'admin' && Boolean(selectedId && selectedId === creatorId);
  const selEmail = selectedPerson?.email;
  const cross = selEmail ? options.find((o) => o.ownerId !== ownerId && o.ownerEmail === selEmail) : undefined;

  // Shares can change while the app stays open: refresh when a profile with an email is opened,
  // and whenever the tab comes back to the foreground.
  useEffect(() => {
    if (showDetail && selEmail && !cross) onRefreshAccess?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showDetail, selectedId]);
  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && onRefreshAccess?.();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Creator: every member with an email gets view-only access automatically
  const emailKey = Object.values(tree.people).map((p) => p.email ?? '').join('|');
  useEffect(() => {
    if (isCreator && loaded) void shareWithMembers(Object.values(tree.people), (user.email ?? '').toLowerCase());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCreator, loaded, emailKey]);
  const needsCreator = isCreator && peopleCount > 0 && !creatorId;
  const isFirstMember = peopleCount === 0;
  const appLink = typeof window !== 'undefined' ? window.location.origin : '';

  const lookupEmail = (email: string) =>
    lookupProfileByEmail(supabase, email, tree.people, showEdit ? selectedId : null, options.map((o) => o.ownerId).filter((id) => id !== ownerId), (user.email ?? '').toLowerCase());
  /** My own card in this tree (matched by email, else the Creator node when I am the Creator). */
  const selfId = Object.values(tree.people).find((p) => p.email === (user.email ?? '').toLowerCase())?.id ?? (isCreator ? creatorId : undefined);

  function handleCreate(values: PersonFormValues, rows: RelationRow[]) {
    const { tree: created, id } = addPerson(tree, values);
    let next = applyRelationRows(created, id, rows).tree;
    if (isCreator && isFirstMember) next = { ...next, creatorId: id };
    const rel = rows.filter((r) => r.relation && r.personId).length;
    next = logActivity(next, me, 'added', values.name.trim(), rel ? `${rel} relationship${rel > 1 ? 's' : ''}` : undefined);
    setTree(normalizeTree(next));
    setSelectedId(id);
    setShowDetail(true);
  }

  async function handleSaveEdit(values: PersonFormValues) {
    if (!selectedId || !canEdit || creatorLocked) return;
    const oldEmail = shareByPerson.get(selectedId);
    const newEmail = values.email.trim().toLowerCase();
    if (isCreator && oldEmail && newEmail && newEmail !== oldEmail) {
      const err = await updateEmail(selectedId, oldEmail, newEmail);
      if (err) {
        setAdminMessage(err);
        return;
      }
    }
    setTree((prev) => {
      const old = prev.people[selectedId];
      const next = updatePerson(prev, selectedId, values);
      const diff = old ? changedFields(old, next.people[selectedId]) : '';
      return diff ? logActivity(next, me, 'edited', next.people[selectedId].name, diff) : next;
    });
    setShowDetail(true);
  }

  async function handleDelete() {
    if (!selectedId || !isCreator || selectedId === creatorId) return;
    const adminEmail = shareByPerson.get(selectedId);
    if (adminEmail) await removeAdmin(adminEmail);
    const gone = tree.people[selectedId]?.name ?? 'member';
    setTree((prev) => logActivity(deletePerson(prev, selectedId), me, 'deleted', gone));
    setSelectedId(null);
    setShowDetail(false);
  }

  function handleLink(rows: RelationRow[]) {
    if (!selectedId || !canEdit || creatorLocked) return;
    setTree((prev) => logActivity(normalizeTree(applyRelationRows(prev, selectedId, rows).tree), me, 'linked', prev.people[selectedId]?.name ?? '', `${rows.length} relationship${rows.length > 1 ? 's' : ''}`));
  }

  async function handleMakeAdmin() {
    const p = selectedPerson;
    if (!p || !p.email) return;
    if (p.email.toLowerCase() === (user.email ?? '').toLowerCase()) {
      setAdminMessage('You are the Creator already, so you cannot make yourself an Admin.');
      return;
    }
    const err = await makeAdmin(p.email, p.id);
    if (!err) setTree((prev) => logActivity(prev, me, 'made admin', p.name));
    setAdminMessage(
      err
        ? err
        : `${p.name} is now an Admin. Ask them to open the app and sign up or log in with ${p.email}; they will land in this tree.`
    );
  }

  async function handleRemoveAdmin() {
    const p = selectedPerson;
    const email = p ? adminByPerson.get(p.id) : undefined;
    if (!p || !email) return;
    const err = await demoteAdmin(email); // keeps view-only access
    if (!err) setTree((prev) => logActivity(prev, me, 'removed admin', p.name));
    setAdminMessage(err ?? `${p.name} is no longer an Admin. They can still view the tree (view-only).`);
  }

  async function handleReset() {
    for (const a of admins) await removeAdmin(a.email);
    setTree(emptyTree());
    setSelectedId(null);
    setShowDetail(false);
  }

  if (!loaded) {
    return (
      <main className="flex h-[100dvh] w-screen items-center justify-center bg-background">
        <div className="flex items-center gap-2 text-muted-foreground">
          <TreePine className="h-5 w-5 animate-pulse" /> Loading your family tree...
        </div>
      </main>
    );
  }

  return (
    <main className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-background">
      <header className="z-20 flex flex-wrap items-center gap-2 border-b border-border/70 bg-card/80 px-3 py-2.5 shadow-sm backdrop-blur-md sm:gap-3 sm:px-4">
        <div className="flex items-center gap-2 font-semibold text-foreground">
          <TreePine className="h-5 w-5 text-primary" />
          <span className="hidden sm:inline">Family Tree</span>
        </div>
        <span
          data-testid="role-pill"
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
            isCreator ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400' : role === 'admin' ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400' : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
          }`}
        >
          {isCreator ? <Crown className="h-3 w-3" /> : role === 'admin' ? <ShieldCheck className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
          {isCreator ? 'Creator' : role === 'admin' ? 'Admin' : 'View only'}
        </span>
        {options.length > 1 && (
          <Select
            aria-label="Switch tree"
            value={ownerId}
            onChange={(e) => onSwitch(e.target.value)}
            className="h-8 w-auto max-w-[9rem] py-0 text-xs sm:max-w-none"
          >
            {options.map((o) => (
              <option key={o.ownerId} value={o.ownerId}>
                {o.label}
              </option>
            ))}
          </Select>
        )}

        <SearchBar people={tree.people} onResultsChange={setMatches} className="order-last w-full basis-full 2xl:order-none 2xl:w-auto 2xl:basis-0" />

        <div className="ml-auto flex items-center gap-2 2xl:ml-0">
          {canEdit && (
            <Button size="sm" onClick={() => setShowAdd(true)} aria-label="Add member">
              <UserPlus className="h-4 w-4" />
              <span className="hidden sm:inline">Add member</span>
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setShowActivity(true)} aria-label="Activity history">
            <History className="h-4 w-4" />
            <span className="hidden 2xl:inline">History</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowCalculator(true)} disabled={peopleCount < 2} aria-label="Relationship calculator">
            <GitBranch className="h-4 w-4" />
            <span className="hidden lg:inline">Relationship</span>
          </Button>
          <ExportImport
            tree={tree}
            treeContainerRef={treeContainerRef}
            canImport={isCreator}
            onImport={(data) => {
              setTree(normalizeTree(data));
              setSelectedId(null);
              setShowDetail(false);
            }}
          />
          {isCreator && (
            <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setShowResetConfirm(true)} aria-label="Start fresh" title="Start fresh">
              <RotateCcw className="h-4 w-4" />
            </Button>
          )}
          <SyncBadge status={status} onRetry={retry} />
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            onClick={async () => {
              await retry(); // make sure the last edit is saved before the session ends
              await signOut();
            }}
            aria-label="Sign out"
            title={`Sign out (${user.email ?? 'account'})`}
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      {rejected && (
        <div role="alert" className="flex items-center justify-between gap-2 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <span>{rejected} — your last change was not saved and the tree was reloaded.</span>
          <button onClick={clearRejected} aria-label="Dismiss"><X className="h-4 w-4" /></button>
        </div>
      )}
      {needsCreator && (
        <div data-testid="claim-banner" className="flex flex-wrap items-center gap-2 bg-amber-500/10 px-4 py-2 text-sm">
          <Crown className="h-4 w-4 text-amber-500" />
          <span>Which member is you (the Creator)?</span>
          <Select aria-label="Which member is you" value={claimId} onChange={(e) => setClaimId(e.target.value)} className="h-8 w-auto text-xs">
            <option value="">Select…</option>
            {Object.values(tree.people).sort((a, b) => a.name.localeCompare(b.name)).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
          <Button size="sm" disabled={!claimId} onClick={() => setTree((prev) => ({ ...prev, creatorId: claimId }))}>
            This is me
          </Button>
        </div>
      )}

      <div ref={treeContainerRef} className="relative min-h-0 flex-1">
        <FamilyTree
          people={tree.people}
          selectedId={selectedId}
          highlightedIds={matches}
          onSelectPerson={(id) => {
            setSelectedId(id);
            setShowDetail(true);
          }}
          onAddFirstPerson={() => canEdit && setShowAdd(true)}
          focusId={selectedId}
          onClearFocus={() => setSelectedId(null)}
          creatorId={creatorId}
          adminPersonIds={adminPersonIds}
        />
      </div>

      <AddMemberForm
        open={showAdd}
        onOpenChange={setShowAdd}
        tree={tree}
        onLookupEmail={lookupEmail}
        selfId={selfId}
        onCreate={handleCreate}
        hideRelations={isFirstMember}
        title={isCreator && isFirstMember ? 'Add yourself (the Creator)' : 'Add family member'}
        description={isCreator && isFirstMember ? 'You are the first member of the tree. Your account email is filled in for you.' : undefined}
        initialValues={isCreator && isFirstMember ? { email: user.email ?? '' } : undefined}
      />

      <EditMemberForm
        open={showEdit}
        onOpenChange={(o) => {
          setShowEdit(o);
          if (!o) setShowDetail(true);
        }}
        person={selectedPerson}
        onSave={handleSaveEdit}
        onLookupEmail={lookupEmail}
        requireEmail={Boolean(selectedId && adminByPerson.has(selectedId))}
        emailLocked={!isCreator && Boolean(selectedId && shareByPerson.has(selectedId))}
      />

      <PersonDetailDialog
        open={showDetail}
        onOpenChange={(o) => {
          setShowDetail(o);
          if (!o) setAdminMessage('');
        }}
        person={selectedPerson}
        people={tree.people}
        onEdit={() => {
          setShowDetail(false);
          setShowEdit(true);
        }}
        onDelete={() => {
          setShowDetail(false);
          setShowDeleteConfirm(true);
        }}
        onAddRelationship={() => {
          setShowDetail(false);
          setShowRelationship(true);
        }}
        onViewPerson={setSelectedId}
        canEdit={canEdit && !creatorLocked}
        viewOnly={!canEdit}
        crossTree={cross ? { label: cross.label, open: () => { setShowDetail(false); onSwitch(cross.ownerId); } } : undefined}
        canDelete={isCreator}
        canManageAdmins={isCreator}
        isCreatorPerson={Boolean(selectedId && selectedId === creatorId)}
        isAdminPerson={Boolean(selectedId && adminByPerson.has(selectedId))}
        onMakeAdmin={handleMakeAdmin}
        onRemoveAdmin={handleRemoveAdmin}
        adminMessage={adminMessage}
        appLink={appLink}
      />

      <RelationshipDialog
        open={showRelationship}
        onOpenChange={(o) => {
          setShowRelationship(o);
          if (!o) setShowDetail(true);
        }}
        tree={tree}
        currentPersonId={selectedId || ''}
        onLink={handleLink}
      />

      <ActivityBoard open={showActivity} onOpenChange={setShowActivity} entries={tree.activity ?? []} />

      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title={`Delete ${selectedPerson?.name || 'this person'}?`}
        description="This permanently removes this person and all their relationship links from the tree. This cannot be undone."
        confirmLabel="Delete member"
        onConfirm={handleDelete}
      />

      <ConfirmDialog
        open={showResetConfirm}
        onOpenChange={setShowResetConfirm}
        title="Start a fresh tree?"
        description="This removes everyone from your tree (and all Admins) on every device. Consider exporting a JSON backup first."
        confirmLabel="Clear everything"
        onConfirm={handleReset}
      />

      <RelationshipCalculator
        open={showCalculator}
        onOpenChange={setShowCalculator}
        people={tree.people}
        initialFromId={selectedId}
      />
    </main>
  );
}

function SyncBadge({ status, onRetry }: { status: 'loading' | 'saved' | 'saving' | 'error'; onRetry: () => void }) {
  if (status === 'error') {
    return (
      <button
        onClick={onRetry}
        className="flex h-9 items-center gap-1.5 rounded-md px-2 text-xs text-destructive hover:bg-accent"
        title="Could not reach the server. Your changes will keep retrying. Click to retry now."
      >
        <CloudOff className="h-4 w-4" />
        <span className="hidden md:inline">Offline</span>
      </button>
    );
  }
  const saving = status === 'saving' || status === 'loading';
  return (
    <span
      className="flex h-9 items-center gap-1.5 px-1 text-xs text-muted-foreground"
      title={saving ? 'Saving to the cloud...' : 'All changes saved to the cloud'}
    >
      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cloud className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
      <span className="hidden md:inline">{saving ? 'Saving…' : 'Synced'}</span>
    </span>
  );
}
