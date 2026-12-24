import { useEffect, useState } from "react";
import { ShieldCheck, UserCog, Users, UserX } from "lucide-react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../api";
import { useAuth } from "../auth";
import { dateLabel, EmptyState, LoadingState, Modal, StatusBadge, TableFrame } from "../components";
import type { User } from "../types";

type UserDraft = { role: "admin" | "staff"; is_active: boolean };

export default function TeamPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [drafts, setDrafts] = useState<Record<number, UserDraft>>({});
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<User | null>(null);

  async function loadUsers() {
    try {
      const { data } = await api.get<User[]>("/auth/users");
      setUsers(data);
      setDrafts(Object.fromEntries(data.map((person) => [person.id, { role: person.role, is_active: person.is_active }])));
    } catch (error) { toast.error(errorMessage(error)); }
    finally { setLoading(false); }
  }

  useEffect(() => { void loadUsers(); }, []);

  async function saveUser() {
    if (!selected) return;
    try {
      await api.patch(`/auth/users/${selected.id}`, drafts[selected.id]);
      toast.success(`${selected.full_name}’s access updated`);
      setSelected(null);
      await loadUsers();
    } catch (error) { toast.error(errorMessage(error)); }
  }

  const admins = users.filter((person) => person.role === "admin" && person.is_active).length;
  const active = users.filter((person) => person.is_active).length;
  return <div className="content-stack">
    <section className="team-banner"><span className="team-shield"><ShieldCheck size={25} /></span><div><span className="panel-eyebrow">THE RIGHT PEOPLE, THE RIGHT ACCESS</span><strong>Good care takes a team.</strong><small>Staff can manage pharmacy records; only Admins can manage team permissions.</small></div><div className="team-banner-count"><b>{active}</b><span>active members</span></div></section>
    <div className="team-summary">
      <div className="team-summary-card"><span className="summary-icon summary-icon-blue"><Users size={18} /></span><span><small>Team members</small><strong>{users.length}</strong></span></div>
      <div className="team-summary-card"><span className="summary-icon summary-icon-green"><ShieldCheck size={18} /></span><span><small>Active administrators</small><strong>{admins}</strong></span></div>
      <div className="team-summary-card"><span className="summary-icon summary-icon-violet"><UserCog size={18} /></span><span><small>Pharmacy staff</small><strong>{users.filter((person) => person.role === "staff").length}</strong></span></div>
      <div className="team-summary-card"><span className="summary-icon summary-icon-rose"><UserX size={18} /></span><span><small>Inactive accounts</small><strong>{users.length - active}</strong></span></div>
    </div>
    <section className="panel records-panel">
      <div className="records-toolbar"><div><span className="panel-eyebrow">ACCESS ROSTER</span><h3>Your team</h3></div><span className="team-invite-note">Staff can register from the sign-in screen. New accounts start with Staff access.</span></div>
      {loading ? <LoadingState label="Checking your team..." /> : users.length ? <TableFrame><thead><tr><th>Team member</th><th>Access level</th><th>Account status</th><th>Joined</th><th /></tr></thead><tbody>{users.map((person) => <tr key={person.id}><td><div className="cell-primary"><span className="person-bubble bubble-teal">{person.full_name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span><span><strong>{person.full_name}{person.id === currentUser?.id && <small className="you-pill">YOU</small>}</strong><small>{person.email}</small></span></div></td><td><span className={`role-tag role-${person.role}`}>{person.role === "admin" ? <ShieldCheck size={13} /> : <UserCog size={13} />}{person.role}</span></td><td><StatusBadge status={person.is_active ? "active" : "inactive"} /></td><td>{dateLabel(person.created_at)}</td><td><button className="button button-quiet button-small" disabled={person.id === currentUser?.id} onClick={() => setSelected(person)}>Manage access</button></td></tr>)}</tbody></TableFrame> : <EmptyState title="Your team starts with you" message="Staff may register through the welcome screen. Their access always starts at Staff level." />}
    </section>
    {selected && <Modal title={`Manage ${selected.full_name}`} description="Choose a role and whether this account can sign in." onClose={() => setSelected(null)}>
      <div className="access-editor">
        <label><span>Role</span><select value={drafts[selected.id]?.role ?? selected.role} onChange={(event) => setDrafts({ ...drafts, [selected.id]: { ...drafts[selected.id], role: event.target.value as "admin" | "staff" } })}><option value="staff">Staff · manage daily pharmacy operations</option><option value="admin">Admin · manage team and all operations</option></select></label>
        <label className="access-toggle"><span><strong>Account active</strong><small>Inactive team members cannot sign in.</small></span><input type="checkbox" checked={drafts[selected.id]?.is_active ?? selected.is_active} onChange={(event) => setDrafts({ ...drafts, [selected.id]: { ...drafts[selected.id], is_active: event.target.checked } })} /></label>
        <div className="form-actions"><button className="button button-quiet" onClick={() => setSelected(null)}>Cancel</button><button className="button button-primary" onClick={saveUser}>Save access</button></div>
      </div>
    </Modal>}
  </div>;
}
