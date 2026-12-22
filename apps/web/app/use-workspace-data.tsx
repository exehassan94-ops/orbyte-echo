import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { workspaces } from '@orbyte-echo/contracts';
import type { BusinessProfile } from './profile-editor';

type Data = Awaited<ReturnType<typeof workspaces.dashboard>>;
type Snapshot = { workspace: string; data: Data };
type Change = (signal: AbortSignal) => Promise<unknown>;
export function useWorkspaceData(
  id: string | undefined,
  bearer: string,
  expire: (reason?: string) => void,
) {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const [offline, setOffline] = useState(!navigator.onLine);
  const [revision, bump] = useState(0);
  const current = useRef<AbortController | null>(null);
  const data = id && snapshot?.workspace === id ? snapshot.data : undefined;
  const notices = data?.notifications ?? [];
  const conflict = 'This profile changed elsewhere. Copy any unsaved edits before reloading.';
  async function sync(change?: Change, profileRequest = false) {
    if (!id || current.current) return false;
    const request = new AbortController();
    current.current = request;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15000)]);
    setBusy(true);
    setIssue('');
    try {
      if (change) await change(signal);
      if (request.signal.aborted) return false;
      const result = await workspaces.dashboard(bearer, id, signal);
      if (request.signal.aborted) return false;
      setSnapshot({ workspace: id, data: result });
      if (profileRequest && !change) bump((n) => n + 1);
      return true;
    } catch (error) {
      if (request.signal.aborted) return false;
      const status =
        typeof error === 'object' && error !== null && 'status' in error ? error.status : null;
      if (status === 401 || status === 403) {
        setSnapshot(undefined);
        expire(status === 403 ? 'Workspace access changed. Sign in again.' : undefined);
      } else
        setIssue(
          status === 409 && profileRequest
            ? conflict
            : change
              ? 'Could not confirm the change. Refresh before trying again.'
              : 'Could not refresh workspace data.',
        );
      return false;
    } finally {
      if (current.current === request) {
        current.current = null;
        setBusy(false);
      }
    }
  }
  const read = useEffectEvent(() => void sync());
  useEffect(() => {
    function stop() {
      current.current?.abort();
      current.current = null;
    }
    function disconnect() {
      stop();
      setBusy(false);
      setOffline(true);
    }
    function reconnect() {
      setOffline(false);
      read();
    }
    setSnapshot(undefined);
    setIssue('');
    setBusy(false);
    if (navigator.onLine) read();
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', disconnect);
    return () => {
      stop();
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', disconnect);
    };
  }, [id, bearer]);
  function save(profile: BusinessProfile, version: string = data?.profile?.version ?? '') {
    return sync(
      (signal) => workspaces.saveProfile(bearer, id!, { ...profile, version }, signal),
      true,
    );
  }
  function mark(action: 'clear' | 'read') {
    const through = String(notices[0]!.id);
    void sync((signal) => workspaces.updateNotifications(bearer, id!, { action, through }, signal));
  }
  return {
    data,
    busy,
    offline,
    issue,
    conflicted: issue === conflict,
    revision,
    notices,
    unread: notices.filter((n) => !n.read).length,
    save,
    mark,
    refresh: () => void sync(),
    reload: () => void sync(undefined, true),
  };
}
