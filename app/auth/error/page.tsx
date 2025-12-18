'use client';

import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

export default function AuthErrorPage() {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');

  const errorMessages: Record<string, string> = {
    Configuration: 'There is a problem with the server configuration. Check that AUTH_SECRET and KV credentials are set.',
    AccessDenied: 'You do not have permission to sign in.',
    Verification: 'The verification token has expired or has already been used.',
    Default: 'An error occurred during authentication.',
  };

  const errorMessage = errorMessages[error || ''] || errorMessages.Default;

  return (
    <div className="signin-container">
      <div className="signin-panel">
        <div className="signin-header">
          <h1 className="signin-title">Authentication Error</h1>
          <p className="signin-subtitle">Something went wrong</p>
        </div>

        <div className="signin-content">
          <div className="signin-error">
            <p>{errorMessage}</p>
            {error && (
              <p style={{ marginTop: '0.5rem', fontSize: '0.85rem', opacity: 0.8 }}>
                Error code: <code>{error}</code>
              </p>
            )}
            {errorDescription && (
              <p style={{ marginTop: '0.5rem', fontSize: '0.85rem', opacity: 0.8 }}>
                {errorDescription}
              </p>
            )}
          </div>

          <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
            <Link href="/auth/signin" className="oauth-btn oauth-btn-discord" style={{ textDecoration: 'none', display: 'inline-block' }}>
              Try signing in again
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

