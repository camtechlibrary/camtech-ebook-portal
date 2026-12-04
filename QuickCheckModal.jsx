// QuickCheckModal.jsx
import React, { useState } from 'react';

export function QuickCheckModal({ open, onClose, today, books = [], onSubmit }) {
  const [keyIdea, setKeyIdea] = useState('');
  const [selectedSources, setSelectedSources] = useState([]);
  const [finding, setFinding] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open || !today) return null;

  const isReader = today.mode === 'reader';
  const bookMap = Object.fromEntries(books.map((b) => [String(b.id), b]));
  const readerBook = bookMap[String(today.readerBestBookId)];
  const qualifyingBooks = (today.qualifyingBooks || []).map((id) => ({
    id,
    title: bookMap[String(id)]?.title || `Book #${id}`,
    sec: today.bookDwell?.[id] || 0,
  }));

  const toggleSource = (id) => {
    setSelectedSources((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = isReader
        ? { track: 'reader', keyIdea }
        : { track: 'researcher', sources: selectedSources, finding };
      const res = await onSubmit(payload);
      if (res?.passed) {
        setKeyIdea('');
        setSelectedSources([]);
        setFinding('');
        onClose();
      } else {
        setError(res?.error || 'Please complete all fields to earn your 10 base points.');
      }
    } catch (err) {
      setError(err.message || 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={styles.backdrop}>
      <div style={styles.modal}>
        <h3 style={{ marginTop: 0 }}>
          {isReader ? 'Reader Quick Check (+10 Base Points)' : 'Researcher Quick Check (+10 Base Points)'}
        </h3>

        <form onSubmit={handleSubmit}>
          {isReader ? (
            <div>
              <p style={{ fontSize: 14, color: '#4b5563' }}>
                Book: <strong>{readerBook?.title || 'Current Book'}</strong>
              </p>
              <label style={styles.label}>
                What was one key idea from this book?
                <textarea
                  rows={4}
                  value={keyIdea}
                  onChange={(e) => setKeyIdea(e.target.value)}
                  placeholder="Write 1–2 sentences summarizing a main takeaway..."
                  style={styles.textarea}
                  required
                />
              </label>
            </div>
          ) : (
            <div>
              <p style={styles.label}>Which 2+ sources did you use today?</p>
              <div style={styles.sourceList}>
                {qualifyingBooks.map((b) => (
                  <label key={b.id} style={styles.checkboxRow}>
                    <input
                      type="checkbox"
                      checked={selectedSources.includes(b.id)}
                      onChange={() => toggleSource(b.id)}
                    />
                    <span>
                      {b.title} ({Math.floor(b.sec / 60)}m active)
                    </span>
                  </label>
                ))}
              </div>
              <label style={styles.label}>
                What did you find across these sources?
                <textarea
                  rows={4}
                  value={finding}
                  onChange={(e) => setFinding(e.target.value)}
                  placeholder="Summarize a connection, comparison, or insight from your sources..."
                  style={styles.textarea}
                  required
                />
              </label>
            </div>
          )}

          {error && <p style={{ color: '#dc2626', fontSize: 13 }}>{error}</p>}

          <div style={styles.actions}>
            <button type="button" onClick={onClose} style={styles.secondaryBtn}>
              Later
            </button>
            <button type="submit" disabled={submitting} style={styles.primaryBtn}>
              {submitting ? 'Checking...' : 'Submit & Claim +10 pts'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const styles = {
  backdrop: {
    position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16,
  },
  modal: {
    background: '#fff', borderRadius: 12, padding: 24, maxWidth: 480, width: '100%',
    boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
  },
  label: { display: 'block', fontSize: 14, fontWeight: 600, marginBottom: 8 },
  textarea: {
    width: '100%', marginTop: 6, padding: 10, borderRadius: 8,
    border: '1px solid #cbd5e1', fontFamily: 'inherit', fontSize: 14, boxSizing: 'border-box',
  },
  sourceList: { display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 },
  checkboxRow: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' },
  actions: { display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  secondaryBtn: { padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' },
  primaryBtn: { padding: '8px 16px', borderRadius: 8, border: 'none', background: '#2563eb', color: '#fff', fontWeight: 600, cursor: 'pointer' },
};
