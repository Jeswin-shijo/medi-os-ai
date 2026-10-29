import { API_URL } from '../services/api';
import { TrackView } from '../types';

// The patient's tracking page. The unguessable code in the link is the only
// credential, so there is no sign-in and no Authorization header.

export class TrackError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const trackApi = {
  async get(code: string): Promise<TrackView> {
    let res: Response;
    try {
      res = await fetch(`${API_URL}/queue/track/${encodeURIComponent(code)}`, { cache: 'no-store' });
    } catch {
      throw new TrackError(0, 'Cannot reach the hospital server. Check your connection.');
    }
    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      const message = payload?.message;
      throw new TrackError(res.status, typeof message === 'string' ? message : `Request failed (${res.status})`);
    }
    return payload.data as TrackView;
  }
};
