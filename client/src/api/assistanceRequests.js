import api from './client';

/** The caller's own requests, newest first. */
export async function listMyAssistanceRequests() {
  const { data } = await api.get('/assistance-requests/me');

  return data.requests;
}

/** Submits a request; the server assigns `submitted` and the first history entry. */
export async function createAssistanceRequest({ topic, message }) {
  const { data } = await api.post('/assistance-requests', { topic, message });

  return data.request;
}
