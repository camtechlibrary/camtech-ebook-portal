import React from 'react';

// Catches a crash in any page, so people see a message and a Reload button instead of a blank page.
// Right after an update, an open tab may ask for files that no longer exist: that case reloads by itself, once.
const isOldTab = (e) => /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(String(e?.message || e));
export default class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) {
    console.error(error);
    try {
      const last = Number(sessionStorage.getItem('camtech_reloaded') || 0);
      if (isOldTab(error) && Date.now() - last > 60000) { sessionStorage.setItem('camtech_reloaded', String(Date.now())); window.location.reload(); }
    } catch { /* no session storage */ }
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-4">
          <h1 className="text-2xl font-bold font-serif text-slate-100">This page stopped working</h1>
          <p className="text-sm text-slate-400">Your points and reading progress are saved. Reload the page to continue. If it happens again, tell the library what you were doing.</p>
          <button onClick={() => window.location.reload()} className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#020617] font-bold text-sm">Reload</button>
        </div>
      </div>
    );
  }
}
