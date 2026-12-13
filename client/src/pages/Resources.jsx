import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { listPublicResources } from '../api/resources';

const CATEGORIES = [
  { value: '', label: 'All' },
  { value: 'awareness', label: 'Awareness' },
  { value: 'faq', label: 'FAQ' },
  { value: 'official_link', label: 'Official Links' },
];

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

export default function Resources() {
  const [category, setCategory] = useState('');
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError(null);

    listPublicResources(category || undefined)
      .then((list) => {
        if (active) {
          setResources(list);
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
  }, [category, reloadKey]);

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <h1>Educational resources</h1>
          <p className="hero-lead">
            Plain-language reading about donation awareness, common questions and the official
            authorities that publish guidance.
          </p>
        </div>

        <div className="filter-bar" role="group" aria-label="Filter resources by category">
          {CATEGORIES.map((option) => (
            <button
              key={option.value || 'all'}
              type="button"
              className="filter-pill"
              aria-pressed={category === option.value}
              onClick={() => setCategory(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>

        {loading && (
          <div className="page-loading" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            Loading resources…
          </div>
        )}

        {!loading && error && (
          <div className="alert alert-error" role="alert">
            {error.message || 'Resources could not be loaded.'}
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

        {!loading && !error && resources.length === 0 && (
          <div className="card state-card">
            <h2>Nothing published here yet</h2>
            <p className="card-text">
              No resources match this filter right now. Try another category, or check back
              later.
            </p>
            <div className="cta-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setCategory('')}
              >
                Show all resources
              </button>
              <Link className="btn btn-ghost btn-sm" to="/faq">
                Read the FAQ
              </Link>
            </div>
          </div>
        )}

        {!loading && !error && resources.length > 0 && (
          <div className="resource-grid">
            {resources.map((resource) => (
              <article className="card resource-card" key={resource._id || resource.slug}>
                <span className={`badge ${CATEGORY_BADGES[resource.category] || 'badge-neutral'}`}>
                  {CATEGORY_LABELS[resource.category] || resource.category}
                </span>
                <h2 className="card-title">
                  <Link to={`/resources/${resource.slug}`}>{resource.title}</Link>
                </h2>
                <p className="card-text">{resource.summary}</p>
                <div className="resource-actions">
                  <Link className="btn btn-secondary btn-sm" to={`/resources/${resource.slug}`}>
                    Read more
                  </Link>
                  {isSafeExternalUrl(resource.externalUrl) && (
                    <a
                      className="btn btn-ghost btn-sm"
                      href={resource.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Official site
                      <span aria-hidden="true">↗</span>
                      <span className="visually-hidden"> (opens in a new tab)</span>
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="alert alert-info resource-scope">
          This page is information only. OrganEase does not give medical advice, assess whether
          someone can donate, or allocate organs; those decisions remain with authorised medical
          professionals and transplant authorities.
        </div>
      </div>
    </div>
  );
}
