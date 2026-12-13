import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { getPublicResourceBySlug } from '../api/resources';

const CATEGORY_LABELS = {
  awareness: 'Awareness',
  faq: 'FAQ',
  official_link: 'Official link',
};

const CATEGORY_BADGES = {
  awareness: 'badge-info',
  faq: 'badge-neutral',
  official_link: 'badge-success',
};

function isSafeExternalUrl(value) {
  return typeof value === 'string' && value.startsWith('https://');
}

/** Blank lines separate paragraphs; text is rendered as text, never as HTML. */
function toParagraphs(body) {
  return String(body || '')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

export default function ResourceDetail() {
  const { slug } = useParams();
  const [resource, setResource] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError(null);
    setResource(null);

    getPublicResourceBySlug(slug)
      .then((item) => {
        if (active) {
          setResource(item);
        }
      })
      .catch((failure) => {
        if (active) {
          setError(failure);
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
  }, [slug, reloadKey]);

  const notFound = error && error.status === 404;

  return (
    <div className="page">
      <div className="container">
        <div className="resource-detail">
          <Link className="back-link" to="/resources">
            <span aria-hidden="true">←</span> Back to Resources
          </Link>

          {loading && (
            <div className="page-loading" role="status" aria-live="polite">
              <span className="spinner" aria-hidden="true" />
              Loading resource…
            </div>
          )}

          {!loading && notFound && (
            <div className="card state-card">
              <h1>Resource not found</h1>
              <p className="card-text">
                This resource does not exist, or it is not published yet. Drafts are not shown
                publicly.
              </p>
              <div className="cta-row">
                <Link className="btn btn-secondary btn-sm" to="/resources">
                  Browse all resources
                </Link>
              </div>
            </div>
          )}

          {!loading && error && !notFound && (
            <div className="alert alert-error" role="alert">
              {error.message || 'This resource could not be loaded.'}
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

          {!loading && !error && resource && (
            <article>
              <div className="resource-meta">
                <span
                  className={`badge ${CATEGORY_BADGES[resource.category] || 'badge-neutral'}`}
                >
                  {CATEGORY_LABELS[resource.category] || resource.category}
                </span>
              </div>

              <h1>{resource.title}</h1>
              <p className="hero-lead">{resource.summary}</p>

              <div className="resource-body">
                {toParagraphs(resource.body).map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>

              {isSafeExternalUrl(resource.externalUrl) && (
                <div className="cta-row">
                  <a
                    className="btn btn-secondary"
                    href={resource.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Read the official source
                    <span aria-hidden="true">↗</span>
                    <span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                </div>
              )}

              <div className="alert alert-info resource-scope">
                This article is general information. It is not medical advice, and it does not
                determine whether someone can donate or receive an organ.
              </div>
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
