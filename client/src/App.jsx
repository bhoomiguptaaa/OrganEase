import { Link, Route, Routes } from 'react-router-dom';

import Layout from './components/layout/Layout';
import { AdminRoute, ProtectedRoute } from './components/layout/Guards';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';

/** Temporary shell for sections that arrive in later phases. */
function Placeholder({ title, children }) {
  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <h1>{title}</h1>
        </div>
        <div className="card">
          <p className="card-text">{children}</p>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route
          path="/resources"
          element={
            <Placeholder title="Resources">
              Published educational resources will appear here in a later phase.
            </Placeholder>
          }
        />
        <Route
          path="/faq"
          element={
            <Placeholder title="FAQ">
              Frequently asked questions will appear here in a later phase.
            </Placeholder>
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Placeholder title="Dashboard">
                Your interest registration and assistance requests will appear here.
              </Placeholder>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <AdminRoute>
              <Placeholder title="Admin">
                Administration tools will appear here in a later phase.
              </Placeholder>
            </AdminRoute>
          }
        />

        <Route
          path="*"
          element={
            <Placeholder title="Page not found">
              That page does not exist. <Link to="/">Return home</Link>.
            </Placeholder>
          }
        />
      </Routes>
    </Layout>
  );
}
