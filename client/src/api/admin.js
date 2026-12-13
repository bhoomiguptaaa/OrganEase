import api from './client';

/* Donor registrations ---------------------------------------------------- */

/** Admin list, newest first. Resolves to the registrations array. */
export async function listAdminDonorRegistrations(params = {}) {
  const { data } = await api.get('/admin/donor-registrations', { params });

  return data.registrations;
}

/** Records a decision; resolves to the updated registration. */
export async function updateAdminDonorRegistration(id, payload) {
  const { data } = await api.patch(`/admin/donor-registrations/${id}/status`, payload);

  return data.registration;
}

/* Assistance requests ---------------------------------------------------- */

/** Admin list with optional status/topic filters. */
export async function listAdminAssistanceRequests(params = {}) {
  const { data } = await api.get('/admin/assistance-requests', { params });

  return data.requests;
}

/** Applies a status change and admin note; resolves to the updated request. */
export async function updateAdminAssistanceRequest(id, payload) {
  const { data } = await api.patch(`/admin/assistance-requests/${id}/status`, payload);

  return data.request;
}

/* Educational resources -------------------------------------------------- */

/** Admin list including drafts. */
export async function listAdminResources(params = {}) {
  const { data } = await api.get('/admin/resources', { params });

  return data.resources;
}

/** Creates a resource; resolves to the created document. */
export async function createAdminResource(payload) {
  const { data } = await api.post('/admin/resources', payload);

  return data.resource;
}

/** Applies a partial update; resolves to the updated document. */
export async function updateAdminResource(id, payload) {
  const { data } = await api.patch(`/admin/resources/${id}`, payload);

  return data.resource;
}

/** Deletes a resource; resolves to `{ message, resourceId }`. */
export async function deleteAdminResource(id) {
  const { data } = await api.delete(`/admin/resources/${id}`);

  return data;
}
