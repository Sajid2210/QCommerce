import { useEffect, useState } from 'react';
import { storeRequest } from '../lib/catalog.mjs';

export default function EmailVerification({ email, change = false, onVerified, sendLabel = 'Send verification code' }) {
  const [sent, setSent] = useState(false), [code, setCode] = useState(''), [newCode, setNewCode] = useState('');
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!retry) return;
    const timer = setTimeout(() => setRetry(retry - 1), 1000);
    return () => clearTimeout(timer);
  }, [retry]);
  const endpoint = change ? 'customer/change/' : 'customer/';
  async function send() {
    if (busy) return;
    setBusy(true);
    try {
      await storeRequest(endpoint + 'send', {email});
      setSent(true); setRetry(60); setCode(''); setNewCode('');
      setMessage(change ? 'Enter the codes from your current and new email addresses.' : 'If this email has a customer account, a code will arrive shortly.');
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }
  async function verify() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await storeRequest(endpoint + 'verify', {email, code, newCode});
      onVerified(result.email);
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }
  return <div className="email-verification">
    <button type="button" className="textbtn" disabled={busy || retry > 0 || !email} onClick={send}>
      {sent ? (retry ? 'Resend in ' + retry + 's' : 'Resend code') : sendLabel}
    </button>
    {sent && <>
      <label>{change ? 'Code from current email' : 'Email verification code'}
        <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value)} />
      </label>
      {change && <label>Code from new email<input inputMode="numeric" maxLength={6} value={newCode} onChange={e => setNewCode(e.target.value)} /></label>}
      <button type="button" className="textbtn" onClick={verify} disabled={busy || code.length !== 6 || (change && newCode.length !== 6)}>Confirm code</button>
    </>}
    {message && <p role="status">{message}</p>}
  </div>;
}
