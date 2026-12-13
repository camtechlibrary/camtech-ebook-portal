import React, { useEffect, useRef, useState } from 'react';

// Loads Google's sign-in script once (also used by Upload Books).
let gsiPromise = null;
export const loadGsi = () => gsiPromise || (gsiPromise = new Promise((resolve, reject) => {
  if (window.google?.accounts?.id) return resolve();
  const sc = document.createElement('script');
  sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
  sc.onload = () => resolve(); sc.onerror = () => { gsiPromise = null; reject(new Error('Could not load Google sign-in. Check the internet connection.')); };
  document.body.appendChild(sc);
}));

// Read the email and name inside a Google ID token (display only: the server checks the token itself).
export function readCredential(credential) {
  try {
    const part = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(atob(part).split('').map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
    const d = JSON.parse(json);
    return { email: String(d.email || '').toLowerCase(), name: d.name || '' };
  } catch { return { email: '', name: '' }; }
}

// The official "Sign in with Google" button. onCredential gets the ID token.
export function GoogleButton({ clientId, onCredential, text = 'signin_with', hint = '', theme = 'outline' }) {
  const box = useRef(null);
  const cb = useRef(onCredential); cb.current = onCredential;
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!clientId) return undefined;
    let gone = false;
    loadGsi().then(() => {
      if (gone || !box.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId, callback: (r) => cb.current?.(r.credential), login_hint: hint || undefined,
        auto_select: false, cancel_on_tap_outside: true, ux_mode: 'popup',
      });
      box.current.innerHTML = '';
      window.google.accounts.id.renderButton(box.current, { type: 'standard', theme, size: 'large', text, shape: 'pill', width: Math.min(360, box.current.offsetWidth || 320) });
    }).catch((e) => setErr(e.message));
    return () => { gone = true; };
  }, [clientId, text, hint, theme]);
  if (!clientId) return <p className="text-[11px] text-rose-400 text-center">Google sign-in is not set up yet (VITE_GOOGLE_CLIENT_ID is missing).</p>;
  return <div className="w-full flex flex-col items-center"><div ref={box} className="gsi-box w-full flex justify-center min-h-[44px]" />{err && <p className="text-[11px] text-rose-400 mt-1">{err}</p>}</div>;
}
