import { Link } from 'react-router-dom';

const STEPS = [
  {
    title: 'Express interest',
    text: 'Create an account and register your interest in donation. You can follow the review state from your dashboard.',
  },
  {
    title: 'Request assistance',
    text: 'Ask for help with documentation or official guidance, and keep the request and its response in one place.',
  },
  {
    title: 'Learn',
    text: 'Read plain-language resources about donation awareness and the official processes involved, with links to the authorities themselves.',
  },
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="container">
          <h1>Clear information about organ donation, without pressure.</h1>
          <p className="hero-lead">
            OrganEase helps you learn about donation, register your interest and ask for
            administrative help, so you can reach the right official people with fewer dead ends.
            Every form is optional, and nothing here promises a medical outcome.
          </p>
          <div className="cta-row">
            <Link className="btn btn-primary" to="/register">
              Create an account
            </Link>
            <Link className="btn btn-secondary" to="/resources">
              Browse resources
            </Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2 className="section-heading">How it works</h2>
          <div className="grid-3">
            {STEPS.map((step, index) => (
              <article className="card" key={step.title}>
                <span className="step-number" aria-hidden="true">
                  {index + 1}
                </span>
                <h3 className="card-title">{step.title}</h3>
                <p className="card-text">{step.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="alert alert-info">
            <strong>What OrganEase is not.</strong> It is not a medical or transplant allocation
            system. It does not give medical advice, decide whether someone can donate, match
            donors with recipients or allocate organs. Medical assessment, compatibility and
            allocation stay with authorised medical professionals and transplant authorities.
          </div>
        </div>
      </section>
    </>
  );
}
