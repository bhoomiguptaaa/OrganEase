import api from './client';

/** Published resources only; drafts never appear in this list. */
export async function listPublicResources(category) {
  const { data } = await api.get('/resources', {
    params: category ? { category } : undefined,
  });

  return data.resources;
}

/** One published resource; a draft or unknown slug rejects with 404. */
export async function getPublicResourceBySlug(slug) {
  const { data } = await api.get(`/resources/${encodeURIComponent(slug)}`);

  return data.resource;
}
