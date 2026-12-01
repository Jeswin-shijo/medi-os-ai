import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquarePlus, Search, Send, Users, X, UserRound, ArrowLeft } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { messageService, staffChatService } from '../../services';
import { errorMessage } from '../../services/api';
import type { StaffChatMessage, StaffConversation, StaffPerson } from '../../types';
import { Avatar } from '../common/Avatar';
import { ScreenHeader } from '../common/ScreenHeader';

/** How often the open conversation and the list look for new messages. */
const CHAT_POLL_MS = 4000;
const LIST_POLL_MS = 12000;

const ROLE_LABEL: Record<string, string> = {
  doctor: 'Doctor',
  nurse: 'Nurse',
  admin: 'Admin',
  staff: 'Front desk',
  pharmacist: 'Pharmacy',
  lab: 'Lab',
  pathologist: 'Pathology',
  radiologist: 'Radiology'
};
const roleLabel = (r: string) => ROLE_LABEL[r] ?? (r ? r[0].toUpperCase() + r.slice(1) : '');

const timeOf = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};
const dayOf = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};

/**
 * Staff messaging: doctors, nurses and the rest of the team talk one-to-one or in groups. A message can be tagged
 * with a patient, so the reader opens that patient's consultation in one click.
 */
export const MessagesScreen: React.FC = () => {
  const { user, showToast, patients, navigateToPatientScreen, setUnreadMessagesCount } = useApp();
  const me = user?.id ?? '';
  const [convs, setConvs] = useState<StaffConversation[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<StaffChatMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [text, setText] = useState('');
  const [tagUhid, setTagUhid] = useState('');
  const [sending, setSending] = useState(false);
  const [query, setQuery] = useState('');
  const [picker, setPicker] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const lastAtRef = useRef<string | undefined>(undefined);

  const active = convs?.find((c) => c.id === activeId) ?? null;

  /** Shows a conversation; the effect below loads it. */
  const openConv = (id: string | null) => {
    if (id === activeId) return;
    setMsgs([]);
    setLoadingMsgs(!!id);
    lastAtRef.current = undefined;
    setActiveId(id);
  };

  const loadList = useCallback(() => {
    staffChatService
      .conversations()
      .then((rows) => {
        setConvs(rows);
        setListError(null);
      })
      .catch((err) => setListError(errorMessage(err)));
  }, []);

  const refreshBadge = useCallback(() => {
    messageService.getUnreadCount().then(setUnreadMessagesCount).catch(() => {});
  }, [setUnreadMessagesCount]);

  useEffect(() => {
    loadList();
    const t = window.setInterval(loadList, LIST_POLL_MS);
    return () => window.clearInterval(t);
  }, [loadList]);

  // Opening a conversation loads it, marks it read, then keeps looking for newer messages.
  useEffect(() => {
    if (!activeId) return;
    let alive = true;
    staffChatService
      .messages(activeId)
      .then((rows) => {
        if (!alive) return;
        setMsgs(rows);
        lastAtRef.current = rows.at(-1)?.at;
        return staffChatService.read(activeId).then(() => {
          setConvs((cs) => cs?.map((c) => (c.id === activeId ? { ...c, unread: 0 } : c)) ?? cs);
          refreshBadge();
        });
      })
      .catch((err) => alive && showToast(errorMessage(err), 'error'))
      .finally(() => alive && setLoadingMsgs(false));
    const t = window.setInterval(() => {
      staffChatService
        .messages(activeId, lastAtRef.current)
        .then((rows) => {
          if (!alive || !rows.length) return;
          setMsgs((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            return [...prev, ...rows.filter((m) => !seen.has(m.id))];
          });
          lastAtRef.current = rows.at(-1)?.at;
          void staffChatService.read(activeId).then(refreshBadge);
        })
        .catch(() => {
          // The next poll tries again.
        });
    }, CHAT_POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [activeId, refreshBadge, showToast]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [msgs.length, activeId]);

  const send = async () => {
    if (!activeId || !text.trim() || sending) return;
    setSending(true);
    try {
      const saved = await staffChatService.send(activeId, text.trim(), tagUhid || undefined);
      setMsgs((prev) => [...prev, saved]);
      lastAtRef.current = saved.at;
      setText('');
      setTagUhid('');
      setConvs((cs) => {
        if (!cs) return cs;
        const updated = cs.map((c) => (c.id === activeId ? { ...c, lastText: saved.text, lastSenderName: saved.senderName, lastAt: saved.at } : c));
        return [...updated].sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
      });
    } catch (err) {
      showToast(`Not sent: ${errorMessage(err)}`, 'error');
    } finally {
      setSending(false);
    }
  };

  const startChat = async (ids: string[], title?: string) => {
    try {
      const conv = await staffChatService.open(ids, title);
      setConvs((cs) => (cs?.some((c) => c.id === conv.id) ? cs : [conv, ...(cs ?? [])]));
      openConv(conv.id);
      setPicker(false);
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (convs ?? []).filter((c) => !q || c.title.toLowerCase().includes(q) || c.members.some((m) => m.name.toLowerCase().includes(q)));
  }, [convs, query]);

  const subtitleOf = (c: StaffConversation) => {
    if (c.isGroup) return `${c.members.length} people`;
    const other = c.members.find((m) => m.id !== me);
    return [roleLabel(other?.role ?? ''), other?.department].filter(Boolean).join(' · ');
  };

  return (
    <div className="page-scroll-body">
      <ScreenHeader
        title="Messages"
        subtitle="Talk to doctors, nurses and the team. Tag a patient so they can open the record in one click."
        actions={
          <button className="btn-primary" onClick={() => setPicker(true)}>
            <MessageSquarePlus size={17} />
            <span>New message</span>
          </button>
        }
      />

      <div className={`chat-shell${activeId ? ' has-active' : ''}`}>
        {/* Conversation list */}
        <aside className="chat-list" aria-label="Conversations">
          <div className="chat-search">
            <Search size={16} />
            <input placeholder="Search people or groups" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search conversations" />
          </div>
          <div className="chat-list-rows">
            {convs === null && !listError && <p className="chat-empty-note">Loading…</p>}
            {listError && <p className="chat-empty-note">Could not load: {listError}</p>}
            {convs && !convs.length && (
              <div className="chat-empty-note">
                <p>No conversations yet.</p>
                <button className="btn-outline-blue" onClick={() => setPicker(true)}>
                  Start one
                </button>
              </div>
            )}
            {filtered.map((c) => (
              <button key={c.id} className={`chat-row${c.id === activeId ? ' active' : ''}`} onClick={() => openConv(c.id)}>
                {c.isGroup ? (
                  <span className="chat-group-icon">
                    <Users size={20} />
                  </span>
                ) : (
                  <Avatar name={c.title} size={42} />
                )}
                <span className="chat-row-main">
                  <span className="chat-row-top">
                    <b>{c.title}</b>
                    <small>{timeOf(c.lastAt)}</small>
                  </span>
                  <span className="chat-row-sub">{c.lastText ? `${c.lastSenderName === user?.name ? 'You: ' : c.isGroup ? `${c.lastSenderName.split(' ')[0]}: ` : ''}${c.lastText}` : subtitleOf(c)}</span>
                </span>
                {c.unread > 0 && <span className="chat-unread">{c.unread}</span>}
              </button>
            ))}
          </div>
        </aside>

        {/* Open conversation */}
        <section className="chat-pane" aria-label="Conversation">
          {!active ? (
            <div className="chat-placeholder">
              <MessageSquarePlus size={40} />
              <h3>Choose a conversation</h3>
              <p>Or start a new one with a colleague.</p>
              <button className="btn-primary" onClick={() => setPicker(true)}>
                New message
              </button>
            </div>
          ) : (
            <>
              <header className="chat-pane-head">
                <button className="chat-back" aria-label="Back to conversations" onClick={() => openConv(null)}>
                  <ArrowLeft size={18} />
                </button>
                {active.isGroup ? (
                  <span className="chat-group-icon">
                    <Users size={20} />
                  </span>
                ) : (
                  <Avatar name={active.title} size={42} />
                )}
                <div>
                  <h3>{active.title}</h3>
                  <p>{active.isGroup ? active.members.map((m) => m.name).join(', ') : subtitleOf(active)}</p>
                </div>
              </header>

              <div className="chat-messages">
                {loadingMsgs && <p className="chat-empty-note">Loading…</p>}
                {!loadingMsgs && !msgs.length && <p className="chat-empty-note">No messages yet. Say hello.</p>}
                {msgs.map((m, i) => {
                  const mine = m.senderId === me;
                  const newDay = i === 0 || dayOf(msgs[i - 1].at) !== dayOf(m.at);
                  const showName = !mine && active.isGroup && (i === 0 || msgs[i - 1].senderId !== m.senderId || newDay);
                  return (
                    <React.Fragment key={m.id}>
                      {newDay && <div className="chat-day">{dayOf(m.at)}</div>}
                      <div className={`chat-bubble-row${mine ? ' mine' : ''}`}>
                        <div className="chat-bubble">
                          {showName && <span className="chat-sender">{m.senderName}</span>}
                          {m.uhid && (
                            <button
                              className="chat-patient-chip"
                              title="Open this patient's consultation"
                              onClick={() => {
                                const p = patients.find((x) => x.uhid === m.uhid);
                                if (p) navigateToPatientScreen('consultation', p);
                                else showToast('That patient is not in your list.', 'info');
                              }}
                            >
                              <UserRound size={13} />
                              {m.patientName} · {m.uhid}
                            </button>
                          )}
                          <span className="chat-text">{m.text}</span>
                          <span className="chat-time">{timeOf(m.at)}</span>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}
                <div ref={endRef} />
              </div>

              <footer className="chat-compose">
                <select className="form-select chat-tag" value={tagUhid} onChange={(e) => setTagUhid(e.target.value)} aria-label="Tag a patient">
                  <option value="">Tag patient (optional)</option>
                  {patients.map((p) => (
                    <option key={p.uhid} value={p.uhid}>
                      {p.name} · {p.uhid}
                    </option>
                  ))}
                </select>
                <textarea
                  className="chat-input"
                  rows={1}
                  placeholder="Type a message. Enter to send, Shift+Enter for a new line"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  maxLength={2000}
                  aria-label="Message"
                />
                <button className="btn-primary chat-send" onClick={() => void send()} disabled={!text.trim() || sending} aria-label="Send">
                  <Send size={18} />
                </button>
              </footer>
            </>
          )}
        </section>
      </div>

      {picker && <PeoplePicker onClose={() => setPicker(false)} onStart={startChat} />}
    </div>
  );
};

/** Choose one colleague for a one-to-one chat, or several (with a name) for a group. */
const PeoplePicker: React.FC<{ onClose: () => void; onStart: (ids: string[], title?: string) => void }> = ({ onClose, onStart }) => {
  const [people, setPeople] = useState<StaffPerson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState('');

  useEffect(() => {
    staffChatService.people().then(setPeople).catch((err) => setError(errorMessage(err)));
  }, []);

  const roles = [...new Set((people ?? []).map((p) => p.role))];
  const shown = (people ?? []).filter(
    (p) => (!role || p.role === role) && (!q.trim() || `${p.name} ${p.department}`.toLowerCase().includes(q.trim().toLowerCase()))
  );
  const toggle = (id: string) => setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="New message" onClick={onClose}>
      <div className="modal-card chat-picker" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>New message</h3>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">
          <p className="chat-picker-hint">Pick one person to chat, or several to make a group.</p>
          <div className="chat-picker-filters">
            <div className="chat-search">
              <Search size={16} />
              <input autoFocus placeholder="Search name or department" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search colleagues" />
            </div>
            <select className="form-select" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
              <option value="">Everyone</option>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </select>
          </div>
          <div className="chat-people">
            {!people && !error && <p className="chat-empty-note">Loading…</p>}
            {error && <p className="chat-empty-note">{error}</p>}
            {people && !shown.length && <p className="chat-empty-note">Nobody matches.</p>}
            {shown.map((p) => (
              <label key={p.id} className={`chat-person${picked.includes(p.id) ? ' on' : ''}`}>
                <input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} />
                <Avatar name={p.name} size={36} src={p.avatar || undefined} />
                <span>
                  <b>{p.name}</b>
                  <small>{[roleLabel(p.role), p.department].filter(Boolean).join(' · ')}</small>
                </span>
              </label>
            ))}
          </div>
          {picked.length > 1 && (
            <input className="input-field" placeholder="Group name, e.g. Ward A doctors" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} aria-label="Group name" style={{ marginTop: 10 }} />
          )}
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={!picked.length} onClick={() => onStart(picked, title || undefined)}>
            {picked.length > 1 ? `Start group (${picked.length})` : 'Start chat'}
          </button>
        </div>
      </div>
    </div>
  );
};
