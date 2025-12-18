'use client';

import { useSession, signIn, signOut } from 'next-auth/react';
import * as React from 'react';

export default function TestAuthPage() {
  const { data: session, status } = useSession();

  return (
    <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
      <h1>Authentication Test Page</h1>
      
      <div style={{ marginTop: '2rem', padding: '1rem', border: '1px solid #ccc', borderRadius: '8px' }}>
        <h2>Auth Status</h2>
        <p><strong>Status:</strong> {status}</p>
        
        {status === 'loading' && (
          <p>Loading authentication status...</p>
        )}
        
        {status === 'authenticated' && session && (
          <div>
            <p><strong>Authenticated:</strong> Yes</p>
            <p><strong>User:</strong> {session.user?.name || 'Unknown'}</p>
            <p><strong>Email:</strong> {session.user?.email || 'N/A'}</p>
            {session.user?.image && (
              <img 
                src={session.user.image} 
                alt="User avatar" 
                style={{ width: '64px', height: '64px', borderRadius: '50%', marginTop: '1rem' }}
              />
            )}
            <div style={{ marginTop: '1rem' }}>
              <button 
                onClick={() => signOut()}
                style={{ 
                  padding: '0.5rem 1rem', 
                  backgroundColor: '#dc3545', 
                  color: 'white', 
                  border: 'none', 
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                Sign Out
              </button>
            </div>
          </div>
        )}
        
        {status === 'unauthenticated' && (
          <div>
            <p><strong>Authenticated:</strong> No</p>
            <div style={{ marginTop: '1rem' }}>
              <button 
                onClick={() => signIn()}
                style={{ 
                  padding: '0.5rem 1rem', 
                  backgroundColor: '#007bff', 
                  color: 'white', 
                  border: 'none', 
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                Sign In
              </button>
            </div>
          </div>
        )}
      </div>

      {session && (
        <div style={{ marginTop: '2rem', padding: '1rem', border: '1px solid #ccc', borderRadius: '8px' }}>
          <h2>Session Data</h2>
          <pre style={{ 
            backgroundColor: '#f5f5f5', 
            padding: '1rem', 
            borderRadius: '4px', 
            overflow: 'auto',
            fontSize: '0.875rem'
          }}>
            {JSON.stringify(session, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
