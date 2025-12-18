/**
 * JWT utilities for signing and verifying user ID tokens
 * Uses Web Crypto API for Edge runtime compatibility
 */

const JWT_SECRET_KEY = process.env.JWT_SECRET || 'default-secret-change-in-production';

// Base64URL encoding (URL-safe base64)
function base64UrlEncode(data: Uint8Array): string {
  return Buffer.from(data)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

// Base64URL decoding
function base64UrlDecode(str: string): Uint8Array {
  // Add padding if needed
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) {
    str += '=';
  }
  return new Uint8Array(Buffer.from(str, 'base64'));
}

// Get or create HMAC key for signing
let signingKey: CryptoKey | null = null;

async function getSigningKey(): Promise<CryptoKey> {
  if (signingKey) {
    return signingKey;
  }

  // Import the secret as a key for HMAC
  const encoder = new TextEncoder();
  const keyData = encoder.encode(JWT_SECRET_KEY);
  
  signingKey = await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );

  return signingKey;
}

interface JWTPayload {
  userId: string;
  iat: number;
  exp: number;
}

/**
 * Sign a JWT token with user ID
 */
export async function signToken(userId: string): Promise<string> {
  const key = await getSigningKey();
  
  const now = Math.floor(Date.now() / 1000);
  const payload: JWTPayload = {
    userId,
    iat: now,
    exp: now + 60 * 60 * 24 * 365, // 1 year expiration
  };

  // Create header
  const header = {
    alg: 'HS256',
    typ: 'JWT',
  };

  // Encode header and payload
  const encodedHeader = base64UrlEncode(
    new TextEncoder().encode(JSON.stringify(header))
  );
  const encodedPayload = base64UrlEncode(
    new TextEncoder().encode(JSON.stringify(payload))
  );

  // Create signature
  const signatureInput = `${encodedHeader}.${encodedPayload}`;
  const signatureData = new TextEncoder().encode(signatureInput);
  const signature = await crypto.subtle.sign('HMAC', key, signatureData);
  const encodedSignature = base64UrlEncode(new Uint8Array(signature));

  return `${encodedHeader}.${encodedPayload}.${encodedSignature}`;
}

/**
 * Verify and decode a JWT token
 * Returns the user ID if valid, null if invalid/expired
 */
export async function verifyToken(token: string): Promise<string | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts;

    // Verify signature
    const key = await getSigningKey();
    const signatureInput = `${encodedHeader}.${encodedPayload}`;
    const signatureData = new TextEncoder().encode(signatureInput);
    const signatureBytes = base64UrlDecode(encodedSignature);
    // Convert Uint8Array to ArrayBuffer for verify
    const signature = signatureBytes.buffer.slice(
      signatureBytes.byteOffset,
      signatureBytes.byteOffset + signatureBytes.byteLength
    );

    const isValid = await crypto.subtle.verify(
      'HMAC',
      key,
      signature,
      signatureData
    );

    if (!isValid) {
      return null; // Signature verification failed
    }

    // Decode payload
    const payloadData = base64UrlDecode(encodedPayload);
    const payloadJson = new TextDecoder().decode(payloadData);
    const payload: JWTPayload = JSON.parse(payloadJson);

    // Check expiration
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp < now) {
      return null; // Token expired
    }

    return payload.userId;
  } catch (error) {
    console.error('JWT verification error:', error);
    return null;
  }
}

