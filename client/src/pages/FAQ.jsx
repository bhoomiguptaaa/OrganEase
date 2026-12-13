import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { listPublicResources } from '../api/resources';

function toParagraphs(body) {
  return String(body || '')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

export default function FAQ() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError(null);

    listPublicResources('faq')
      .then((list) => {
        if (active) {
          setItems(list);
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
  }, [reloadKey]);

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <h1>Frequently asked questions</h1>
          <p className="hero-lead">
            Short answers to the questions people ask most often about registration and
            assistance. For anything clinical, contact a medical professional or the official
            transplant authority.
          </p>
        </div>

        {loading && (
          <div className="page-loading" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            Loading questions…
          </div>
        )}

        {!loading && error && (
          <div className="alert alert-error" role="alert">
            {error.message || 'Questions could not be loaded.'}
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

        {!loading && !error && items.length === 0 && (
          <div className="card state-card">
            <h2>No questions published yet</h2>
            <p className="card-text">
              There are no published FAQ entries right now. In the meantime you can browse the
              resources or ask for help through your dashboard.
            </p>
            <div className="cta-row">
              <Link className="btn btn-secondary btn-sm" to="/resources">
                Browse resources
              </Link>
              <Link className="btn btn-ghost btn-sm" to="/dashboard">
                Go to dashboard
              </Link>
            </div>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <div className="faq-list">
            {items.map((item) => (
              <details className="faq-item" key={item._id || item.slug}>
                <summary>{item.title}</summary>
                <div className="faq-answer">
                  {toParagraphs(item.body).map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
                </div>
              </details>
            ))}
          </div>
        )}

        <div className="cta-row faq-actions">
          <Link className="btn btn-secondary" to="/resources">
            Browse all resources
          </Link>
          <Link className="btn btn-primary" to="/dashboard">
            Request assistance
          </Link>
        </div>

        <div className="alert alert-info resource-scope">
          Answers here are general information, not medical advice. OrganEase does not decide
          whether someone can donate or receive an organ.
        </div>
      </div>
    </div>
  );
}
