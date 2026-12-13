import { useEffect, useRef, useState } from 'react';

import {
  createAdminResource,
  deleteAdminResource,
  listAdminAssistanceRequests,
  listAdminDonorRegistrations,
  listAdminResources,
  updateAdminAssistanceRequest,
  updateAdminDonorRegistration,
  updateAdminResource,
} from '../api/admin';

const NOTE_MAX = 1000;

const TABS = [
  { id: 'donors', label: 'Donor Registrations' },
  { id: 'requests', label: 'Assistance Requests' },
  { id: 'resources', label: 'Resources' },
];

const DONOR_STATUSES = ['pending', 'under_review', 'reviewed', 'rejected'];
const DONOR_FILTER_STATUSES = [...DONOR_STATUSES, 'withdrawn'];

const DONOR_STATUS_LABELS = {
  pending: 'Pending',
  under_review: 'Under review',
  reviewed: 'Reviewed',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

const REQUEST_STATUSES = ['submitted', 'in_review', 'awaiting_user', 'resolved', 'closed'];

const REQUEST_STATUS_LABELS = {
  submitted: 'Submitted',
  in_review: 'In review',
  awaiting_user: 'Awaiting user',
  resolved: 'Resolved',
  closed: 'Closed',
};

const TOPICS = ['donation_process', 'documentation', 'official_guidance', 'other'];

const TOPIC_LABELS = {
  donation_process: 'Donation process',
  documentation: 'Documentation',
  official_guidance: 'Official guidance',
  other: 'Other',
};

const CATEGORIES = ['awareness', 'faq', 'official_link'];

const CATEGORY_LABELS = {
  awareness: 'Awareness',
  faq: 'FAQ',
  official_link: 'Official link',
};

const EMPTY_RESOURCE = {
  title: '',
  slug: '',
  category: 'awareness',
  summary: '',
  body: '',
  externalUrl: '',
  sortOrder: 0,
  isPublished: false,
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function formatDate(value) {
  if (!value) {
    return '—';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function formatDateTime(value) {
  if (!value) {
    return '';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isSafeExternalUrl(value) {
  return typeof value === 'string' && value.startsWith('https://');
}

/** Small select used by the filters on each tab. */
function FilterField({ id, label, value, onChange, options, children }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="field-input" value={value} onChange={onChange}>
        {children ||
          options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
      </select>
    </div>
  );
}

/* Donor registrations ---------------------------------------------------- */

function DonorReviewForm({ registration, onSaved }) {
  const [status, setStatus] = useState(
    DONOR_STATUSES.includes(registration.status) ? registration.status : 'pending'
  );
  const [reviewNote, setReviewNote] = useState(registration.reviewNote || '');
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);

    const errors = {};

    if (!DONOR_STATUSES.includes(status)) {
      errors.status = 'Choose a decision.';
    }

    if (reviewNote.length > NOTE_MAX) {
      errors.reviewNote = `Review note must be at most ${NOTE_MAX} characters.`;
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    setSaving(true);

    try {
      const updated = await updateAdminDonorRegistration(registration._id, {
        status,
        reviewNote: reviewNote.trim(),
      });

      setFieldErrors({});
      onSaved(updated, 'Decision saved.');
    } catch (failure) {
      setError(failure);
      setFieldErrors((failure && failure.details) || {});
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="form admin-inline-form" onSubmit={handleSubmit} noValidate>
      {error && (
        <div className="alert alert-error" role="alert">
          {error.message || 'The decision could not be saved.'}
        </div>
      )}

      <div className="field">
        <label className="field-label" htmlFor={`donor-status-${registration._id}`}>
          Decision
        </label>
        <select
          id={`donor-status-${registration._id}`}
          className="field-input"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-invalid={fieldErrors.status ? 'true' : undefined}
          aria-describedby={
            fieldErrors.status ? `donor-status-error-${registration._id}` : undefined
          }
        >
          {DONOR_STATUSES.map((option) => (
            <option key={option} value={option}>
              {DONOR_STATUS_LABELS[option]}
            </option>
          ))}
        </select>
        {fieldErrors.status && (
          <p className="field-error" id={`donor-status-error-${registration._id}`}>
            {fieldErrors.status}
          </p>
        )}
      </div>

      <div className="field">
        <div className="field-row-head">
          <label className="field-label" htmlFor={`donor-review-${registration._id}`}>
            Review note (admin only)
          </label>
          <span className="char-count">
            {reviewNote.length}/{NOTE_MAX}
          </span>
        </div>
        <textarea
          id={`donor-review-${registration._id}`}
          className="field-input"
          rows={3}
          maxLength={NOTE_MAX}
          value={reviewNote}
          onChange={(event) => setReviewNote(event.target.value)}
          aria-invalid={fieldErrors.reviewNote ? 'true' : undefined}
          aria-describedby={
            fieldErrors.reviewNote ? `donor-review-error-${registration._id}` : undefined
          }
        />
        {fieldErrors.reviewNote && (
          <p className="field-error" id={`donor-review-error-${registration._id}`}>
            {fieldErrors.reviewNote}
          </p>
        )}
      </div>

      <div className="form-actions">
        <button className="btn btn-primary btn-sm" type="submit" disabled={saving} aria-busy={saving}>
          {saving ? 'Saving…' : 'Save decision'}
        </button>
      </div>
    </form>
  );
}

function DonorTab() {
  const [status, setStatus] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let active = true;

    setLoading(true);
    setLoadError(null);

    listAdminDonorRegistrations({ status: status || undefined })
      .then((list) => {
        if (active) {
          setItems(list);
        }
      })
      .catch((failure) => {
        if (active) {
          setLoadError(failure);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [status, reloadKey]);

  function handleSaved(updated, message) {
    setItems((current) =>
      current.map((item) => (item._id === updated._id ? updated : item))
    );
    setFeedback(message);
  }

  return (
    <>
      {feedback && (
        <div className="alert alert-success admin-success" role="status">
          {feedback}
        </div>
      )}

      <div className="admin-filters">
        <FilterField
          id="donor-filter-status"
          label="Status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setFeedback('');
          }}
          options={[
            { value: '', label: 'All statuses' },
            ...DONOR_FILTER_STATUSES.map((option) => ({
              value: option,
              label: DONOR_STATUS_LABELS[option],
            })),
          ]}
        />
      </div>

      {loading && (
        <div className="page-loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          Loading registrations…
        </div>
      )}

      {!loading && loadError && (
        <div className="alert alert-error" role="alert">
          {loadError.message || 'Registrations could not be loaded.'}
          <div className="alert-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {!loading && !loadError && items.length === 0 && (
        <div className="card">
          <h3 className="card-title">No registrations match this filter</h3>
          <p className="card-text">
            Nothing has been submitted under this status yet. Try another filter.
          </p>
        </div>
      )}

      {!loading && !loadError && items.length > 0 && (
        <div className="admin-list">
          {items.map((registration) => {
            const withdrawn = registration.status === 'withdrawn';

            return (
              <article className="card" key={registration._id}>
                <div className="admin-card-head">
                  <div>
                    <p className="admin-card-title">
                      {registration.user ? registration.user.name : 'Unknown user'}
                    </p>
                    <p className="admin-meta">
                      {registration.user ? registration.user.email : 'No email on record'}
                    </p>
                    <p className="admin-meta">Accepted {formatDate(registration.acceptedAt)}</p>
                  </div>
                  <span className={`badge badge-registration-${registration.status}`}>
                    {DONOR_STATUS_LABELS[registration.status] || registration.status}
                  </span>
                </div>

                {registration.note && (
                  <p className="admin-note">
                    <strong>User note:</strong> {registration.note}
                  </p>
                )}

                {registration.reviewNote && (
                  <p className="admin-note">
                    <strong>Review note:</strong> {registration.reviewNote}
                  </p>
                )}

                {registration.decidedBy && (
                  <p className="admin-meta">
                    Decided by {registration.decidedBy.name || 'an administrator'} on{' '}
                    {formatDate(registration.decidedAt)}
                  </p>
                )}

                {withdrawn ? (
                  <p className="field-hint admin-withdrawn-note">
                    This registration was withdrawn by the user and cannot be edited.
                  </p>
                ) : (
                  <details className="admin-form">
                    <summary>Update decision</summary>
                    <DonorReviewForm registration={registration} onSaved={handleSaved} />
                  </details>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

/* Assistance requests ---------------------------------------------------- */

function RequestUpdateForm({ request, onSaved }) {
  const [status, setStatus] = useState(
    REQUEST_STATUSES.includes(request.status) ? request.status : 'in_review'
  );
  const [adminNote, setAdminNote] = useState(request.adminNote || '');
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);

    const errors = {};

    if (!REQUEST_STATUSES.includes(status)) {
      errors.status = 'Choose a status.';
    }

    if (adminNote.length > NOTE_MAX) {
      errors.adminNote = `Admin note must be at most ${NOTE_MAX} characters.`;
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    setSaving(true);

    try {
      const updated = await updateAdminAssistanceRequest(request._id, {
        status,
        adminNote: adminNote.trim(),
      });

      setFieldErrors({});
      onSaved(updated, 'Request updated.');
    } catch (failure) {
      setError(failure);
      setFieldErrors((failure && failure.details) || {});
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="form admin-inline-form" onSubmit={handleSubmit} noValidate>
      {error && (
        <div className="alert alert-error" role="alert">
          {error.message || 'The request could not be updated.'}
        </div>
      )}

      <div className="field">
        <label className="field-label" htmlFor={`request-status-${request._id}`}>
          Status
        </label>
        <select
          id={`request-status-${request._id}`}
          className="field-input"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-invalid={fieldErrors.status ? 'true' : undefined}
          aria-describedby={
            fieldErrors.status ? `request-status-error-${request._id}` : undefined
          }
        >
          {REQUEST_STATUSES.map((option) => (
            <option key={option} value={option}>
              {REQUEST_STATUS_LABELS[option]}
            </option>
          ))}
        </select>
        {fieldErrors.status && (
          <p className="field-error" id={`request-status-error-${request._id}`}>
            {fieldErrors.status}
          </p>
        )}
      </div>

      <div className="field">
        <div className="field-row-head">
          <label className="field-label" htmlFor={`request-note-${request._id}`}>
            Admin note (not shown to the user)
          </label>
          <span className="char-count">
            {adminNote.length}/{NOTE_MAX}
          </span>
        </div>
        <textarea
          id={`request-note-${request._id}`}
          className="field-input"
          rows={3}
          maxLength={NOTE_MAX}
          value={adminNote}
          onChange={(event) => setAdminNote(event.target.value)}
          aria-invalid={fieldErrors.adminNote ? 'true' : undefined}
          aria-describedby={
            fieldErrors.adminNote ? `request-note-error-${request._id}` : undefined
          }
        />
        {fieldErrors.adminNote && (
          <p className="field-error" id={`request-note-error-${request._id}`}>
            {fieldErrors.adminNote}
          </p>
        )}
      </div>

      <div className="form-actions">
        <button className="btn btn-primary btn-sm" type="submit" disabled={saving} aria-busy={saving}>
          {saving ? 'Saving…' : 'Save update'}
        </button>
      </div>
    </form>
  );
}

function RequestsTab() {
  const [status, setStatus] = useState('');
  const [topic, setTopic] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let active = true;

    setLoading(true);
    setLoadError(null);

    listAdminAssistanceRequests({
      status: status || undefined,
      topic: topic || undefined,
    })
      .then((list) => {
        if (active) {
          setItems(list);
        }
      })
      .catch((failure) => {
        if (active) {
          setLoadError(failure);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [status, topic, reloadKey]);

  function handleSaved(updated, message) {
    setItems((current) =>
      current.map((item) => (item._id === updated._id ? updated : item))
    );
    setFeedback(message);
  }

  return (
    <>
      {feedback && (
        <div className="alert alert-success admin-success" role="status">
          {feedback}
        </div>
      )}

      <div className="admin-filters">
        <FilterField
          id="request-filter-status"
          label="Status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setFeedback('');
          }}
          options={[
            { value: '', label: 'All statuses' },
            ...REQUEST_STATUSES.map((option) => ({
              value: option,
              label: REQUEST_STATUS_LABELS[option],
            })),
          ]}
        />

        <FilterField
          id="request-filter-topic"
          label="Topic"
          value={topic}
          onChange={(event) => {
            setTopic(event.target.value);
            setFeedback('');
          }}
          options={[
            { value: '', label: 'All topics' },
            ...TOPICS.map((option) => ({ value: option, label: TOPIC_LABELS[option] })),
          ]}
        />
      </div>

      {loading && (
        <div className="page-loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          Loading requests…
        </div>
      )}

      {!loading && loadError && (
        <div className="alert alert-error" role="alert">
          {loadError.message || 'Requests could not be loaded.'}
          <div className="alert-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {!loading && !loadError && items.length === 0 && (
        <div className="card">
          <h3 className="card-title">No requests match these filters</h3>
          <p className="card-text">
            Nothing has been submitted under this combination yet. Try another filter.
          </p>
        </div>
      )}

      {!loading && !loadError && items.length > 0 && (
        <div className="admin-list">
          {items.map((request) => (
            <article className="card" key={request._id}>
              <div className="admin-card-head">
                <div>
                  <p className="admin-card-title">
                    {request.user ? request.user.name : 'Unknown user'}
                  </p>
                  <p className="admin-meta">
                    {request.user ? request.user.email : 'No email on record'}
                  </p>
                  <p className="admin-meta">
                    {TOPIC_LABELS[request.topic] || request.topic} · Submitted{' '}
                    {formatDate(request.createdAt)}
                  </p>
                </div>
                <span className={`badge badge-${request.status}`}>
                  {REQUEST_STATUS_LABELS[request.status] || request.status}
                </span>
              </div>

              <p className="request-message">{request.message}</p>

              {request.adminNote && (
                <p className="admin-note">
                  <strong>Admin note:</strong> {request.adminNote}
                </p>
              )}

              <details className="request-history">
                <summary>
                  Status history ({request.history ? request.history.length : 0})
                </summary>
                {request.history && request.history.length > 0 ? (
                  <ol className="history-list">
                    {request.history.map((entry, index) => (
                      <li className="history-entry" key={`${entry.status}-${index}`}>
                        <span className={`badge badge-${entry.status}`}>
                          {REQUEST_STATUS_LABELS[entry.status] || entry.status}
                        </span>
                        <span className="history-meta">
                          {formatDateTime(entry.changedAt)}
                          {entry.changedBy && entry.changedBy.name
                            ? ` · ${entry.changedBy.name}`
                            : ''}
                        </span>
                        {entry.note && <p className="history-note">{entry.note}</p>}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="field-hint">No status changes recorded yet.</p>
                )}
              </details>

              <details className="admin-form">
                <summary>Update request</summary>
                <RequestUpdateForm request={request} onSaved={handleSaved} />
              </details>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

/* Educational resources -------------------------------------------------- */

function ResourcesTab() {
  const [category, setCategory] = useState('');
  const [isPublished, setIsPublished] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [form, setForm] = useState(EMPTY_RESOURCE);
  const [editingId, setEditingId] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [rowBusy, setRowBusy] = useState(null);

  const titleRef = useRef(null);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setLoadError(null);

    listAdminResources({
      category: category || undefined,
      isPublished: isPublished || undefined,
    })
      .then((list) => {
        if (active) {
          setItems(list);
        }
      })
      .catch((failure) => {
        if (active) {
          setLoadError(failure);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [category, isPublished, reloadKey]);

  function updateField(field) {
    return (event) => {
      const { type, value, checked } = event.target;
      setForm((current) => ({
        ...current,
        [field]: type === 'checkbox' ? checked : value,
      }));
    };
  }

  function startCreate() {
    setForm(EMPTY_RESOURCE);
    setEditingId(null);
    setFieldErrors({});
    setFormError(null);
    setFeedback('');
    if (titleRef.current) {
      titleRef.current.focus();
    }
  }

  function startEdit(resource) {
    setForm({
      title: resource.title || '',
      slug: resource.slug || '',
      category: resource.category || 'awareness',
      summary: resource.summary || '',
      body: resource.body || '',
      externalUrl: resource.externalUrl || '',
      sortOrder: resource.sortOrder ?? 0,
      isPublished: Boolean(resource.isPublished),
    });
    setEditingId(resource._id);
    setFieldErrors({});
    setFormError(null);
    setFeedback('');
    if (titleRef.current) {
      titleRef.current.focus();
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);
    setFeedback('');

    const trimmedSlug = form.slug.trim();
    const trimmedExternalUrl = form.externalUrl.trim();
    const sortOrder = Number(form.sortOrder);
    const errors = {};

    if (!form.title.trim()) {
      errors.title = 'Title is required.';
    } else if (form.title.trim().length > 200) {
      errors.title = 'Title must be at most 200 characters.';
    }

    if (!trimmedSlug) {
      errors.slug = 'Slug is required.';
    } else if (!SLUG_PATTERN.test(trimmedSlug)) {
      errors.slug = 'Use lowercase kebab-case, e.g. donor-awareness.';
    }

    if (!form.summary.trim()) {
      errors.summary = 'Summary is required.';
    } else if (form.summary.trim().length > 500) {
      errors.summary = 'Summary must be at most 500 characters.';
    }

    if (!form.body.trim()) {
      errors.body = 'Body is required.';
    } else if (form.body.length > 10000) {
      errors.body = 'Body must be at most 10000 characters.';
    }

    if (!CATEGORIES.includes(form.category)) {
      errors.category = 'Choose a category.';
    }

    if (trimmedExternalUrl && !isSafeExternalUrl(trimmedExternalUrl)) {
      errors.externalUrl = 'Use an absolute https:// URL, or leave this empty.';
    }

    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      errors.sortOrder = 'Sort order must be a whole number of 0 or more.';
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    const payload = {
      title: form.title.trim(),
      slug: trimmedSlug,
      category: form.category,
      summary: form.summary.trim(),
      body: form.body,
      externalUrl: trimmedExternalUrl,
      sortOrder,
      isPublished: Boolean(form.isPublished),
    };

    setSaving(true);

    try {
      if (editingId) {
        await updateAdminResource(editingId, payload);
        setFeedback('Resource updated.');
      } else {
        await createAdminResource(payload);
        setFeedback('Resource created.');
      }

      setForm(EMPTY_RESOURCE);
      setEditingId(null);
      setFieldErrors({});
      setReloadKey((key) => key + 1);
    } catch (failure) {
      setFormError(failure);
      setFieldErrors((failure && failure.details) || {});
    } finally {
      setSaving(false);
    }
  }

  async function togglePublished(resource) {
    setRowBusy(resource._id);
    setFeedback('');
    setFormError(null);

    try {
      const updated = await updateAdminResource(resource._id, {
        isPublished: !resource.isPublished,
      });
      setItems((current) =>
        current.map((item) => (item._id === updated._id ? updated : item))
      );
      setFeedback(updated.isPublished ? 'Resource published.' : 'Resource unpublished.');
    } catch (failure) {
      setFormError(failure);
    } finally {
      setRowBusy(null);
    }
  }

  async function handleDelete(resource) {
    const confirmed = window.confirm(
      `Delete “${resource.title}”? This cannot be undone.`
    );

    if (!confirmed) {
      return;
    }

    setRowBusy(resource._id);
    setFeedback('');
    setFormError(null);

    try {
      await deleteAdminResource(resource._id);
      setItems((current) => current.filter((item) => item._id !== resource._id));
      if (editingId === resource._id) {
        setForm(EMPTY_RESOURCE);
        setEditingId(null);
      }
      setFeedback('Resource deleted.');
    } catch (failure) {
      setFormError(failure);
    } finally {
      setRowBusy(null);
    }
  }

  return (
    <>
      {feedback && (
        <div className="alert alert-success admin-success" role="status">
          {feedback}
        </div>
      )}

      <div className="admin-filters">
        <FilterField
          id="resource-filter-category"
          label="Category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          options={[
            { value: '', label: 'All categories' },
            ...CATEGORIES.map((option) => ({ value: option, label: CATEGORY_LABELS[option] })),
          ]}
        />

        <FilterField
          id="resource-filter-published"
          label="Visibility"
          value={isPublished}
          onChange={(event) => setIsPublished(event.target.value)}
          options={[
            { value: '', label: 'All' },
            { value: 'true', label: 'Published' },
            { value: 'false', label: 'Drafts' },
          ]}
        />
      </div>

      <form className="form card" onSubmit={handleSubmit} noValidate>
        <div className="admin-card-head">
          <h3 className="card-title">
            {editingId ? 'Edit resource' : 'Create a resource'}
          </h3>
          {editingId && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={startCreate}>
              Cancel edit
            </button>
          )}
        </div>

        {formError && (
          <div className="alert alert-error" role="alert">
            {formError.code === 'SLUG_EXISTS'
              ? 'A resource with this slug already exists. Choose a different slug.'
              : formError.message || 'The resource could not be saved.'}
          </div>
        )}

        <div className="field">
          <label className="field-label" htmlFor="resource-title">
            Title
          </label>
          <input
            id="resource-title"
            ref={titleRef}
            className="field-input"
            type="text"
            maxLength={200}
            value={form.title}
            onChange={updateField('title')}
            aria-invalid={fieldErrors.title ? 'true' : undefined}
          />
          {fieldErrors.title && <p className="field-error">{fieldErrors.title}</p>}
        </div>

        <div className="resource-form-grid two-col">
          <div className="field">
            <label className="field-label" htmlFor="resource-slug">
              Slug
            </label>
            <input
              id="resource-slug"
              className="field-input"
              type="text"
              value={form.slug}
              onChange={updateField('slug')}
              aria-invalid={fieldErrors.slug ? 'true' : undefined}
            />
            {fieldErrors.slug ? (
              <p className="field-error">{fieldErrors.slug}</p>
            ) : (
              <p className="field-hint">Lowercase kebab-case, e.g. donor-awareness.</p>
            )}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="resource-category">
              Category
            </label>
            <select
              id="resource-category"
              className="field-input"
              value={form.category}
              onChange={updateField('category')}
              aria-invalid={fieldErrors.category ? 'true' : undefined}
            >
              {CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {CATEGORY_LABELS[option]}
                </option>
              ))}
            </select>
            {fieldErrors.category && <p className="field-error">{fieldErrors.category}</p>}
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="resource-summary">
            Summary
          </label>
          <textarea
            id="resource-summary"
            className="field-input"
            rows={2}
            maxLength={500}
            value={form.summary}
            onChange={updateField('summary')}
            aria-invalid={fieldErrors.summary ? 'true' : undefined}
          />
          {fieldErrors.summary && <p className="field-error">{fieldErrors.summary}</p>}
        </div>

        <div className="field">
          <div className="field-row-head">
            <label className="field-label" htmlFor="resource-body">
              Body
            </label>
            <span className="char-count">{form.body.length}/10000</span>
          </div>
          <textarea
            id="resource-body"
            className="field-input"
            rows={8}
            maxLength={10000}
            value={form.body}
            onChange={updateField('body')}
            aria-invalid={fieldErrors.body ? 'true' : undefined}
          />
          {fieldErrors.body ? (
            <p className="field-error">{fieldErrors.body}</p>
          ) : (
            <p className="field-hint">
              Plain text. Separate paragraphs with a blank line; raw HTML is removed.
            </p>
          )}
        </div>

        <div className="resource-form-grid two-col">
          <div className="field">
            <label className="field-label" htmlFor="resource-external-url">
              External URL (optional)
            </label>
            <input
              id="resource-external-url"
              className="field-input"
              type="url"
              value={form.externalUrl}
              onChange={updateField('externalUrl')}
              aria-invalid={fieldErrors.externalUrl ? 'true' : undefined}
            />
            {fieldErrors.externalUrl ? (
              <p className="field-error">{fieldErrors.externalUrl}</p>
            ) : (
              <p className="field-hint">Must start with https:// if provided.</p>
            )}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="resource-sort-order">
              Sort order
            </label>
            <input
              id="resource-sort-order"
              className="field-input"
              type="number"
              min={0}
              step={1}
              value={form.sortOrder}
              onChange={updateField('sortOrder')}
              aria-invalid={fieldErrors.sortOrder ? 'true' : undefined}
            />
            {fieldErrors.sortOrder && <p className="field-error">{fieldErrors.sortOrder}</p>}
          </div>
        </div>

        <div className="field">
          <div className="checkbox-field">
            <input
              id="resource-published"
              type="checkbox"
              checked={form.isPublished}
              onChange={updateField('isPublished')}
            />
            <label htmlFor="resource-published">Published (visible on the public site)</label>
          </div>
        </div>

        <div className="form-actions">
          <button
            className="btn btn-primary"
            type="submit"
            disabled={saving}
            aria-busy={saving}
          >
            {saving ? 'Saving…' : editingId ? 'Save changes' : 'Create resource'}
          </button>
        </div>
      </form>

      {loading && (
        <div className="page-loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          Loading resources…
        </div>
      )}

      {!loading && loadError && (
        <div className="alert alert-error" role="alert">
          {loadError.message || 'Resources could not be loaded.'}
          <div className="alert-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {!loading && !loadError && items.length === 0 && (
        <div className="card">
          <h3 className="card-title">No resources match these filters</h3>
          <p className="card-text">
            Create the first resource above, or clear the filters to see drafts.
          </p>
        </div>
      )}

      {!loading && !loadError && items.length > 0 && (
        <div className="admin-list">
          {items.map((resource) => (
            <article className="card" key={resource._id}>
              <div className="admin-card-head">
                <div>
                  <p className="admin-card-title">{resource.title}</p>
                  <p className="admin-meta">
                    /{resource.slug} · {CATEGORY_LABELS[resource.category] || resource.category} ·
                    sort {resource.sortOrder}
                  </p>
                  {resource.updatedBy && resource.updatedBy.name && (
                    <p className="admin-meta">Last edited by {resource.updatedBy.name}</p>
                  )}
                </div>
                <span
                  className={`badge ${resource.isPublished ? 'badge-success' : 'badge-neutral'}`}
                >
                  {resource.isPublished ? 'Published' : 'Draft'}
                </span>
              </div>

              <p className="card-text">{resource.summary}</p>

              {isSafeExternalUrl(resource.externalUrl) && (
                <p className="admin-meta">
                  <a href={resource.externalUrl} target="_blank" rel="noopener noreferrer">
                    {resource.externalUrl}
                  </a>
                </p>
              )}

              <div className="admin-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => togglePublished(resource)}
                  disabled={rowBusy === resource._id}
                >
                  {resource.isPublished ? 'Unpublish' : 'Publish'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => startEdit(resource)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => handleDelete(resource)}
                  disabled={rowBusy === resource._id}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

/* Shell ------------------------------------------------------------------ */

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('donors');
  const tabRefs = useRef([]);

  function handleTabKeyDown(event, index) {
    let nextIndex = null;

    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = TABS.length - 1;
    }

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    setActiveTab(TABS[nextIndex].id);

    const node = tabRefs.current[nextIndex];
    if (node) {
      node.focus();
    }
  }

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <h1>Admin dashboard</h1>
          <p className="hero-lead">
            Review registrations of interest, answer assistance requests and manage published
            resources. Decisions are recorded against your account.
          </p>
        </div>

        <div className="admin-tabs" role="tablist" aria-label="Admin sections">
          {TABS.map((tab, index) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`admin-tab-${tab.id}`}
              className="admin-tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`admin-panel-${tab.id}`}
              tabIndex={activeTab === tab.id ? 0 : -1}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          role="tabpanel"
          id={`admin-panel-${activeTab}`}
          aria-labelledby={`admin-tab-${activeTab}`}
          tabIndex={0}
        >
          {activeTab === 'donors' && <DonorTab />}
          {activeTab === 'requests' && <RequestsTab />}
          {activeTab === 'resources' && <ResourcesTab />}
        </div>
      </div>
    </div>
  );
}
