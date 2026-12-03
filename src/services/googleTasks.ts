import type { GoogleTaskItem, GoogleTaskList } from '../core/types';

const TASKS_BASE = 'https://tasks.googleapis.com/tasks/v1';

export class GoogleTasksAuthError extends Error {
  constructor(message = 'Google Tasks authorization expired. Sign in again to reconnect.') {
    super(message);
    this.name = 'GoogleTasksAuthError';
  }
}

async function tasksFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401 || res.status === 403) {
    throw new GoogleTasksAuthError();
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Google Tasks request failed (${res.status}): ${text.slice(0, 140)}`);
  }
  if (res.status === 204) {
    return {} as T;
  }
  return (await res.json()) as T;
}

export async function listGoogleTaskLists(token: string): Promise<GoogleTaskList[]> {
  const data = await tasksFetch<{ items?: { id: string; title: string }[] }>(
    `${TASKS_BASE}/users/@me/lists?maxResults=20`,
    token,
  );
  return (data.items || []).map((item) => ({
    id: item.id,
    title: item.title || 'My Tasks',
  }));
}

export async function createGoogleTaskList(
  token: string,
  title: string,
): Promise<GoogleTaskList> {
  const created = await tasksFetch<{ id: string; title?: string }>(
    `${TASKS_BASE}/users/@me/lists`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ title: title.trim().slice(0, 120) }),
    },
  );
  return {
    id: created.id,
    title: created.title || title.trim(),
  };
}

export async function listGoogleTasks(token: string, listId: string): Promise<GoogleTaskItem[]> {
  const safeId = encodeURIComponent(listId);
  const data = await tasksFetch<{ items?: GoogleTaskItem[] }>(
    `${TASKS_BASE}/lists/${safeId}/tasks?showCompleted=true&showHidden=false&maxResults=100`,
    token,
  );
  return (data.items || [])
    .filter((t) => Boolean(t.title && t.title.trim()))
    .map((t) => ({
      id: t.id,
      title: t.title,
      notes: t.notes || '',
      status: t.status === 'completed' ? 'completed' : 'needsAction',
      due: t.due,
      updated: t.updated,
    }));
}

export async function createGoogleTask(
  token: string,
  listId: string,
  payload: { title: string; notes?: string; dueIso?: string },
): Promise<GoogleTaskItem> {
  const safeId = encodeURIComponent(listId);
  const body: Record<string, string> = {
    title: payload.title.trim().slice(0, 200),
  };
  if (payload.notes?.trim()) body.notes = payload.notes.trim().slice(0, 1000);
  if (payload.dueIso) body.due = payload.dueIso;

  return tasksFetch<GoogleTaskItem>(`${TASKS_BASE}/lists/${safeId}/tasks`, token, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateGoogleTaskStatus(
  token: string,
  listId: string,
  taskId: string,
  completed: boolean,
): Promise<GoogleTaskItem> {
  const safeList = encodeURIComponent(listId);
  const safeTask = encodeURIComponent(taskId);
  return tasksFetch<GoogleTaskItem>(`${TASKS_BASE}/lists/${safeList}/tasks/${safeTask}`, token, {
    method: 'PATCH',
    body: JSON.stringify({
      status: completed ? 'completed' : 'needsAction',
      completed: completed ? new Date().toISOString() : null,
    }),
  });
}

export async function deleteGoogleTask(
  token: string,
  listId: string,
  taskId: string,
): Promise<void> {
  const safeList = encodeURIComponent(listId);
  const safeTask = encodeURIComponent(taskId);
  await tasksFetch<void>(`${TASKS_BASE}/lists/${safeList}/tasks/${safeTask}`, token, {
    method: 'DELETE',
  });
}
