import api from './client';

/**
 * The caller's registration, or null when they have not registered. A 404 is
 * the normal "no registration yet" case, not an error.
 */
export async function getMyDonorRegistration() {
  try {
    const { data } = await api.get('/donor-registrations/me');

    return data.registration;
  } catch (error) {
    if (error && error.status === 404) {
      return null;
    }

    throw error;
  }
}

/** Registers interest; resolves to the new registration (status `pending`). */
export async function createDonorRegistration({ declaration, note }) {
  const { data } = await api.post('/donor-registrations', { declaration, note });

  return data.registration;
}

/** Withdraws a pending or under-review registration. */
export async function withdrawMyDonorRegistration() {
  const { data } = await api.post('/donor-registrations/me/withdraw');

  return data.registration;
}
