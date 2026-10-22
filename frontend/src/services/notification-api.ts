import { api } from './api';
import { isRecord } from './http-client';

export type AppNotification = {
  id: number;
  type: 'article_published' | 'article_indexed';
  title: string;
  message: string;
  articleId: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationPage = {
  data: AppNotification[];
  meta: { page: number; lastPage: number; total: number; unreadCount: number };
};

function parseNotification(value: unknown): AppNotification {
  if (!isRecord(value) || typeof value.id !== 'number' || typeof value.title !== 'string' ||
      typeof value.message !== 'string' || typeof value.created_at !== 'string' ||
      (value.type !== 'article_published' && value.type !== 'article_indexed')) {
    throw new Error('The server returned an invalid notification.');
  }

  return {
    id: value.id,
    type: value.type,
    title: value.title,
    message: value.message,
    articleId: typeof value.article_id === 'string' ? value.article_id : null,
    readAt: typeof value.read_at === 'string' ? value.read_at : null,
    createdAt: value.created_at,
  };
}

export function parseNotificationPage(value: unknown): NotificationPage {
  if (!isRecord(value) || !Array.isArray(value.data) || !isRecord(value.meta) ||
      typeof value.meta.page !== 'number' || typeof value.meta.last_page !== 'number' ||
      typeof value.meta.total !== 'number' || typeof value.meta.unread_count !== 'number') {
    throw new Error('The server returned an invalid notification list.');
  }

  return {
    data: value.data.map(parseNotification),
    meta: {
      page: value.meta.page,
      lastPage: value.meta.last_page,
      total: value.meta.total,
      unreadCount: value.meta.unread_count,
    },
  };
}

export async function fetchNotifications(perPage = 30, signal?: AbortSignal) {
  return parseNotificationPage(await api.request(`/notifications?per_page=${perPage}`, { signal }));
}

export async function markNotificationRead(id: number) {
  await api.request(`/notifications/${id}/read`, { method: 'PATCH' });
}

export async function markAllNotificationsRead() {
  await api.request('/notifications/read-all', { method: 'PATCH' });
}
