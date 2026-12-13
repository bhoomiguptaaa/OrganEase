import { useEffect, useState } from 'react';

import { useAuth } from '../app/AuthContext';
import {
  createAssistanceRequest,
  listMyAssistanceRequests,
} from '../api/assistanceRequests';
import {
  createDonorRegistration,
  getMyDonorRegistration,
  withdrawMyDonorRegistration,
} from '../api/donorRegistration';

const NOTE_MAX = 500;
const MESSAGE_MIN = 20;
const MESSAGE_MAX = 2000;

const WITHDRAWABLE_STATUSES = ['pending', 'under_review'];

const REGISTRATION_STATUS_LABELS = {
  pending: 'Pending',
  under_review: 'Under review',
  reviewed: 'Reviewed',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

const REQUEST_STATUS_LABELS = {
  submitted: 'Submitted',
  in_review: 'In review',
  awaiting_user: 'Awaiting your response',
  resolved: 'Resolved',
  closed: 'Closed',
};

const TOPIC_LABELS = {
  donation_process: 'Donation process',
  documentation: 'Documentation',
  official_guidance: 'Official guidance',
  other: 'Other',
};

function formatDate(value) {
  if (!value) {
    return 'an unknown date';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'an unknown date';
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

function DonorSection() {
  const [registration, setRegistration] = useState(undefined);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [declaration, setDeclaration] = useState(false);
  const [note, setNote] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [withdrawing, setWithdrawing] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;

    setLoading(true);
    setLoadError(null);

    getMyDonorRegistration()
      .then((item) => {
        if (active) {
          setRegistration(item);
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
  }, [reloadKey]);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);
    setSuccess('');

    const errors = {};

    if (!declaration) {
      errors.declaration = 'Accept the declaration to register your interest.';
    }

    if (note.length > NOTE_MAX) {
      errors.note = `Note must be at most ${NOTE_MAX} characters.`;
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);

    try {
      const created = await createDonorRegistration({ declaration: true, note: note.trim() });
      setRegistration(created);
      setDeclaration(false);
      setNote('');
      setFieldErrors({});
      setSuccess('Your interest has been registered and is pending review.');
    } catch (failure) {
      setFormError(failure);
      setFieldErrors((failure && failure.details) || {});

      if (failure && failure.code === 'REGISTRATION_EXISTS') {
        // The account already has a registration: reveal it instead of leaving
        // the form on screen with a dead-end error.
        setReloadKey((key) => key + 1);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleWithdraw() {
    const confirmed = window.confirm(
      'Withdraw your registration of interest? This cannot be undone.'
    );

    if (!confirmed) {
      return;
    }

    setWithdrawing(true);
    setActionError(null);
    setSuccess('');

    try {
      const updated = await withdrawMyDonorRegistration();
      setRegistration(updated);
      setSuccess('Your registration has been withdrawn.');
    } catch (failure) {
      setActionError(failure);
    } finally {
      setWithdrawing(false);
    }
  }

  const canWithdraw =
    Boolean(registration) && WITHDRAWABLE_STATUSES.includes(registration.status);

  return (
    <section className="dashboard-section" aria-labelledby="donor-heading">
      <div className="section-heading-row">
        <h2 id="donor-heading">Donor-interest registration</h2>
      </div>

      {success && (
        <div className="alert alert-success" role="status">
          {success}
        </div>
      )}

      {loading && (
        <div className="page-loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          Checking your registration…
        </div>
      )}

      {!loading && loadError && (
        <div className="alert alert-error" role="alert">
          {loadError.message || 'Your registration could not be loaded.'}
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

      {!loading && !loadError && registration === null && (
        <form className="form card" onSubmit={handleSubmit} noValidate>
          <div>
            <h3 className="card-title">Register your interest</h3>
            <p className="card-text">
              One registration per account. An administrator reviews it; that review is not a
              medical assessment and does not promise donation or transplantation.
            </p>
          </div>

          {formError && (
            <div className="alert alert-error" role="alert">
              {formError.code === 'REGISTRATION_EXISTS'
                ? 'You already have a registration on this account.'
                : formError.message || 'Your registration could not be submitted.'}
            </div>
          )}

          <div className="field">
            <div className="checkbox-field">
              <input
                id="donor-declaration"
                type="checkbox"
                checked={declaration}
                onChange={(event) => setDeclaration(event.target.checked)}
                aria-invalid={fieldErrors.declaration ? 'true' : undefined}
                aria-describedby={fieldErrors.declaration ? 'donor-declaration-error' : undefined}
              />
              <label htmlFor="donor-declaration">
                I understand OrganEase is an information and registration-of-interest platform,
                not a medical or transplant allocation system.
              </label>
            </div>
            {fieldErrors.declaration && (
              <p className="field-error" id="donor-declaration-error">
                {fieldErrors.declaration}
              </p>
            )}
          </div>

          <div className="field">
            <div className="field-row-head">
              <label className="field-label" htmlFor="donor-note">
                Note (optional)
              </label>
              <span className="char-count">
                {note.length}/{NOTE_MAX}
              </span>
            </div>
            <textarea
              id="donor-note"
              className="field-input"
              rows={3}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              aria-invalid={fieldErrors.note ? 'true' : undefined}
              aria-describedby="donor-note-hint"
            />
            <p className="field-hint" id="donor-note-hint">
              Do not include medical details or records. Contact uses your account email.
            </p>
            {fieldErrors.note && <p className="field-error">{fieldErrors.note}</p>}
          </div>

          <div className="form-actions">
            <button
              className="btn btn-primary"
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
            >
              {submitting ? 'Registering…' : 'Register interest'}
            </button>
          </div>
        </form>
      )}

      {!loading && !loadError && registration && (
        <div className="card">
          <div className="request-card-head">
            <div>
              <h3 className="card-title">Your registration</h3>
              <p className="card-text">Submitted {formatDate(registration.acceptedAt)}</p>
            </div>
            <span
              className={`badge badge-registration-${registration.status}`}
            >
              {REGISTRATION_STATUS_LABELS[registration.status] || registration.status}
            </span>
          </div>

          <dl className="detail-list">
            <div>
              <dt>Your note</dt>
              <dd>{registration.note ? registration.note : 'No note added.'}</dd>
            </div>
          </dl>

          {actionError && (
            <div className="alert alert-error" role="alert">
              {actionError.message || 'Your registration could not be withdrawn.'}
            </div>
          )}

          <div className="cta-row">
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleWithdraw}
              disabled={!canWithdraw || withdrawing}
              aria-busy={withdrawing}
            >
              {withdrawing ? 'Withdrawing…' : 'Withdraw registration'}
            </button>
          </div>

          {!canWithdraw && (
            <p className="field-hint">
              Withdrawal is only available while the registration is pending or under review.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function AssistanceSection() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [topic, setTopic] = useState('');
  const [message, setMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;

    setLoading(true);
    setLoadError(null);

    listMyAssistanceRequests()
      .then((list) => {
        if (active) {
          setRequests(list);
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
  }, [reloadKey]);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);
    setSuccess('');

    const trimmed = message.trim();
    const errors = {};

    if (!topic) {
      errors.topic = 'Choose a topic for your request.';
    }

    if (trimmed.length < MESSAGE_MIN) {
      errors.message = `Message must be at least ${MESSAGE_MIN} characters.`;
    } else if (trimmed.length > MESSAGE_MAX) {
      errors.message = `Message must be at most ${MESSAGE_MAX} characters.`;
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);

    try {
      const created = await createAssistanceRequest({ topic, message: trimmed });
      setRequests((current) => [created, ...current]);
      setTopic('');
      setMessage('');
      setFieldErrors({});
      setSuccess('Your request has been submitted. You can follow its status below.');
    } catch (failure) {
      setFormError(failure);
      setFieldErrors((failure && failure.details) || {});
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="dashboard-section" aria-labelledby="requests-heading">
      <div className="section-heading-row">
        <h2 id="requests-heading">Assistance requests</h2>
      </div>

      <form className="form card" onSubmit={handleSubmit} noValidate>
        <div>
          <h3 className="card-title">Ask for help</h3>
          <p className="card-text">
            Ask about paperwork, the donation process or official guidance. This is
            administrative help, not medical advice.
          </p>
        </div>

        {formError && (
          <div className="alert alert-error" role="alert">
            {formError.message || 'Your request could not be submitted.'}
          </div>
        )}

        <div className="field">
          <label className="field-label" htmlFor="request-topic">
            Topic
          </label>
          <select
            id="request-topic"
            className="field-input"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            aria-invalid={fieldErrors.topic ? 'true' : undefined}
            aria-describedby={fieldErrors.topic ? 'request-topic-error' : undefined}
          >
            <option value="">Select a topic</option>
            <option value="donation_process">Donation process</option>
            <option value="documentation">Documentation</option>
            <option value="official_guidance">Official guidance</option>
            <option value="other">Other</option>
          </select>
          {fieldErrors.topic && (
            <p className="field-error" id="request-topic-error">
              {fieldErrors.topic}
            </p>
          )}
        </div>

        <div className="field">
          <div className="field-row-head">
            <label className="field-label" htmlFor="request-message">
              Message
            </label>
            <span className="char-count">
              {message.length}/{MESSAGE_MAX}
            </span>
          </div>
          <textarea
            id="request-message"
            className="field-input"
            rows={5}
            maxLength={MESSAGE_MAX}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            aria-invalid={fieldErrors.message ? 'true' : undefined}
            aria-describedby="request-message-hint"
          />
          <p className="field-hint" id="request-message-hint">
            Between {MESSAGE_MIN} and {MESSAGE_MAX} characters. Do not include medical details.
          </p>
          {fieldErrors.message && <p className="field-error">{fieldErrors.message}</p>}
        </div>

        <div className="form-actions">
          <button
            className="btn btn-primary"
            type="submit"
            disabled={submitting}
            aria-busy={submitting}
          >
            {submitting ? 'Submitting…' : 'Submit request'}
          </button>
        </div>
      </form>

      {success && (
        <div className="alert alert-success dashboard-feedback" role="status">
          {success}
        </div>
      )}

      {loading && (
        <div className="page-loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          Loading your requests…
        </div>
      )}

      {!loading && loadError && (
        <div className="alert alert-error" role="alert">
          {loadError.message || 'Your requests could not be loaded.'}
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

      {!loading && !loadError && requests.length === 0 && (
        <div className="card dashboard-feedback">
          <h3 className="card-title">No requests yet</h3>
          <p className="card-text">
            When you submit a request it appears here, with its status and the history of
            changes.
          </p>
        </div>
      )}

      {!loading && !loadError && requests.length > 0 && (
        <div className="requests-list">
          {requests.map((request) => (
            <article className="card request-card" key={request._id}>
              <div className="request-card-head">
                <div className="request-meta">
                  <span className={`badge badge-${request.status}`}>
                    {REQUEST_STATUS_LABELS[request.status] || request.status}
                  </span>
                  <span>{TOPIC_LABELS[request.topic] || request.topic}</span>
                  <span>Submitted {formatDate(request.createdAt)}</span>
                </div>
              </div>

              <p className="request-message">{request.message}</p>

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
                        {formatDateTime(entry.changedAt) && (
                          <span className="history-meta">
                            {formatDateTime(entry.changedAt)}
                          </span>
                        )}
                        {entry.note && <p className="history-note">{entry.note}</p>}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="field-hint">No status changes recorded yet.</p>
                )}
              </details>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default function Dashboard() {
  const { user } = useAuth();

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <h1>Welcome, {user.name}</h1>
          <p className="hero-lead">
            Manage your registration of interest and your assistance requests in one place. This
            is an administrative record, not a medical file.
          </p>
        </div>

        <div className="alert alert-info">
          <strong>Scope reminder.</strong> OrganEase is an information, registration-of-interest
          and assistance platform — not a medical or transplant allocation system. It does not
          give medical advice, assess eligibility, match donors with recipients or allocate
          organs.
        </div>

        <DonorSection />
        <AssistanceSection />
      </div>
    </div>
  );
}
