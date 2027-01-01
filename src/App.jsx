import { QUESTIONS, QV, questionsOf } from './questions.js';
import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
// Loaded only when needed: the readers when a book is opened, the admin pages for admins
const PdfViewer = lazy(() => import('./PdfViewer.jsx'));
const EpubViewer = lazy(() => import('./EpubViewer.jsx'));
const Answers = lazy(() => import('./Answers.jsx'));
const AdminAnalytics = lazy(() => import('./AdminAnalytics.jsx'));
const CatalogManager = lazy(() => import('./CatalogManager.jsx'));
const BookEditor = lazy(() => import('./CatalogManager.jsx').then((m) => ({ default: m.BookEditor })));
const SyncPanel = lazy(() => import('./SyncPanel.jsx'));
const Duplicates = lazy(() => import('./Duplicates.jsx'));
const UploadBooks = lazy(() => import('./UploadBooks.jsx'));
const Help = lazy(() => import('./Help.jsx'));
const LibraryAdmin = lazy(() => import('./LibraryAdmin.jsx'));
const BookClubAdmin = lazy(() => import('./BookClubAdmin.jsx'));
const CategoryManager = lazy(() => import('./CategoryManager.jsx'));
const AdvisorManager = lazy(() => import('./CategoryManager.jsx').then((m) => ({ default: m.AdvisorManager })));
const RemovedAccounts = lazy(() => import('./RemovedAccounts.jsx'));
const loadBoard = () => import('./Leaderboard.jsx');
const Leaderboard = lazy(loadBoard);
import ReadingSession from './ReadingSession.jsx';
import ChallengePanel from './ChallengePanel.jsx';
import ChallengeQA from './ChallengeQA.jsx';
import Interests from './Interests.jsx';
import { THEMES, warmTheme } from './themes.js';
import HalloweenGuest from './HalloweenGuest.jsx';
import NextClub from './NextClub.jsx';
import StartGuide from './StartGuide.jsx';
import ReadingChallenge, { challengeOn } from './ReadingChallenge.jsx';
import Requests from './Requests.jsx';
import { FileButton, AskFile, MyFiles, FileAdmin, useDownload, driveLink } from './FileRequests.jsx';
import BookNotes from './BookNotes.jsx';
import { isCodeOnlyTitle, resolveCoverTitle } from './titleExtractor.js';
import { guessCategory } from './categorize.js';
import { crawlDrive, packBooks, unpackBooks } from './driveCrawl.js';
import SittingBot from './SittingBot.jsx';
import { KbachShine, KhmerLife } from './KhmerLife.jsx';
import { BoxSnow, HeroScene, majorStats, Motif, motifFor, ThemeBanners } from './coverArt.jsx';
import { GoogleButton, readCredential } from './googleId.jsx';
import Profile, { Avatar, TypeBadge } from './Profile.jsx';
import { Library, Maximize2, Minimize2, UserMinus, BookOpen, Search, CheckCircle, Clock, Shield, Grid, List, RefreshCw, Users, Eye, LogOut, X, ChevronLeft, ChevronRight, Check, Sparkles, HardDrive, BookMarked, AlertCircle, Trophy, Timer, Lock, KeyRound, Copy, ImageIcon, BarChart3, Pencil, Star, GraduationCap, UploadCloud, Briefcase, UserCircle, BadgeCheck, Camera, Newspaper, Flame, CheckSquare, ExternalLink, Plus, Trash2, Heart, HelpCircle, ClipboardCheck } from 'lucide-react';

// ==========================================
// CONFIG
// ==========================================
const FOLDER_ID = import.meta.env?.VITE_GDRIVE_FOLDER_ID || '15UQ5uulCe7lyz3xQiyZp_5fqHgD59Fa1';
const DRIVE_KEY = import.meta.env?.VITE_GDRIVE_API_KEY || '';
const ALLOWED_DOMAIN = 'camtech.edu.kh';
const ADMIN_EMAILS = ['camtech.library@camtech.edu.kh', 'sp6026010074@camtech.edu.kh', 'sopheaneary.neuy@camtech.edu.kh'];   // must match api/portal.mjs
const MIN_PASSWORD = 8;
const DEFAULT_CATS = ['General Education', 'Engineering', 'Data Science & AI Engineering', 'Robotic Engineering', 'Cybersecurity', 'Software Engineering', 'Business Intelligence', 'Architecture', 'Khmer'];
const ADMIN_TABS = ['admin', 'answers', 'analytics', 'bookclub', 'library', 'manager', 'upload', 'drive'];
const GOOGLE_CLIENT_ID = import.meta.env?.VITE_GOOGLE_CLIENT_ID || '';
const ADVISOR_FOLDER = (import.meta.env?.VITE_ADVISOR_FOLDER_NAME || 'CamTech Advisor').trim();
const THEME_IDS = THEMES.map((t) => t.id);
const readTheme = () => { try { const t = localStorage.getItem('camtech_theme'); return THEMES.some((x) => x.id === t) ? t : t === 'architecture' ? 'light' : 'dark'; } catch { return 'dark'; } };
function ThemePicker({ theme, setTheme, big = false }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const cur = THEMES.find((t) => t.id === theme) || THEMES[0];
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} title={`Theme: ${cur.name}`}
        className={big ? 'p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-amber-400 transition' : 'p-1.5 text-slate-400 hover:text-amber-400 hover:bg-slate-700/50 rounded-lg transition'}>
        <cur.Icon className={big ? 'w-5 h-5' : 'w-4 h-4'} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-56 z-50 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1.5">
          <div className="px-2.5 pt-1 pb-1.5 text-[10px] uppercase tracking-wider font-bold text-slate-500">Theme</div>
          {THEMES.map((t) => (
            <button key={t.id} role="menuitemradio" aria-checked={theme === t.id} onPointerEnter={() => warmTheme(t.id)} onFocus={() => warmTheme(t.id)} onClick={() => { setTheme(t.id); setOpen(false); }}
              className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left transition ${theme === t.id ? 'bg-amber-500/15 text-amber-400' : 'text-slate-300 hover:bg-slate-800'}`}>
              <t.Icon className="w-4 h-4 shrink-0" />
              <span className="flex-1"><span className="block text-sm font-semibold">{t.name}</span><span className="block text-[11px] text-slate-500">{t.note}</span></span>
              {theme === t.id && <Check className="w-4 h-4" />}
            </button>))}
        </div>)}
    </div>
  );
}

// The CamTech logo in the theme's colours: full colour on light themes, one-colour (white, cyan or gold) on dark ones.
function ThemedLogo({ src, ratio, className = '' }) {
  const ink = src.replace(/\.png$/, '-ink.png');   // the same logo with only its dark lines (white parts removed)
  return (
    <span className={`themed-logo relative block ${className}`} style={{ aspectRatio: ratio }} role="img" aria-label="CamTech University">
      <img src={src} alt="" className="logo-color absolute inset-0 w-full h-full object-contain" />
      <span className="logo-mono absolute inset-0" style={{ WebkitMaskImage: `url(${ink})`, maskImage: `url(${ink})` }} />
    </span>
  );
}

const Loading = () => <div className="flex-1 p-8 text-center text-slate-400 text-sm">Loading…</div>;
const Lazy = ({ children }) => <Suspense fallback={<Loading />}>{children}</Suspense>;
const PAGE_SIZE = 48;
// The last book list, kept in the browser's file storage (localStorage is too small for 7,000+ books)
const CATALOG_STORE = 'camtech-catalog-v2', CATALOG_URL = `/catalog-cache/${FOLDER_ID}`;
const saveCatalog = async (books) => {
  try { localStorage.removeItem('camtech_catalog_v1'); const c = await caches.open(CATALOG_STORE); await c.put(CATALOG_URL, new Response(JSON.stringify(packBooks(books)))); } catch { /* private window: no saved list */ }
};
const readCatalog = async () => {
  try { const c = await caches.open(CATALOG_STORE); const r = await c.match(CATALOG_URL); return r ? unpackBooks(await r.json()) : null; } catch { return null; }
};

// Must match api/portal.mjs
const MIN_READ_SECONDS = 30 * 60;
const MIN_ANSWER_CHARS = 80;

// ==========================================
// HELPERS
// ==========================================
async function api(action, body = {}) {
  const token = localStorage.getItem('camtech_token');
  const res = await fetch('/api/portal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ action, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed'); err.status = res.status;
    // session ended (password changed, signed out everywhere, or expired): go back to the sign-in page
    if (res.status === 401 && token && !['login', 'register', 'googleLogin'].includes(action)) {
      localStorage.removeItem('camtech_token');
      if (!sessionEnded) { sessionEnded = true; setTimeout(() => window.location.reload(), 1500); }
    }
    throw err;
  }
  return data;
}
let sessionEnded = false;
// days since the person last did anything (signed in, opened the site, read, or came to the Book Club); since joining if never
const quietDays = (s) => Math.floor((Date.now() - (s.lastActive || Date.parse(s.registeredAt) || 0)) / 86400000);
const timeAgo = (ts) => {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
const fmtTime = (sec = 0) => {
  const m = Math.floor(sec / 60), h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
};

function BookCover({ book, cover, className = '' }) {
  const [thumbFailed, setThumbFailed] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [tries, setTries] = useState(0);              // Google sometimes refuses pictures when many load at once: ask again, a little smaller
  const wait = useRef(0);
  useEffect(() => () => clearTimeout(wait.current), []);
  const useThumb = !!book.thumbnail && !thumbFailed;
  const src = useThumb ? (tries ? book.thumbnail.replace(/=s\d+$/, `=s${tries === 1 ? 360 : 320}`) : book.thumbnail) : (!coverFailed && cover) || null;
  return (
    <div className={`book-cover relative overflow-hidden bg-gradient-to-br ${book.coverColor} ${src ? '' : 'cover-fallback'} ${className}`} data-motif={src ? undefined : motifFor(book.category)}>
      {src ? (
        <img src={src} alt={`Cover of ${book.title}`} loading="lazy" referrerPolicy="no-referrer"
          onError={() => { if (!useThumb) setCoverFailed(true); else if (tries < 2 && /=s\d+$/.test(book.thumbnail)) { clearTimeout(wait.current); wait.current = setTimeout(() => setTries((n) => n + 1), 2000 + Math.random() * 4000); } else setThumbFailed(true); }} className="absolute inset-0 w-full h-full object-cover object-top" />
      ) : (
        <div className="absolute inset-0 p-4 flex flex-col justify-end">
          <Motif kind={motifFor(book.category)} className="cover-motif absolute top-[14%] left-1/2 -translate-x-1/2 w-[58%] max-w-[120px] text-white/35" />
          <p className="cover-cat text-[10px] text-[#fcd34d] font-bold uppercase tracking-wider">{book.category}</p>
          <h3 translate="no" className="cover-title text-[#ffffff] font-bold text-sm line-clamp-3 leading-snug relative">{book.title}</h3>
        </div>
      )}
    </div>
  );
}

export default function App() {
  // ---------- session ----------
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(!!localStorage.getItem('camtech_token'));
  const isAdmin = user?.role === 'admin';
  const [photo, setPhoto] = useState('');                    // my profile photo (small JPEG data URL)

  // ---------- auth form ----------
  const [authTab, setAuthTab] = useState('login');
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formConfirmPw, setFormConfirmPw] = useState('');
  const [formType, setFormType] = useState('student');        // student | staff
  const [formDept, setFormDept] = useState('');
  const [gCred, setGCred] = useState('');                     // Google ID token that proves the email (register)
  const gInfo = useMemo(() => (gCred ? readCredential(gCred) : { email: '', name: '' }), [gCred]);
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // ---------- server data ----------
  const [views, setViews] = useState({});
  const [newSeen, setNewSeen] = useState({});        // book id -> when the library first saw it (see addedAt)
  const [weekViews, setWeekViews] = useState({});
  const [links, setLinks] = useState([]);              // magazine links added by the library
  const [linkForm, setLinkForm] = useState(null);      // admin: link being added / edited
  const [picking, setPicking] = useState(false);         // admin: selecting books to move to another category
  const [picked, setPicked] = useState(() => new Set());
  const [moveTo, setMoveTo] = useState('');
  const [moving, setMoving] = useState(false);   // views in the last 7 days, for Trending
  const [progress, setProgress] = useState({});   // MY progress only
  const [challenge, setChallenge] = useState(null);         // today's Reading Challenge state
  const [qaOpen, setQaOpen] = useState(false);
  const [theme, setTheme] = useState(readTheme);
  const [covers, setCovers] = useState({});            // server-generated covers
  const requestedCovers = useRef(new Set());
  const [covGen, setCovGen] = useState({ running: false, done: 0, total: 0, failed: 0, current: '' });
  const covStop = useRef(false);
  const [adminQuery, setAdminQuery] = useState('');
  const [adminShow, setAdminShow] = useState(50);
  const [adminType, setAdminType] = useState('all');          // all | student | staff
  const [resetInfo, setResetInfo] = useState(null);    // { email, tempPassword }
  const [pwOpen, setPwOpen] = useState(false);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwNew2, setPwNew2] = useState('');
  const [pwError, setPwError] = useState('');
  const [adminData, setAdminData] = useState(null);
  const [adminQuiet, setAdminQuiet] = useState(0);          // 0 = everyone, else at least this many days without any activity
  const [pickedPeople, setPickedPeople] = useState([]);
  const [removing, setRemoving] = useState(false);
  const [removeMode, setRemoveMode] = useState(false);      // the tick boxes show only after "Remove accounts" is clicked
  const endRemove = () => { setRemoveMode(false); setAdminQuiet(0); setPickedPeople([]); };
  const [inspect, setInspect] = useState(null);

  // ---------- catalog ----------
  const [rawBooks, setBooks] = useState([]);                 // straight from Google Drive
  const [meta, setMeta] = useState({});                       // staff edits (title/author/category/tags/featured/required)
  const [scanInfo, setScanInfo] = useState({ errors: [], skipped: [], at: 0 });
  const [syncStamp, setSyncStamp] = useState(0);
  const [editBook, setEditBook] = useState(null);
  const [catConfig, setCatConfig] = useState({ list: DEFAULT_CATS, alias: {} });   // category buttons (editable by admins)
  const [catModal, setCatModal] = useState(false);
  const [advConfig, setAdvConfig] = useState({ list: [], alias: {}, hidden: [] });   // advisor buttons (editable by admins)
  const [advModal, setAdvModal] = useState(false);
  const [saved, setSaved] = useState([]);                     // 'Want to read' (book ids, newest first)
  const [requestOpen, setRequestOpen] = useState(null);       // null | title to start with
  const [notesOpen, setNotesOpen] = useState(false);
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1536px)').matches);      // room for the number of books in the menu
  useEffect(() => { const m = window.matchMedia('(min-width: 1536px)'), on = () => setWide(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, []);
  const [big, setBig] = useState(false);          // reader: the page fills the whole screen
  const [barOn, setBarOn] = useState(true);       // full screen: the bar shows while the mouse moves
  const [goTo, setGoTo] = useState(null);                     // jump inside the open book: { page }
  const [subjectsOpen, setSubjectsOpen] = useState(false);    // 'Your subjects' window
  const [quick, setQuick] = useState('all');                  // all | featured | required
  const [formCohort, setFormCohort] = useState('');
  const [cohortEdit, setCohortEdit] = useState('');
  const adminRef = useRef(false);
  adminRef.current = isAdmin;
  const [catalogLoading, setCatalogLoading] = useState(true);
  const firstLoad = catalogLoading && !rawBooks.length;               // spinner only when there is nothing to show yet
  const [catalogError, setCatalogError] = useState('');
  const [lastSync, setLastSync] = useState('');
  const [activeTab, setActiveTab] = useState('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [collection, setCollection] = useState('all');         // all | stem | advisor | magazine
  const [magPick, setMagPick] = useState('All');
  const [professor, setProfessor] = useState('All');
  const [viewMode, setViewMode] = useState('grid');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  // category / advisor buttons: no scrollbar; move with the arrows, the mouse wheel, a touchpad or a finger swipe
  const chipRef = useRef(null);
  const scrollChips = (dir) => chipRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  useEffect(() => {
    const el = chipRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      el.scrollLeft += e.deltaY; e.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [activeTab, catalogLoading]);

  // Drive books + staff edits = what everyone sees
  // advisor names: follow renames/merges; a removed advisor resolves to '' (book leaves the advisor list)
  const resolveAdv = (name) => { let n = name, i = 0; while (advConfig.alias[n] && i++ < 8) n = advConfig.alias[n]; return advConfig.hidden.includes(n) ? '' : n; };
  const resolveCat = (name) => { let n = name, i = 0; while (catConfig.alias[n] && i++ < 8) n = catConfig.alias[n]; return n; };
  const allBooks = useMemo(() => rawBooks.map((b) => {
    const m = meta[b.id];
    const orig = { title: b.title, author: b.author === '' ? '' : b.author, category: resolveCat(b.category) };
    const metaAdvisors = m?.advisors || [];
    const advisors = [...new Set([...(b.folderProf ? [b.folderProf] : []), ...metaAdvisors].map(resolveAdv).filter(Boolean))];
    const folderAdv = b.folderProf ? resolveAdv(b.folderProf) : '';
    if (!m) return { ...b, category: orig.category, orig, tags: [], featured: false, required: [], advisors, metaAdvisors, folderAdv, edited: false };
    return { ...b, orig, folderAdv, title: m.title || b.title, author: m.author || b.author, category: resolveCat(m.category || b.category), tags: m.tags || [], featured: !!m.featured, required: m.required || [], advisors, metaAdvisors, hidden: !!m.hidden, edited: true };
  }), [rawBooks, meta, catConfig, advConfig]);
  // Second copies hidden by an admin are not shown, except to someone who already started reading that copy
  const books = useMemo(() => allBooks.filter((b) => !b.hidden || progress[b.id]), [allBooks, progress]);
  const allCats = useMemo(() => {
    const extra = [...new Set(books.map((b) => b.category))].filter((c) => !catConfig.list.includes(c)).sort();
    return [...catConfig.list, ...extra];
  }, [books, catConfig]);
  // advisor buttons: the saved order first, then any new names from Drive (A-Z)
  const professors = useMemo(() => {
    const found = new Set(books.flatMap((b) => b.advisors || []));
    const listed = advConfig.list.filter((n) => !advConfig.hidden.includes(n));
    return [...listed, ...[...found].filter((n) => !listed.includes(n)).sort((a, b) => a.localeCompare(b))];
  }, [books, advConfig]);
  // Readers see only the buttons that have books. Names without books stay in "Edit advisors".
  const advisorsShown = useMemo(() => { const has = new Set(books.flatMap((b) => b.advisors || [])); return professors.filter((n) => has.has(n)); }, [books, professors]);
  const collCounts = useMemo(() => ({ all: books.length, stem: books.filter((b) => b.zone === 'stem').length, advisor: books.filter((b) => (b.advisors || []).length > 0).length, magazine: books.filter((b) => b.zone === 'magazine').length }), [books]);
  const majors = useMemo(() => majorStats(books, views, allCats), [books, views, allCats]);   // the 5 dashboards in the Engineering theme
  const trending = useMemo(() => {
    // STEM subjects read most in the last 7 days (falls back to all-time views until there is a week of data)
    const recent = Object.keys(weekViews).length ? weekViews : views;
    const tot = {};
    for (const b of books) if (b.zone === 'stem' && b.category && recent[b.id]) tot[b.category] = (tot[b.category] || 0) + recent[b.id];
    return Object.entries(tot).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([c]) => c);
  }, [books, views, weekViews]);
  const magazines = useMemo(() => [...new Set([...books.filter((b) => b.zone === 'magazine').map((b) => b.magazine), ...links.map((l) => l.magazine)])].filter(Boolean).sort((a, b) => a.localeCompare(b)), [books, links]);
  const knownCohorts = useMemo(() => [...new Set(books.flatMap((b) => b.required || []))].filter((c) => c !== 'ALL').sort(), [books]);
  useEffect(() => { if (selectedCategory !== 'All' && !allCats.includes(selectedCategory)) setSelectedCategory('All'); }, [allCats, selectedCategory]);
  useEffect(() => { if (professor !== 'All' && !advisorsShown.includes(professor)) setProfessor('All'); }, [advisorsShown, professor]);
  const saveAdvisors = async (config) => { const d = await api('setAdvisors', config); setAdvConfig({ list: d.config.list, alias: d.config.alias || {}, hidden: d.config.hidden || [] }); flash('Advisors saved.'); };
  const saveCategories = async (config) => { const d = await api('setCategories', config); setCatConfig(d.config); flash('Categories saved.'); };
  const saveMeta = (id, m) => setMeta((prev) => { const n = { ...prev }; if (m) n[id] = m; else delete n[id]; return n; });

  // ---------- reader + timer ----------
  const [activeBook, setActiveBook] = useState(null);
  // Full screen reading. The whole page goes full screen (not only the book), so messages and the quick check still show on top.
  const fullScreen = (on) => {
    setBig(on); setBarOn(true);
    const el = document.documentElement;
    if (on) (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => {});      // where a browser cannot do it (iPhone), the book still fills the window
    else if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {});
  };
  const reading = !!activeBook;
  useEffect(() => { if (!reading && big) fullScreen(false); }, [reading]);
  useEffect(() => {
    if (!big) return undefined;
    let t = null, x = null, y = null;
    const busy = () => !!document.querySelector('.reader-bar:hover, .reader-bar input:focus, .reader-bar select:focus, .reader-exit:hover');
    const later = () => { clearTimeout(t); t = setTimeout(() => (busy() ? later() : setBarOn(false)), 3000); };
    const show = () => { setBarOn(true); later(); };
    const move = (e) => { if (e.screenX === x && e.screenY === y) return; x = e.screenX; y = e.screenY; show(); };    // scrolling alone does not bring the bar back
    const key = (e) => { if (e.key === 'Escape') fullScreen(false); else if (e.key === 'Tab') show(); };
    const change = () => { if (!document.fullscreenElement && !document.webkitFullscreenElement) setBig(false); };    // Esc in the browser's own full screen
    later();
    window.addEventListener('pointermove', move); window.addEventListener('touchstart', show, { passive: true }); window.addEventListener('keydown', key);
    document.addEventListener('fullscreenchange', change); document.addEventListener('webkitfullscreenchange', change);
    return () => {
      clearTimeout(t);
      window.removeEventListener('pointermove', move); window.removeEventListener('touchstart', show); window.removeEventListener('keydown', key);
      document.removeEventListener('fullscreenchange', change); document.removeEventListener('webkitfullscreenchange', change);
    };
  }, [big]);
  const [startPage, setStartPage] = useState(1);
  const [livePage, setLivePage] = useState({ page: 1, total: 0 });
  const [pdfFailed, setPdfFailed] = useState(false);
  const [readerReady, setReaderReady] = useState(false);     // the first page is on screen: only then the reading timer starts
  const prevQa = useRef(null);
  const [toast, setToast] = useState('');

  // ---------- quiz ----------
  const [quizBook, setQuizBook] = useState(null);
  const [quizAnswers, setQuizAnswers] = useState([]);
  const [quizError, setQuizError] = useState('');
  const [quizBusy, setQuizBusy] = useState(false);

  const onReadResult = (bookId, d) => {
    if (typeof d.seconds === 'number') setProgress((pr) => ({ ...pr, [bookId]: { ...(pr[bookId] || {}), seconds: d.seconds } }));
    if (d.challenge) setChallenge((c) => (c ? { ...c, ...d.challenge, stats: c.stats } : d.challenge));
  };
  const changeMode = async (mode) => { try { const d = await api('setMode', { mode }); setChallenge(d.challenge); } catch (e) { flash(e.message); } };
  useEffect(() => {          // open the quick check by itself the moment a goal is reached while reading
    const q = challenge?.qaReady || null;
    if (q && !prevQa.current && activeBook) setQaOpen(true);
    prevQa.current = q;
  }, [challenge?.qaReady]);
  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 2600); };

  const loadInit = useCallback(async () => {
    const d = await api('init');
    setUser(d.user); setPhoto(d.photo || ''); setViews(d.views); setWeekViews(d.weekViews || {}); setNewSeen(d.newBooks || {}); setLinks(d.links || []); setSaved(d.saved || []); setProgress(d.progress); setChallenge(d.challenge); setMeta(d.meta || {}); setCatConfig(d.categories && d.categories.list ? d.categories : { list: DEFAULT_CATS, alias: {} });
    setAdvConfig(d.advisors && Array.isArray(d.advisors.list) ? { list: d.advisors.list, alias: d.advisors.alias || {}, hidden: d.advisors.hidden || [] } : { list: [], alias: {}, hidden: [] });
  }, []);

  useEffect(() => {
    if (!localStorage.getItem('camtech_token')) return;
    loadInit().catch((e) => { if (e.status === 401) localStorage.removeItem('camtech_token'); })
      .finally(() => setBooting(false));
  }, [loadInit]);

  // ---------- Google Drive catalog (all pages + subfolders) ----------
  // Folders are read 8 at a time. The last catalog is kept in this browser, so the library shows at once
  // after sign-in and is refreshed in the background.
  useEffect(() => {
    if (!user) return;
    readCatalog().then((kept) => { if (kept) setBooks((now) => (now.length ? now : kept)); });
  }, [user?.email]);
  const loadCatalog = useCallback(async (full) => {      // full: scan Google Drive now (Resync, or after an upload)
    setCatalogLoading(true); setCatalogError('');
    if (!DRIVE_KEY) { setCatalogError('Missing VITE_GDRIVE_API_KEY in Vercel environment variables.'); setCatalogLoading(false); return; }
    try {
      // Everyone uses the list the server made (one scan shared by everyone, renewed every 15 minutes).
      // An admin's browser also scans Drive itself every 3 hours: that records new books, removed books and problem files.
      let all, skipped = [], errors = [], scanned = 0;
      try { scanned = Number(localStorage.getItem('camtech_scan_at')) || 0; } catch { /* private window */ }
      const scan = adminRef.current && (full || Date.now() - scanned > 3 * 3600000);
      if (!scan) {
        try { const r = await fetch('/api/catalog'); const d = r.ok ? await r.json() : null; if (d && Array.isArray(d.rows) && d.rows.length) all = (adminRef.current && d.at < scanned && await readCatalog()) || unpackBooks(d.rows); } catch { /* not available: scan Drive below */ }
      }
      if (!all) ({ books: all, skipped, errors } = await crawlDrive({ driveKey: DRIVE_KEY, folderId: FOLDER_ID, advisorFolder: ADVISOR_FOLDER }));
      setBooks(all); setScanInfo({ errors, skipped, at: Date.now() });
      setLastSync(new Date().toLocaleTimeString());
      saveCatalog(all);
      if (scan) {   // admins record what the scan found (new / removed books, problem files)
        try { localStorage.setItem('camtech_scan_at', String(Date.now())); } catch { /* private window */ }
        api('syncReport', { books: all.map((b) => [b.id, b.title]), skipped: skipped.slice(0, 300), errors }).then(() => setSyncStamp(Date.now())).catch(() => {});
      }
    } catch (e) {
      setCatalogError(e.message);
      if (adminRef.current) api('syncReport', { books: [], skipped: [], errors: [e.message] }).then(() => setSyncStamp(Date.now())).catch(() => {});
    } finally { setCatalogLoading(false); }
  }, []);

  // files an admin put in the Drive bin leave the list at once
  const dropBooks = (ids) => setBooks((now) => { const gone = new Set(ids), left = now.filter((b) => !gone.has(b.id)); saveCatalog(left); try { localStorage.setItem('camtech_scan_at', String(Date.now())); } catch { /* private window */ } return left; });
  useEffect(() => { if (user) loadCatalog(); }, [user?.email, loadCatalog]);
  useEffect(() => { if (!user) return undefined; const t = setTimeout(loadBoard, 4000); return () => clearTimeout(t); }, [user?.email]);      // the leaderboard opens at once when it is clicked
  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [searchQuery, selectedCategory, collection, professor, quick]);
  const jumpTo = useRef('');      // a subject picked on the home page: kept when the collection changes to STEM
  useEffect(() => { setSelectedCategory(jumpTo.current || 'All'); jumpTo.current = ''; setProfessor('All'); setMagPick('All'); }, [collection]);
  const openSubject = (c) => { if (collection !== 'stem') jumpTo.current = c; setQuick('all'); setCollection('stem'); setSelectedCategory(c); chipRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };

  // number of finished books whose answers wait for a score: checked when an admin opens the site and every 2 minutes
  const [reviewCount, setReviewCount] = useState(0);
  const [dailyNew, setDailyNew] = useState(0);                // daily answers this admin has not seen
  const seenDaily = useCallback(() => setDailyNew(0), []);
  // file requests: news every 2 minutes for admins, and for readers who wait for an answer
  const [files, setFiles] = useState({ mine: [], list: [] });
  const [askFile, setAskFile] = useState(null);
  const onFiles = useCallback((d) => setFiles({ mine: d.mine || [], list: d.list || [] }), []);
  const dl = useDownload({ api, urlOf: async (id) => [`https://www.googleapis.com/drive/v3/files/${id}?alt=media&key=${DRIVE_KEY}`], onFiles, flash });
  const filesWaiting = isAdmin ? files.list.filter((r) => r.state === 'waiting').length : 0;
  const watchFiles = isAdmin || files.mine.some((r) => r.state === 'waiting');
  const myEmail = user?.email;
  useEffect(() => { if (!myEmail) { setFiles({ mine: [], list: [] }); setAskFile(null); return; } api('files').then(onFiles).catch(() => {}); }, [myEmail, onFiles]);
  useEffect(() => {
    if (!myEmail || !watchFiles) return undefined;
    const look = () => { if (document.visibilityState === 'visible') api('files').then(onFiles).catch(() => {}); };
    const t = setInterval(look, 120000); document.addEventListener('visibilitychange', look);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, [myEmail, watchFiles, onFiles]);
  const [reviewKey, setReviewKey] = useState(0);
  useEffect(() => {
    if (!isAdmin) { setReviewCount(0); setDailyNew(0); return undefined; }
    let last = null;
    const look = async () => {
      if (document.hidden) return;
      try { const { count, daily } = await api('reviewCount'); setDailyNew(daily || 0); if (last !== null && count > last) { flash('A reader finished a book. New answers to check.'); setReviewKey((k) => k + 1); } last = count; setReviewCount(count); } catch {}
    };
    look(); const t = setInterval(look, 120000);
    return () => clearInterval(t);
  }, [isAdmin]);
  useEffect(() => { setRemoveMode(false); setAdminQuiet(0); setPickedPeople([]); }, [activeTab]);      // opening Admin always shows the normal list
  const loadAdmin = useCallback(async () => { setAdminData(await api('admin')); }, []);
  useEffect(() => { if (isAdmin && activeTab === 'admin') loadAdmin().catch(() => {}); }, [isAdmin, activeTab, loadAdmin]);

  // ---------- reading timer: counts only while reader is open, tab visible and student confirmed ----------
  const activeId = activeBook?.id;
  const activeFinished = !!(activeId && progress[activeId]?.isFinished);

  useEffect(() => {
    THEME_IDS.forEach((id) => document.documentElement.classList.toggle(id, id === theme && id !== 'dark'));
    try { localStorage.setItem('camtech_theme', theme); } catch {}
  }, [theme]);
  // the theme is kept with the account: signing in on another device (or a shared computer) shows the person's own theme
  useEffect(() => { if (THEME_IDS.includes(user?.theme)) setTheme(user.theme); }, [user?.email]);   // eslint-disable-line react-hooks/exhaustive-deps
  const chooseTheme = (t) => { setTheme(t); api('setTheme', { theme: t }).catch(() => {}); };

  // covers made by the admin tool: only requested for books Drive has no thumbnail for
  const loadCovers = useCallback(async (ids) => {
    const need = ids.filter((id) => !requestedCovers.current.has(id));
    if (!need.length) return;
    need.forEach((id) => requestedCovers.current.add(id));
    for (let i = 0; i < need.length; i += 60) {
      try { const d = await api('covers', { ids: need.slice(i, i + 60) }); setCovers((c) => ({ ...c, ...d.covers })); } catch {}
    }
  }, []);

  const titleTriedRef = useRef(new Set());   // books already tried, so a refresh does not retry them
  const [titleSyncStatus, setTitleSyncStatus] = useState(null);
  useEffect(() => {
    if (!isAdmin || !DRIVE_KEY || !books.length) return;
    const todo = books.filter((b) => isCodeOnlyTitle(b.title) && !titleTriedRef.current.has(b.id));
    if (!todo.length) return;
    let cancelled = false;
    setTitleSyncStatus({ done: 0, total: todo.length, fixed: 0 });
    (async () => {
      let idx = 0, done = 0, fixed = 0;
      const batch = [];
      const flush = async () => {
        if (!batch.length) return;
        const chunk = batch.splice(0, batch.length);
        try {
          const res = await api('bulkSetMeta', { updates: chunk });
          if (res?.meta) setMeta((prev) => ({ ...prev, ...res.meta }));
        } catch {}
      };
      const worker = async () => {
        while (!cancelled) {
          const b = todo[idx++];
          if (!b) break;
          if (titleTriedRef.current.has(b.id)) continue;
          titleTriedRef.current.add(b.id);
          const realTitle = await Promise.race([resolveCoverTitle(b, DRIVE_KEY), new Promise((r) => setTimeout(() => r(null), 20000))]).catch(() => null);   // give up after 20 s
          if (realTitle && !isCodeOnlyTitle(realTitle)) {
            fixed++;
            batch.push({ bookId: b.id, title: realTitle });
            if (batch.length >= 10) await flush();
          }
          done++;
          if (!cancelled) setTitleSyncStatus({ done, total: todo.length, fixed });
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      await flush();
      if (!cancelled) setTitleSyncStatus(null);
    })();
    return () => { cancelled = true; setTitleSyncStatus(null); };
  }, [isAdmin, books]);

  const runCoverGen = async () => {
    covStop.current = false;
    try {
      const tools = await import('./coverTools.js');
      const { ids } = await api('coverStatus');
      const have = new Set(ids);
      const todo = books.filter((b) => !b.thumbnail && !have.has(b.id) && (b.format === 'PDF' || b.format === 'EPUB'));
      setCovGen({ running: true, done: 0, total: todo.length, failed: 0, current: '' });
      let i = 0, done = 0, failed = 0;
      const problems = [];
      const worker = async () => {
        while (!covStop.current) {
          const b = todo[i++];
          if (!b) break;
          setCovGen((g) => ({ ...g, current: b.title }));
          try {
            const url = `https://www.googleapis.com/drive/v3/files/${b.driveFileId}?alt=media&key=${DRIVE_KEY}`;
            const img = b.format === 'PDF' ? await tools.pdfCover(url) : await tools.epubCover(url);
            await api('setCover', { bookId: b.id, image: img });
            setCovers((c) => ({ ...c, [b.id]: img }));
          } catch (e) {
            failed++;
            const msg = String(e?.message || e);
            const bad = msg.startsWith('BAD_FILE');
            if (msg === 'NO_COVER' || bad) await api('setCover', { bookId: b.id, image: 'none' }).catch(() => {});
            if (bad) problems.push({ id: b.id, title: b.title, type: 'parse', reason: msg.replace(/^BAD_FILE:\s*/, '').slice(0, 150) });
          }
          done++; setCovGen((g) => ({ ...g, done, failed }));
        }
      };
      await Promise.all([worker(), worker()]);
      if (problems.length) { await api('reportIssues', { issues: problems.slice(0, 300) }).catch(() => {}); setSyncStamp(Date.now()); }
    } catch (e) { flash(e.message); }
    setCovGen((g) => ({ ...g, running: false, current: '' }));
  };

  // ---------- auth ----------
  const signedIn = async (d, msg) => {
    localStorage.setItem('camtech_token', d.token);
    await loadInit();
    flash(msg);
    setFormPassword(''); setFormConfirmPw(''); setGCred('');
  };
  const submitAuth = async (e) => {
    e.preventDefault(); setAuthError('');
    if (authTab === 'register') {
      if (!gCred) { setAuthError('First confirm your school email with Google.'); return; }
      if (formPassword.length < MIN_PASSWORD) { setAuthError(`Password must be at least ${MIN_PASSWORD} characters.`); return; }
      if (formPassword !== formConfirmPw) { setAuthError('Passwords do not match.'); return; }
    } else {
      const email = formEmail.toLowerCase().trim();
      if (!email.endsWith('@' + ALLOWED_DOMAIN)) { setAuthError(`Only @${ALLOWED_DOMAIN} emails are allowed.`); return; }
    }
    setAuthBusy(true);
    try {
      if (authTab === 'login') await signedIn(await api('login', { email: formEmail.toLowerCase().trim(), password: formPassword }), 'Welcome back!');
      else await signedIn(await api('register', { credential: gCred, name: formName, password: formPassword, type: formType, cohort: formCohort, department: formDept }), 'Account created. Welcome!');
    } catch (err) {
      setAuthError(err.message);
      if (authTab === 'register' && err.status === 401) setGCred('');      // Google token expired or refused: ask again
    }
    finally { setAuthBusy(false); }
  };
  const googleSignIn = async (credential) => {
    setAuthError(''); setAuthBusy(true);
    try {
      const d = await api('googleLogin', { credential });
      if (d.needRegister) {                       // no account yet: carry on to registration with this Google check
        setAuthTab('register'); setGCred(credential); setFormName((n) => n || d.name || '');
        setAuthError('');
      } else await signedIn(d, 'Welcome back!');
    } catch (err) { setAuthError(err.message); }
    finally { setAuthBusy(false); }
  };
  const googleRegister = (credential) => {
    const info = readCredential(credential);
    if (!info.email.endsWith('@' + ALLOWED_DOMAIN)) { setAuthError(`That Google account is ${info.email || 'not a school account'}. Use your @${ALLOWED_DOMAIN} account.`); return; }
    setAuthError(''); setGCred(credential); setFormName((n) => n || info.name);
  };
  const logout = () => {
    localStorage.removeItem('camtech_token');
    try { window.google?.accounts?.id?.disableAutoSelect(); } catch {}
    setUser(null); setPhoto(''); setAuthTab('login'); setGCred(''); setAuthError(''); setProgress({}); setAdminData(null); setInspect(null); setActiveBook(null); setActiveTab('catalog');
  };

  // ---------- reading / finishing ----------
  const openBook = async (book) => {
    const prev = progress[book.id];
    setActiveBook(book);
    setNotesOpen(false); setGoTo(null); setReaderReady(false);
    setPdfFailed(false); setStartPage(prev?.page || 1); setLivePage({ page: prev?.page || 1, total: prev?.totalPages || 0 });
    if (prev?.page > 1) flash(`Continuing from ${book.format === 'EPUB' ? 'part' : 'page'} ${prev.page}`);
    try {
      const d = await api('open', { bookId: book.id, title: book.title });   // +1 view (once per person per book per day)
      setViews((v) => ({ ...v, [book.id]: d.views }));
      setProgress((p) => ({ ...p, [book.id]: d.progress }));
    } catch {}
  };

  const toggleSave = async (book) => {
    const on = !saved.includes(book.id);
    setSaved((s) => (on ? [book.id, ...s] : s.filter((x) => x !== book.id)));
    try { setSaved((await api('save', { bookId: book.id, on })).saved); flash(on ? 'Added to Want to read.' : 'Removed from Want to read.'); }
    catch (e) { setSaved((s) => (on ? s.filter((x) => x !== book.id) : [book.id, ...s])); flash(e.message); }
  };

  const savePage = async (bookId, page, total) => {
    try {
      const d = await api('page', { bookId, page, total });
      setProgress((p) => ({ ...p, [bookId]: { ...(p[bookId] || {}), ...d.progress } }));
    } catch {}
  };

  const requestFinish = (book) => {
    const p = progress[book.id];
    if (p?.isFinished) return;
    const secs = p?.seconds || 0;
    if (secs < MIN_READ_SECONDS) {
      flash(`Read ${Math.ceil((MIN_READ_SECONDS - secs) / 60)} more minute(s) to unlock Finish (${fmtTime(secs)} / ${MIN_READ_SECONDS / 60}m).`);
      return;
    }
    setQuizBook(book); setQuizAnswers(Array(QUESTIONS.length).fill('')); setQuizError('');
  };

  const submitQuiz = async (e) => {
    e.preventDefault(); setQuizError('');
    for (let i = 0; i < quizAnswers.length; i++) {
      if (quizAnswers[i].trim().length < MIN_ANSWER_CHARS) { setQuizError(`Answer ${i + 1} needs at least ${MIN_ANSWER_CHARS} characters.`); return; }
    }
    setQuizBusy(true);
    try {
      const d = await api('finish', { bookId: quizBook.id, title: quizBook.title, answers: quizAnswers, qv: QV });
      setProgress((p) => ({ ...p, [quizBook.id]: d.progress }));
      
      setQuizBook(null); setActiveBook(null);
      flash('Book completed!');
    } catch (err) { setQuizError(err.message); }
    finally { setQuizBusy(false); }
  };

  const openStudent = async (email) => { try { const d = await api('student', { email }); setInspect(d); setCohortEdit((d.student.type === 'staff' ? d.student.department : d.student.cohort) || ''); } catch (e) { flash(e.message); } };
  const revoke = async (email, book) => {
    if (!window.confirm('Reject these answers? The book becomes unfinished and its done + quiz points are removed.')) return;
    try {
      await api('revoke', { email, bookId: book.id, title: book.title });
      setInspect(await api('student', { email })); loadAdmin(); setReviewKey((k) => k + 1);
    } catch (e) { flash(e.message); }
  };

  const saveStudentCohort = async () => {
    try {
      const d = await api('setStudentCohort', { email: inspect.student.email, cohort: cohortEdit });
      setInspect((p) => ({ ...p, student: { ...p.student, ...(p.student.type === 'staff' ? { department: d.cohort } : { cohort: d.cohort }) } })); setCohortEdit(d.cohort); loadAdmin(); flash('Saved.');
    } catch (e) { flash(e.message); }
  };
  const rateQuiz = async (email, book, v) => {
    if (v === '') return;
    try { const d = await api('rateQuiz', { email, bookId: book.id, title: book.title, score: Number(v) }); setInspect(await api('student', { email })); flash(d.why ? `Score saved, no points: ${d.why}` : `Score saved: +${d.points} points.`); setReviewKey((k) => k + 1); }
    catch (e) { flash(e.message); }
  };

  // ---------- derived ----------
  const myCohort = user?.cohort || '';
  // the person's subjects, following any category renames
  const myMajor = user?.major ? resolveCat(user.major) : '';
  const myInterests = (user?.interests || []).map(resolveCat).filter((c) => c !== myMajor);
  const mySubjects = [myMajor, ...myInterests].filter((c) => allCats.includes(c));
  const mySubjectsKey = mySubjects.join('|');
  const isRequiredForMe = (b) => (b.required || []).includes('ALL') || (!!myCohort && (b.required || []).includes(myCohort));
  // New arrivals: the 100 books added to Drive most recently
  // The date is the upload time. A file moved in from another Drive folder keeps an old date, so then the day it was first seen here counts.
  const addedAt = useMemo(() => new Map(books.filter((b) => b.added).map((b) => { const up = Date.parse(b.added.length > 10 ? `${b.added}Z` : b.added) || 0, seen = newSeen[b.id] || 0; return [b.id, seen - up > 2 * 86400000 ? seen : up]; })), [books, newSeen]);
  const byNew = (a, b) => (addedAt.get(b.id) || 0) - (addedAt.get(a.id) || 0) || (b.added || '').localeCompare(a.added || '');
  const newIds = useMemo(() => new Set(books.filter((b) => b.added && b.zone !== 'magazine').sort(byNew).slice(0, 100).map((b) => b.id)), [books, addedAt]);
  const filteredBooks = useMemo(() => {
    const words = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const popular = quick === 'popular' && collection === 'all';   // "Most popular": viewed books only, most views first
    const newest = quick === 'new' && collection === 'all';
    const rank = (b) => (newest || popular ? 0 : (b.featured ? 8 : 0) + (isRequiredForMe(b) ? 4 : 0) + (b.category === myMajor ? 2 : myInterests.includes(b.category) ? 1 : 0));
    return books.filter((b) => {
      const t = `${b.title} ${(b.tags || []).join(' ')} ${(b.advisors || []).join(' ')}`.toLowerCase();
      const inCollection = collection === 'all' || (collection === 'stem' && b.zone === 'stem') || (collection === 'advisor' && (b.advisors || []).length > 0) || (collection === 'magazine' && b.zone === 'magazine');
      return inCollection
        && (!words.length || words.every((w) => t.includes(w) || b.category.toLowerCase().includes(w)))
        && (collection !== 'stem' || selectedCategory === 'All' || b.category === selectedCategory)
        && (collection !== 'advisor' || professor === 'All' || (b.advisors || []).includes(professor))
        && (collection !== 'magazine' || magPick === 'All' || b.magazine === magPick)
        && (quick === 'all' || (quick === 'popular' && (collection !== 'all' || (views[b.id] || 0) > 0)) || (quick === 'new' && (collection !== 'all' || newIds.has(b.id))) || (quick === 'featured' && b.featured) || (quick === 'required' && isRequiredForMe(b)));
    }).map((b, i) => [b, i])
      // New arrivals: only the date counts, newest first. Otherwise pinned (featured / required) first, then the person's major, then their interests; inside each: the most viewed books, then A-Z
      .sort(([a, i], [c, j]) => (rank(c) - rank(a)) || (newest ? byNew(a, c) : 0) || ((views[c.id] || 0) - (views[a.id] || 0)) || (i - j)).map(([b]) => b);
  }, [books, views, searchQuery, collection, selectedCategory, professor, quick, myCohort, mySubjectsKey, newIds]);
  const featuredCount = books.filter((b) => b.featured).length;
  const requiredCount = books.filter(isRequiredForMe).length;
  useEffect(() => {
    if (!user) return;
    const ids = filteredBooks.slice(0, visibleCount).filter((b) => !b.thumbnail).map((b) => b.id);
    const shelf = [...Object.keys(progress), ...saved].map((id) => books.find((b) => b.id === id)).filter((b) => b && !b.thumbnail).map((b) => b.id);
    loadCovers([...ids, ...shelf]);
  }, [filteredBooks, visibleCount, progress, saved, books, user?.email, loadCovers]);
  const adminStudents = useMemo(() => {
    const q = adminQuery.trim().toLowerCase();
    return (adminData?.students || []).filter((x) => (adminType === 'all' || (x.type || 'student') === adminType)
      && (!adminQuiet || quietDays(x) >= adminQuiet)
      && (!q || x.name.toLowerCase().includes(q) || x.email.toLowerCase().includes(q) || (x.cohort || '').toLowerCase().includes(q) || (x.department || '').toLowerCase().includes(q) || (x.major || '').toLowerCase().includes(q))).sort((a, b) => (adminQuiet ? quietDays(b) - quietDays(a) : (b.lastActive || 0) - (a.lastActive || 0) || (Date.parse(b.registeredAt) || 0) - (Date.parse(a.registeredAt) || 0)));      // last active on top; when looking for quiet accounts: longest away on top
  }, [adminData, adminQuery, adminType, adminQuiet]);
  const pickedShown = adminStudents.filter((s) => pickedPeople.includes(s.email)).map((s) => s.email);      // only people you can see in the list are ever removed
  const removeAccounts = async (emails) => {
    const list = (adminData?.students || []).filter((s) => emails.includes(s.email)), pts = list.filter((s) => s.points > 0).length;
    const who = list.slice(0, 10).map((s) => `- ${s.name} (${s.email})`).join('\n') + (list.length > 10 ? `\n...and ${list.length - 10} more` : '');
    if (!list.length || !window.confirm(`Remove ${list.length === 1 ? 'this account' : `these ${list.length} accounts`}?\n\n${who}\n${pts ? `\n${list.length === 1 ? 'This person has' : `${pts} of them have`} points.` : ''}\nThey leave the leaderboard and the list. For 30 days you can bring them back, and the account also comes back if the person signs in with Google. After that, everything about them is deleted.`)) return;
    setRemoving(true);
    try {
      let n = 0; for (let i = 0; i < list.length; i += 25) n += (await api('removeUsers', { emails: list.slice(i, i + 25).map((s) => s.email) })).count;
      setInspect(null); setPickedPeople([]); setReviewKey((k) => k + 1); flash(`${n} account${n === 1 ? '' : 's'} removed. You can bring ${n === 1 ? 'it' : 'them'} back for 30 days.`);
    } catch (e) { flash(e.message); }
    setRemoving(false); loadAdmin().catch(() => {});
  };
  const adminCounts = useMemo(() => {
    const list = adminData?.students || [];
    return { student: list.filter((x) => (x.type || 'student') === 'student').length, staff: list.filter((x) => x.type === 'staff').length, unverified: list.filter((x) => !x.verified).length };
  }, [adminData]);
  const setUserType = async (type) => {
    try { await api('setUserType', { email: inspect.student.email, type }); await openStudent(inspect.student.email); loadAdmin(); flash(`Account type set to ${type}.`); }
    catch (e) { flash(e.message); }
  };
  const removeUserPhoto = async () => {
    if (!window.confirm('Remove this person\'s profile photo?')) return;
    try { await api('removeUserPhoto', { email: inspect.student.email }); await openStudent(inspect.student.email); loadAdmin(); flash('Photo removed.'); }
    catch (e) { flash(e.message); }
  };
  const doResetPassword = async (email) => {
    if (!window.confirm(`Create a new temporary password for ${email}? Their old password will stop working.`)) return;
    try { const d = await api('resetPassword', { email }); setResetInfo({ email, tempPassword: d.tempPassword }); }
    catch (e) { flash(e.message); }
  };
  const mustChange = !!user?.mustChange;
  const submitPw = async (e) => {
    e.preventDefault(); setPwError('');
    if (pwNew.length < MIN_PASSWORD) { setPwError(`New password must be at least ${MIN_PASSWORD} characters.`); return; }
    if (pwNew !== pwNew2) { setPwError('Passwords do not match.'); return; }
    try {
      const d = await api('changePassword', { currentPassword: pwCurrent, newPassword: pwNew });
      if (d.token) localStorage.setItem('camtech_token', d.token);      // other devices are signed out, this one stays in
      setUser(d.user); setPwOpen(false); setPwCurrent(''); setPwNew(''); setPwNew2('');
      flash('Password changed. Other devices were signed out.');
    } catch (err) { setPwError(err.message); }
  };

  // ==========================================
  // LOGIN / REGISTER
  // ==========================================
  if (booting) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm"><RefreshCw className="w-4 h-4 animate-spin mr-2 text-amber-400" /> Loading...</div>;
  if (!user) {
    const inputCls = 'w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500';
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 pt-20 sm:pt-4 relative">
        <div className="absolute top-4 right-4"><ThemePicker theme={theme} setTheme={setTheme} big /></div>
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-6 shadow-2xl">
          <div className="text-center space-y-2">
            <ThemedLogo src="/logo-lockup.png" ratio="784 / 174" className="mx-auto w-64 max-w-full" />
            <h1 className="text-2xl font-extrabold font-serif pt-2">Digital Library</h1>
            <p className="text-xs text-slate-400">For CamTech students and staff · @{ALLOWED_DOMAIN}</p>
          </div>
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
            {['login', 'register'].map((t) => (
              <button key={t} onClick={() => { setAuthTab(t); setAuthError(''); }}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition ${authTab === t ? 'bg-amber-500 text-[#020617]' : 'text-slate-400 hover:text-slate-100'}`}>
                {t === 'login' ? 'Sign In' : 'Register'}
              </button>
            ))}
          </div>
          {authTab === 'login' ? (
            <div className="space-y-4">
              <GoogleButton clientId={GOOGLE_CLIENT_ID} onCredential={googleSignIn} text="signin_with" theme={theme === 'light' ? 'outline' : theme === 'engineer' ? 'filled_blue' : 'filled_black'} />
              <div className="flex items-center gap-3 text-[11px] text-slate-500"><div className="flex-1 h-px bg-slate-800" />or with your portal password<div className="flex-1 h-px bg-slate-800" /></div>
              <form onSubmit={submitAuth} className="space-y-4">
                <input className={inputCls} type="email" required autoComplete="username" placeholder={`name@${ALLOWED_DOMAIN}`} value={formEmail} onChange={(e) => setFormEmail(e.target.value)} />
                <input className={inputCls} type="password" required autoComplete="current-password" placeholder="Password" value={formPassword} onChange={(e) => setFormPassword(e.target.value)} />
                {authError && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {authError}</div>}
                <button disabled={authBusy} type="submit" className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#020617] font-bold text-sm transition">{authBusy ? 'Please wait...' : 'Sign In'}</button>
                <p className="text-[11px] text-slate-500 text-center">Forgot your password? Use "Sign in with Google" above.</p>
              </form>
            </div>
          ) : !gCred ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 space-y-1">
                <div className="font-bold text-slate-100 flex items-center gap-1.5"><Shield className="w-4 h-4 text-amber-400" /> Step 1: confirm your school email</div>
                <p className="text-slate-400">Sign in with your @{ALLOWED_DOMAIN} Google account. This proves the email is yours, so nobody else can register with it.</p>
              </div>
              <GoogleButton clientId={GOOGLE_CLIENT_ID} onCredential={googleRegister} text="signup_with" theme={theme === 'light' ? 'outline' : theme === 'engineer' ? 'filled_blue' : 'filled_black'} />
              {authError && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {authError}</div>}
            </div>
          ) : (
            <form onSubmit={submitAuth} className="space-y-4">
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-slate-300 min-w-0">Email confirmed: <b className="text-slate-100 break-all">{gInfo.email}</b></span>
                <button type="button" onClick={() => setGCred('')} className="ml-auto text-slate-400 hover:text-amber-400 underline shrink-0">Change</button>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-1.5">I am a</div>
                <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
                  {[['student', 'Student', GraduationCap], ['staff', 'Staff member', Briefcase]].map(([id, label, Icon]) => (
                    <button type="button" key={id} onClick={() => setFormType(id)} className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${formType === id ? 'bg-amber-500 text-[#020617]' : 'text-slate-400 hover:text-slate-100'}`}><Icon className="w-4 h-4" /> {label}</button>
                  ))}
                </div>
              </div>
              <input className={inputCls} required placeholder="Full name" value={formName} onChange={(e) => setFormName(e.target.value)} />
              {formType === 'student'
                ? <input className={inputCls} placeholder="Class / cohort (optional, e.g. CS-Y1)" value={formCohort} onChange={(e) => setFormCohort(e.target.value)} />
                : <input className={inputCls} placeholder="Department or office (optional, e.g. Library)" value={formDept} onChange={(e) => setFormDept(e.target.value)} />}
              <input className={inputCls} type="password" required autoComplete="new-password" placeholder={`Choose a password (${MIN_PASSWORD}+ characters)`} value={formPassword} onChange={(e) => setFormPassword(e.target.value)} />
              <input className={inputCls} type="password" required autoComplete="new-password" placeholder="Confirm password" value={formConfirmPw} onChange={(e) => setFormConfirmPw(e.target.value)} />
              {authError && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {authError}</div>}
              <button disabled={authBusy} type="submit" className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#020617] font-bold text-sm transition">{authBusy ? 'Please wait...' : 'Create Account'}</button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ==========================================
  // MAIN APP
  // ==========================================
  const navBtn = (id, label, Icon, accent = 'bg-blue-600 shadow-blue-600/30') => (
    <button key={id} onClick={() => setActiveTab(id)}
      className={`flex items-center gap-2 px-4 xl:px-2.5 2xl:px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${activeTab === id ? `${accent} text-white shadow-md` : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}>
      <Icon className="w-4 h-4" /> {label}
    </button>
  );
  const inAdmin = ADMIN_TABS.includes(activeTab), answersNew = reviewCount + dailyNew, todo = answersNew + filesWaiting, what = `${reviewCount} finished books to check, ${dailyNew} new daily answers, ${filesWaiting} file requests`;
  const adminNavBtn = (label) => (
    <button key="adm" onClick={() => setActiveTab(inAdmin ? activeTab : 'admin')}
      className={`flex items-center gap-2 px-4 xl:px-2.5 2xl:px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${inAdmin ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'}`}>
      <Shield className="w-4 h-4" /> {label}{todo > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold inline-flex items-center justify-center ring-1 ring-white/40" title={what}>{todo > 99 ? '99+' : todo}</span>}
    </button>
  );
  const AdminNav = () => (
    <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-4">
      {[['admin', 'Dashboard', Shield], ['answers', 'Answers', ClipboardCheck], ['analytics', 'Analytics', BarChart3], ['bookclub', 'Book Club', Users], ['library', 'Library Books', Library], ['manager', 'Catalog Manager', Pencil], ['upload', 'Upload Books', UploadCloud], ['drive', 'Drive Sync', HardDrive]].map(([id, label, Icon]) => (
        <button key={id} onClick={() => setActiveTab(id)} className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition ${activeTab === id ? 'bg-amber-500 text-[#020617]' : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'}`}><Icon className="w-4 h-4" />{label}{(id === 'admin' ? filesWaiting : id === 'answers' ? answersNew : 0) > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold inline-flex items-center justify-center" title={what}>{Math.min(99, id === 'admin' ? filesWaiting : answersNew)}</span>}</button>
      ))}
    </div>
  );
  const myEntries = Object.entries(progress);

  // reading status line used on cards / shelf
  const ReadStatus = ({ p, unit = 'Page' }) => {
    if (!p) return null;
    const secs = p.seconds || 0;
    const pageLine = p.page && p.totalPages ? <div className="text-[11px] text-slate-400 font-mono">{unit} {p.page} / {p.totalPages} ({Math.round((p.page / p.totalPages) * 100)}%)</div> : null;
    if (p.isFinished) return <div className="mt-2 text-[11px] text-emerald-400 font-semibold flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5" /> Completed • {fmtTime(secs)} read</div>;
    const ready = secs >= MIN_READ_SECONDS;
    return (
      <div className="mt-2 space-y-1">
        {pageLine}
        <div className="flex justify-between text-[11px]"><span className="text-slate-400 flex items-center gap-1"><Timer className="w-3 h-3" />{fmtTime(secs)} read</span><span className={ready ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>{ready ? 'Ready to finish' : `${MIN_READ_SECONDS / 60}m to unlock`}</span></div>
        <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden"><div className={`h-full ${ready ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${Math.min(100, (secs / MIN_READ_SECONDS) * 100)}%` }} /></div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans flex flex-col selection:bg-amber-500 selection:text-[#020617]">

      <header className="sticky top-0 z-30 bg-slate-900/90 backdrop-blur-md border-b border-slate-800 shadow-xl">
        <div className="max-w-7xl 2xl:max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 cursor-pointer shrink-0" onClick={() => setActiveTab('catalog')}>
            <div className="logo-tile w-12 h-12 flex items-center justify-center p-1.5 shrink-0"><ThemedLogo src="/logo-seal.png" ratio="1 / 1" className="w-full" /></div>
            <div>
              <div className="flex items-center gap-2"><span className="font-extrabold text-xl tracking-wider text-slate-100 font-serif">CamTech</span><span className="hidden sm:inline text-xs bg-amber-500/20 text-amber-300 font-semibold px-2 py-0.5 rounded-md border border-amber-500/30">Digital Library</span></div>
              <p className="text-[11px] 2xl:text-xs leading-tight mt-0.5 text-slate-400 whitespace-nowrap hidden sm:block">Cambodia University of Technology and Science</p>
            </div>
          </div>
          <nav className="hidden xl:flex items-center gap-1 bg-slate-950/60 p-1.5 rounded-xl border border-slate-800/80">
            {navBtn('catalog', wide ? `Catalog (${books.length})` : 'Catalog', Grid)}
            {navBtn('bookshelf', 'My Bookshelf', BookMarked)}
            {navBtn('leaderboard', challengeOn() ? 'Reading Challenge' : 'Leaderboard', Trophy)}
            {navBtn('profile', 'Profile', UserCircle)}
            {isAdmin && adminNavBtn('Admin')}
          </nav>
          <div className="flex items-center gap-2 bg-slate-800/60 pl-1.5 pr-1.5 py-1.5 rounded-xl border border-slate-700/60 shrink-0">
            <button onClick={() => setActiveTab('profile')} title={`My profile: ${user.email}`} className="flex items-center gap-2.5 text-left">
              <Avatar name={user.name} photo={photo} size={34} />
              <div className="hidden 2xl:flex items-center gap-1.5 text-xs font-semibold text-slate-200"><span className="max-w-[110px] truncate">{user.name}</span>{!user.verified && <AlertCircle className="w-3.5 h-3.5 text-rose-400" title="Email not confirmed" />}</div>
            </button>
            <button onClick={() => { setActiveTab('help'); window.scrollTo(0, 0); }} className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-slate-700/50 rounded-lg transition" title="Help" aria-label="Help"><HelpCircle className="w-4 h-4" /></button>
            <ThemePicker theme={theme} setTheme={chooseTheme} />
            <button onClick={() => { setPwOpen(true); setPwError(''); }} className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-slate-700/50 rounded-lg transition" title="Change password"><KeyRound className="w-4 h-4" /></button>
            <button onClick={logout} className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-700/50 rounded-lg transition" title="Sign out"><LogOut className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="xl:hidden flex gap-1 overflow-x-auto px-3 pb-3">
          {navBtn('catalog', 'Catalog', Grid)}{navBtn('bookshelf', 'Bookshelf', BookMarked)}{navBtn('leaderboard', challengeOn() ? 'Reading Challenge' : 'Leaderboard', Trophy)}{navBtn('profile', 'Profile', UserCircle)}
          {isAdmin && adminNavBtn('Admin')}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {!user.verified && activeTab !== 'profile' && (
          <div className="mb-6 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-slate-300 flex flex-wrap items-center gap-3">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="flex-1 min-w-[200px]">Please confirm that <b>{user.email}</b> is your email. It takes one click with Google and protects your account.</span>
            <button onClick={() => setActiveTab('profile')} className="px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold">Confirm now</button>
          </div>
        )}

        {activeTab === 'catalog' && !isAdmin && <MyFiles files={files} dl={dl} />}

        {/* ================= CATALOG ================= */}
        {activeTab === 'catalog' && (
          <div className="space-y-8">
            <div>
            <div className="relative overflow-hidden rounded-3xl hero-bg border border-slate-800 p-6 sm:p-10 pb-20 sm:pb-24 shadow-2xl">
              <div className="hero-art" aria-hidden="true">{theme === 'khmer' && <KhmerLife />}</div>
              <div className="hero-photo" aria-hidden="true" />
              {theme === 'engineer' && <HeroScene stats={majors} onPick={openSubject} />}
              <div className="max-w-2xl space-y-4 relative">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs font-semibold"><BookOpen className="w-3.5 h-3.5" /> CamTech Digital Library</div>
                <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-100 tracking-tight font-serif leading-tight">Read a little every day</h1>
                {titleSyncStatus && (
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-mono">
                    Resolving number-only titles: {titleSyncStatus.done}/{titleSyncStatus.total} ({titleSyncStatus.fixed} fixed)
                  </div>
                )}
                <p className="text-slate-300 text-sm sm:text-lg">Find textbooks, magazines and books recommended by CamTech advisors. Finish a book, answer a few questions, and earn points.</p>
                <ThemeBanners categories={allCats} selected={collection === 'stem' ? selectedCategory : ''} onPick={openSubject} />
                <form onSubmit={(e) => { e.preventDefault(); chipRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}
                  className="hero-search flex items-center bg-slate-900 border border-slate-700 rounded-2xl shadow-lg p-1.5 gap-1">
                  <Search className="w-5 h-5 ml-3 text-slate-400 shrink-0" />
                  <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search by book title..."
                    className="flex-1 min-w-0 px-2 py-2.5 bg-transparent text-slate-100 placeholder-slate-400 focus:outline-none text-sm" />
                  {searchQuery && <button type="button" onClick={() => setSearchQuery('')} className="p-1 text-slate-400 hover:text-slate-100"><X className="w-4 h-4" /></button>}
                  <select value={collection} onChange={(e) => setCollection(e.target.value)} aria-label="Collection" className="bg-transparent border-l border-slate-700 pl-3 pr-1 py-2 text-slate-300 text-xs sm:text-sm font-semibold focus:outline-none max-w-[38%]">
                    <option value="all">All Categories</option><option value="stem">STEM Resources</option><option value="advisor">CamTech Advisor</option><option value="magazine">Magazines</option>
                  </select>
                  <button type="submit" aria-label="Search" className="shrink-0 px-4 sm:px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white"><Search className="w-5 h-5" /></button>
                </form>
                {trending.length > 0 && (
                  <div className="text-xs sm:text-sm text-slate-300 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    <span className="font-bold text-blue-400">Trending:</span>
                    {trending.map((c, i) => <span key={c} className="flex items-center gap-1.5">{i > 0 && <span className="text-slate-500">•</span>}<button onClick={() => openSubject(c)} className="hover:text-amber-400 hover:underline">{c}</button></span>)}
                  </div>
                )}
              </div>
            </div>
            <div className="relative -mt-12 sm:-mt-14 px-3 sm:px-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[
                ['all', 'Total books', collCounts.all, BookOpen, 'bg-blue-600'],
                ['stem', 'STEM resources', collCounts.stem, Sparkles, 'bg-violet-500'],
                ['magazine', 'Magazines', collCounts.magazine, Newspaper, 'bg-emerald-500'],
                ['advisor', 'CamTech Advisor', collCounts.advisor, GraduationCap, 'bg-orange-500'],
                [null, 'Categories', allCats.length, Grid, 'bg-teal-500'],
              ].map(([key, label, n, Icon, tone]) => (
                <button key={label} onClick={() => { if (key) { setCollection(key); setSelectedCategory('All'); } chipRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}
                  className={`stat-card has-snow ${key === null ? 'hidden lg:flex' : 'flex'} items-center gap-3 p-3 sm:p-4 rounded-2xl bg-slate-900 border text-left shadow-xl transition hover:-translate-y-0.5 ${key && collection === key ? 'border-amber-500' : 'border-slate-800'}`}>
                  <BoxSnow /><span className={`stat-icon ${tone} w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center text-white shrink-0`}><Icon className="w-5 h-5" /></span>
                  <span className="min-w-0"><span className="block text-lg sm:text-2xl font-extrabold text-slate-100 leading-none">{n.toLocaleString()}{key === 'all' && catalogLoading ? '+' : ''}</span><span className="block mt-1 text-[10px] sm:text-xs font-semibold uppercase tracking-wide text-slate-400 truncate">{label}</span></span>
                </button>
              ))}
            </div>
            <p className="px-4 sm:px-8 mt-2 text-[11px] text-slate-500">Some CamTech Advisor picks are also STEM books, so the cards add up to more than Total books.</p>
            </div>

            {!isAdmin && <StartGuide user={user} challenge={challenge} opened={Object.keys(progress).length > 0} onHelp={() => { setActiveTab('help'); window.scrollTo(0, 0); }} onQa={() => setQaOpen(true)}
              onBrowse={() => chipRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              onContinue={() => { const last = Object.entries(progress).sort((a, b) => String(b[1].lastRead || '').localeCompare(String(a[1].lastRead || '')))[0], b = last && books.find((x) => x.id === last[0]); if (b) openBook(b); }} />}
            <ReadingChallenge onLeaderboard={() => { setActiveTab('leaderboard'); window.scrollTo(0, 0); }} />
            <NextClub api={api} />
            <ChallengePanel challenge={challenge} books={books} onMode={changeMode} onOpenQa={() => setQaOpen(true)} />

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
              <div className="flex items-center gap-1.5 w-full sm:w-auto min-w-0 sm:flex-1">
                <button onClick={() => scrollChips(-1)} aria-label="Scroll left" className="hidden sm:flex shrink-0 p-1.5 rounded-full bg-slate-900 border border-slate-800 text-slate-400 hover:text-amber-400 hover:border-amber-500/50 transition"><ChevronLeft className="w-4 h-4" /></button>
                <div ref={chipRef} className="chip-scroll flex items-center gap-2 overflow-x-auto min-w-0 flex-1">
                {featuredCount > 0 && <button onClick={() => setQuick(quick === 'featured' ? 'all' : 'featured')} className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all ${quick === 'featured' ? 'bg-amber-500 text-[#020617]' : 'bg-slate-900 border border-amber-500/40 text-amber-400 hover:bg-slate-800'}`}><Star className="w-3.5 h-3.5" /> Featured ({featuredCount})</button>}
                {requiredCount > 0 && <button onClick={() => setQuick(quick === 'required' ? 'all' : 'required')} className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all ${quick === 'required' ? 'bg-blue-600 text-white' : 'bg-slate-900 border border-blue-500/40 text-blue-400 hover:bg-slate-800'}`}><GraduationCap className="w-3.5 h-3.5" /> {isAdmin ? 'Required reading' : 'Required for me'} ({requiredCount})</button>}
                {(collection === 'advisor' ? ['All', ...advisorsShown] : collection === 'magazine' ? ['All', ...magazines] : collection === 'stem' ? ['All', ...allCats] : ['All']).map((cat) => {
                  const active = collection === 'advisor' ? professor === cat : collection === 'magazine' ? magPick === cat : selectedCategory === cat && !(collection === 'all' && ['popular', 'new'].includes(quick));
                  return (
                    <button key={cat} onClick={() => (collection === 'advisor' ? setProfessor(cat) : collection === 'magazine' ? setMagPick(cat) : (setSelectedCategory(cat), ['popular', 'new'].includes(quick) && setQuick('all')))}
                      data-major={collection === 'stem' && cat !== 'All' ? motifFor(cat) : undefined}
                      className={`chip px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${active ? 'on bg-amber-500 text-[#020617] shadow-md shadow-amber-500/20' : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-100 hover:bg-slate-800'}`}>{cat}</button>
                  );
                })}
                {collection === 'all' && <button onClick={() => setQuick(quick === 'new' ? 'all' : 'new')} className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all ${quick === 'new' ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20' : 'bg-slate-900 border border-emerald-500/40 text-emerald-400 hover:bg-slate-800'}`}><Sparkles className="w-3.5 h-3.5" /> New arrivals</button>}
                {collection === 'all' && <button onClick={() => setQuick(quick === 'popular' ? 'all' : 'popular')} className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-all ${quick === 'popular' ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20' : 'bg-slate-900 border border-rose-500/40 text-rose-400 hover:bg-slate-800'}`}><Flame className="w-3.5 h-3.5" /> Most popular</button>}
                {isAdmin && collection === 'advisor' && <button onClick={() => setAdvModal(true)} title="Add, rename, reorder or remove advisors" className="px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 border border-dashed border-amber-500/50 text-amber-400 hover:bg-amber-500/10"><Pencil className="w-3.5 h-3.5" /> Edit advisors</button>}
                {isAdmin && collection === 'stem' && <button onClick={() => { setPicking(!picking); setPicked(new Set()); }} title="Tick books, then move them all to one category" className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 border border-dashed ${picking ? 'bg-amber-500 text-[#020617] border-amber-500' : 'border-amber-500/50 text-amber-400 hover:bg-amber-500/10'}`}><CheckSquare className="w-3.5 h-3.5" /> {picking ? 'Done sorting' : 'Sort books'}</button>}
                {isAdmin && collection === 'stem' && <button onClick={() => setCatModal(true)} title="Add, rename or remove categories" className="px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 border border-dashed border-amber-500/50 text-amber-400 hover:bg-amber-500/10"><Pencil className="w-3.5 h-3.5" /> Edit categories</button>}
                </div>
                <button onClick={() => scrollChips(1)} aria-label="Scroll right" className="hidden sm:flex shrink-0 p-1.5 rounded-full bg-slate-900 border border-slate-800 text-slate-400 hover:text-amber-400 hover:border-amber-500/50 transition"><ChevronRight className="w-4 h-4" /></button>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <button onClick={() => setRequestOpen('')} className="text-xs font-semibold text-amber-400 hover:underline whitespace-nowrap">Request a book</button>
                <span className="text-xs text-slate-400">Showing <strong className="text-slate-100">{filteredBooks.length}</strong> books</span>
                <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                  <button onClick={() => setViewMode('grid')} className={`p-1.5 rounded-md ${viewMode === 'grid' ? 'bg-slate-800 text-amber-400' : 'text-slate-500'}`}><Grid className="w-4 h-4" /></button>
                  <button onClick={() => setViewMode('table')} className={`p-1.5 rounded-md ${viewMode === 'table' ? 'bg-slate-800 text-amber-400' : 'text-slate-500'}`}><List className="w-4 h-4" /></button>
                </div>
              </div>
            </div>

            {catalogLoading && rawBooks.length > 0 && <div className="text-[11px] text-slate-400 flex items-center gap-1.5"><RefreshCw className="w-3 h-3 animate-spin text-amber-400" /> Checking Google Drive for new books…</div>}
            {firstLoad && <div className="p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2"><RefreshCw className="w-4 h-4 animate-spin text-amber-400" /> Loading library...</div>}
            {catalogError && <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm flex items-center justify-between"><span>Library could not load: {catalogError}</span><button onClick={loadCatalog} className="underline font-bold">Retry</button></div>}

            {!firstLoad && quick === 'all' && (collection === 'all' || (collection === 'stem' && selectedCategory === 'All')) && (
              <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                {mySubjects.length > 0
                  ? <span>Showing first: <b className="text-slate-200">{mySubjects.join(', ')}</b></span>
                  : <span>See books for your subjects first.</span>}
                <button onClick={() => setSubjectsOpen(true)} className="font-semibold text-amber-400 hover:underline">{mySubjects.length > 0 ? 'Change' : 'Choose subjects'}</button>
              </div>
            )}

            {picking && isAdmin && collection === 'stem' && (
              <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-slate-900 border border-amber-500/50 shadow-xl text-sm">
                <b className="text-amber-400">{picked.size} selected</b>
                <button onClick={() => setPicked(new Set([...picked, ...filteredBooks.slice(0, visibleCount).map((b) => b.id)]))} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs">Select all shown ({Math.min(visibleCount, filteredBooks.length)})</button>
                <button onClick={() => setPicked(new Set())} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs">Clear</button>
                <span className="text-slate-400 text-xs ml-auto">Move to</span>
                <select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs">
                  <option value="">Choose category…</option>{allCats.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <button disabled={!picked.size || !moveTo || moving} onClick={async () => {
                  setMoving(true);
                  try {
                    const ids = [...picked]; let all = {};
                    for (let i = 0; i < ids.length; i += 100) {
                      const d = await api('bulkSetMeta', { updates: ids.slice(i, i + 100).map((bookId) => ({ bookId, category: moveTo })) });
                      all = { ...all, ...(d.meta || {}) };
                    }
                    setMeta((prev) => ({ ...prev, ...all }));
                    flash(`Moved ${ids.length} book(s) to ${moveTo}.`); setPicked(new Set());
                  } catch (e) { flash(e.message); }
                  setMoving(false);
                }} className="px-4 py-1.5 rounded-lg bg-amber-500 disabled:opacity-40 text-[#020617] text-xs font-bold">{moving ? 'Moving…' : 'Move'}</button>
              </div>
            )}

            {collection === 'magazine' && !firstLoad && (() => {
              const words = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
              const shown = links.filter((l) => (magPick === 'All' || l.magazine === magPick) && words.every((w) => `${l.title} ${l.note} ${l.magazine}`.toLowerCase().includes(w)))
                .sort((a, b) => b.at - a.at);
              const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
              const saveLink = async () => {
                try { const d = await api('linkSave', linkForm); setLinks((ls) => [d.link, ...ls.filter((x) => x.id !== d.link.id)]); setLinkForm(null); flash('Link saved.'); }
                catch (e) { flash(e.message); }
              };
              if (!shown.length && !isAdmin) return null;
              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2"><ExternalLink className="w-4 h-4 text-blue-400" /> Online articles &amp; links <span className="text-slate-500 font-normal">({shown.length})</span></h3>
                    {isAdmin && !linkForm && <button onClick={() => setLinkForm({ title: '', url: '', magazine: magPick !== 'All' ? magPick : (magazines[0] || ''), note: '' })} className="px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-dashed border-amber-500/50 text-amber-400 hover:bg-amber-500/10"><Plus className="w-3.5 h-3.5" /> Add link</button>}
                  </div>
                  {linkForm && (
                    <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-4 grid sm:grid-cols-2 gap-3 text-sm">
                      <input value={linkForm.title} maxLength={160} onChange={(e) => setLinkForm({ ...linkForm, title: e.target.value })} placeholder="Title, e.g. The race to build AI chips" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 sm:col-span-2" />
                      <input value={linkForm.url} maxLength={1000} onChange={(e) => setLinkForm({ ...linkForm, url: e.target.value })} placeholder="Web address, e.g. https://www.technologyreview.com/..." className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 sm:col-span-2" />
                      <input list="magNames" value={linkForm.magazine} maxLength={60} onChange={(e) => setLinkForm({ ...linkForm, magazine: e.target.value })} placeholder="Magazine, e.g. MIT Technology Review" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100" />
                      <datalist id="magNames">{magazines.map((m) => <option key={m} value={m} />)}</datalist>
                      <input value={linkForm.note} maxLength={300} onChange={(e) => setLinkForm({ ...linkForm, note: e.target.value })} placeholder="Short note (optional)" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100" />
                      <div className="sm:col-span-2 flex gap-2 justify-end">
                        <button onClick={() => setLinkForm(null)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold">Cancel</button>
                        <button onClick={saveLink} className="px-4 py-2 rounded-xl bg-amber-500 text-[#020617] text-xs font-bold">Save link</button>
                      </div>
                    </div>
                  )}
                  {shown.length > 0 && (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {shown.map((l) => (
                        <div key={l.id} className="group relative bg-slate-900 border border-slate-800 hover:border-blue-500/60 rounded-2xl p-4 transition">
                          <a href={l.url} target="_blank" rel="noopener noreferrer" className="block space-y-1.5">
                            <div className="flex items-center gap-2 text-[11px] font-semibold text-blue-400 uppercase tracking-wide"><ExternalLink className="w-3.5 h-3.5" /> {l.magazine}</div>
                            <div translate="no" className="font-bold text-slate-100 leading-snug group-hover:text-blue-300">{l.title}</div>
                            {l.note && <div className="text-xs text-slate-400 line-clamp-2">{l.note}</div>}
                            <div className="text-[11px] text-slate-500">{host(l.url)} · opens in a new tab</div>
                          </a>
                          {isAdmin && <div className="absolute top-3 right-3 flex gap-1">
                            <button onClick={() => setLinkForm({ id: l.id, title: l.title, url: l.url, magazine: l.magazine, note: l.note || '' })} title="Edit link" className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-amber-400"><Pencil className="w-3.5 h-3.5" /></button>
                            <button onClick={async () => { if (!window.confirm(`Delete the link "${l.title}"?`)) return; try { await api('linkDelete', { id: l.id }); setLinks((ls) => ls.filter((x) => x.id !== l.id)); flash('Link deleted.'); } catch (e) { flash(e.message); } }} title="Delete link" className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-rose-400"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>}
                        </div>
                      ))}
                    </div>
                  )}
                  {shown.length > 0 && <div className="text-xs font-semibold text-slate-400 pt-2">Magazine files</div>}
                </div>
              );
            })()}

            {!firstLoad && viewMode === 'grid' && (
              <div className="book-grid grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                {filteredBooks.slice(0, visibleCount).map((book) => {
                  const p = progress[book.id];
                  return (
                    <div key={book.id} data-major={motifFor(book.category)} className="group has-snow bg-slate-900 rounded-2xl border border-slate-800 hover:border-slate-700 p-3 flex flex-col transition-all duration-300 hover:shadow-xl hover:-translate-y-1"><BoxSnow />{theme === 'engineer' && <SittingBot kind={motifFor(book.category)} />}{theme === 'khmer' && <KbachShine />}{theme === 'halloween' && <HalloweenGuest kind={motifFor(book.category)} />}
                      <div className="relative">
                        <BookCover book={book} cover={covers[book.id]} className="w-full aspect-[3/4] rounded-xl shadow-inner" />
                        <button onClick={() => openBook(book)} tabIndex={-1} title={`Read ${book.title}`} aria-label={`Read ${book.title}`} className="absolute inset-0 rounded-xl cursor-pointer" />
                        {picking && collection === 'stem' && <button aria-label="Select book" onClick={() => setPicked((s) => { const n = new Set(s); if (n.has(book.id)) n.delete(book.id); else n.add(book.id); return n; })}
                          className={`absolute inset-0 z-10 rounded-xl flex items-end justify-end p-2 ${picked.has(book.id) ? 'ring-4 ring-amber-500 bg-amber-500/20' : 'bg-black/10 hover:bg-black/20'}`}>
                          <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold ${picked.has(book.id) ? 'bg-amber-500 text-[#020617]' : 'bg-white/90 text-slate-500'}`}>{picked.has(book.id) ? '✓' : ''}</span></button>}
                        <span className={`pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase backdrop-blur-sm ${book.format === 'PDF' ? 'bg-rose-500/80 text-white' : 'bg-emerald-500/80 text-white'}`}>{book.format}</span>
                        <span className="pointer-events-none absolute top-2 right-2 flex items-center gap-1 bg-black/60 backdrop-blur-sm text-white text-[11px] font-mono px-2 py-0.5 rounded-full"><Eye className="w-3 h-3 text-blue-300" />{views[book.id] || 0}</span>
                        {isAdmin && <button onClick={() => setEditBook(book)} title="Edit book details" className="absolute top-9 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-amber-500 hover:text-[#020617] transition"><Pencil className="w-3 h-3" /></button>}
                        {isAdmin && <a href={driveLink(book.driveFileId)} target="_blank" rel="noreferrer" title="Open in Google Drive" aria-label="Open in Google Drive" className="absolute top-[4.25rem] right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-amber-500 hover:text-[#020617] transition"><ExternalLink className="w-3 h-3" /></a>}
                        <div className="pointer-events-none absolute top-9 left-2 flex flex-col gap-1 items-start max-w-[70%]">
                          {book.featured && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-[#020617] flex items-center gap-1"><Star className="w-3 h-3" /> Featured</span>}
                          {(isAdmin ? (book.required || []).length > 0 : isRequiredForMe(book)) && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white flex items-center gap-1 truncate max-w-full"><GraduationCap className="w-3 h-3 shrink-0" /> {isAdmin ? `Required: ${book.required.join(', ')}` : 'Required'}</span>}
                        </div>
                        {p?.isFinished && <span className="pointer-events-none absolute bottom-2 right-2 bg-emerald-500 text-[#020617] p-1 rounded-full shadow-lg"><CheckCircle className="w-4 h-4" /></span>}
                      </div>
                      <div className="mt-3 flex-1 space-y-1">
                        <h4 translate="no" className="font-bold text-slate-100 text-sm line-clamp-2 group-hover:text-amber-400 transition-colors">{book.title}</h4>
                        <p className="text-xs text-slate-400 line-clamp-1">{book.author}</p>
                        {book.advisors.length > 0 && <p className="text-[11px] text-amber-400 line-clamp-1" title={book.advisors.join(', ')}>Recommended by {book.advisors.join(', ')}</p>}
                        <p className="text-[11px] text-slate-500"><span className="book-cat" data-major={motifFor(book.category)}>{book.category}</span>{book.fileSize ? ` • ${book.fileSize}` : ''}</p>
                        {quick === 'new' && collection === 'all' && addedAt.has(book.id) && <p className="text-[11px] text-emerald-400">{`Added ${new Date(addedAt.get(book.id)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`}</p>}
                        {book.tags.length > 0 && <div className="flex flex-wrap gap-1 pt-0.5">{book.tags.slice(0, 3).map((t) => <span key={t} className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">{t}</span>)}</div>}
                      </div>
                      <ReadStatus p={p} unit={book.format === 'EPUB' ? 'Part' : 'Page'} />
                      <div className="mt-3 flex items-center gap-2">
                        <button onClick={() => openBook(book)} className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition"><BookOpen className="w-3.5 h-3.5" /> {p?.isFinished ? 'Re-open' : p ? 'Resume' : 'Read'}</button>
                        <button onClick={() => toggleSave(book)} aria-pressed={saved.includes(book.id)} title={saved.includes(book.id) ? 'Remove from Want to read' : 'Add to Want to read'} aria-label="Want to read" className={`p-2 rounded-xl border transition ${saved.includes(book.id) ? 'bg-rose-500/20 border-rose-500/40 text-rose-400' : 'bg-slate-800 border-slate-700 text-slate-500 hover:text-rose-400'}`}><Heart className="w-4 h-4" fill={saved.includes(book.id) ? 'currentColor' : 'none'} /></button>
                        {!p?.isFinished && (
                          <button onClick={() => requestFinish(book)} title="Finish book & answer 10 questions" className={`p-2 rounded-xl border transition ${(p?.seconds || 0) >= MIN_READ_SECONDS ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400' : 'bg-slate-800 border-slate-700 text-slate-500'}`}>
                            {(p?.seconds || 0) >= MIN_READ_SECONDS ? <CheckCircle className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {!firstLoad && viewMode === 'table' && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto shadow-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase font-mono text-[11px]"><tr><th className="py-3.5 px-4">Book</th><th className="py-3.5 px-4">Category</th><th className="py-3.5 px-4">Format</th><th className="py-3.5 px-4">Views</th><th className="py-3.5 px-4">Your Time</th><th className="py-3.5 px-4 text-right">Action</th></tr></thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredBooks.slice(0, visibleCount).map((book) => {
                      const p = progress[book.id];
                      return (
                        <tr key={book.id} className="hover:bg-slate-800/50">
                          <td className="py-3 px-4"><div className="flex items-center gap-3"><button onClick={() => openBook(book)} tabIndex={-1} title={`Read ${book.title}`} aria-label={`Read ${book.title}`} className="shrink-0"><BookCover book={book} cover={covers[book.id]} className="w-9 h-12 rounded" /></button><span translate="no" className="font-bold text-slate-100">{book.title}{book.featured && <Star className="inline w-3.5 h-3.5 text-amber-400 ml-1.5 -mt-0.5" />}{(isAdmin ? (book.required || []).length > 0 : isRequiredForMe(book)) && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold align-middle">Required</span>}</span></div></td>
                          <td className="py-3 px-4 text-slate-400">{book.category}</td><td className="py-3 px-4 font-mono">{book.format}</td>
                          <td className="py-3 px-4 font-mono text-blue-300">{views[book.id] || 0}</td>
                          <td className="py-3 px-4 font-mono text-amber-400">{p ? (p.isFinished ? 'Completed' : fmtTime(p.seconds)) : '—'}</td>
                          <td className="py-3 px-4 text-right"><button onClick={() => openBook(book)} className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs">Read</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {!firstLoad && filteredBooks.length > visibleCount && <div className="text-center"><button onClick={() => setVisibleCount((c) => c + PAGE_SIZE)} className="px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold">Show more ({filteredBooks.length - visibleCount} remaining)</button></div>}
            {!firstLoad && !catalogError && filteredBooks.length === 0 && <div className="text-center text-slate-400 text-sm py-10 space-y-3"><p>No books match your search.</p><button onClick={() => setRequestOpen(searchQuery.trim())} className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#020617] text-xs font-bold">Request this book</button></div>}
          </div>
        )}

        {/* ================= MY PROFILE ================= */}
        {activeTab === 'profile' && (
          <Profile api={api} user={user} setUser={setUser} photo={photo} setPhoto={setPhoto} books={books} googleClientId={GOOGLE_CLIENT_ID} flash={flash} subjects={mySubjects} onSubjects={() => setSubjectsOpen(true)}
            onChangePassword={() => { setPwOpen(true); setPwError(''); }} onSignedOutEverywhere={logout} />
        )}

        {/* ================= MY BOOKSHELF ================= */}
        {activeTab === 'bookshelf' && (
          <div className="space-y-8">
            <div className="border-b border-slate-800 pb-5"><h2 className="text-2xl font-bold text-slate-100 font-serif">My Bookshelf</h2><p className="text-slate-400 text-sm">Only you can see this page.</p></div>
            <MyFiles files={files} dl={dl} all />
            {(() => {
              const want = saved.map((id) => books.find((b) => b.id === id)).filter(Boolean);
              return (
                <div className="space-y-4">
                  <h3 className="font-bold text-lg flex items-center gap-2 text-rose-400"><Heart className="w-5 h-5" /> Want to read ({want.length})</h3>
                  {want.length === 0 && <div className="bg-slate-900/50 border border-dashed border-slate-800 rounded-2xl p-6 text-center text-slate-500 text-sm">Press the heart on a book in the Catalog to keep it here.</div>}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                    {want.map((book) => (
                      <div key={book.id} className="space-y-2">
                        <button onClick={() => openBook(book)} title={`Read ${book.title}`} className="block w-full"><BookCover book={book} cover={covers[book.id]} className="w-full aspect-[3/4] rounded-xl" /></button>
                        <p translate="no" className="text-xs font-semibold text-slate-200 line-clamp-2">{book.title}</p>
                        <button onClick={() => toggleSave(book)} className="text-[11px] text-slate-400 hover:text-rose-400">Remove</button>
                      </div>))}
                  </div>
                </div>);
            })()}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {[{ title: 'In-Progress Reading', Icon: Clock, color: 'text-amber-400', fin: false }, { title: 'Completed Books', Icon: CheckCircle, color: 'text-emerald-400', fin: true }].map(({ title, Icon, color, fin }) => {
                const rows = myEntries.filter(([, p]) => !!p.isFinished === fin && (fin || (p.seconds || 0) > 0)).map(([id, p]) => ({ p, book: books.find((b) => b.id === id) })).filter((r) => r.book);
                return (
                  <div key={title} className="space-y-4">
                    <h3 className={`font-bold text-lg flex items-center gap-2 ${color}`}><Icon className="w-5 h-5" /> {title} ({rows.length})</h3>
                    {rows.length === 0 && <div className="bg-slate-900/50 border border-dashed border-slate-800 rounded-2xl p-8 text-center text-slate-500 text-sm">{fin ? 'No completed books yet.' : 'Nothing in progress. Explore the Catalog!'}</div>}
                    {rows.map(({ p, book }) => (
                      <div key={book.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex gap-4">
                        <BookCover book={book} cover={covers[book.id]} className="w-16 aspect-[3/4] rounded-lg shrink-0" />
                        <div className="flex-1 min-w-0 space-y-1">
                          <h4 translate="no" className="font-bold text-slate-100 text-sm line-clamp-2">{book.title}</h4>
                          <ReadStatus p={p} unit={book.format === 'EPUB' ? 'Part' : 'Page'} />
                          <div className="flex gap-2 pt-2">
                            <button onClick={() => openBook(book)} className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs">{fin ? 'Re-open' : 'Resume'}</button>
                            {!fin && <button onClick={() => requestFinish(book)} className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-emerald-500 text-slate-300 hover:text-emerald-400 text-xs font-semibold">Finish & answer</button>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'help' && <Lazy><Help isAdmin={isAdmin} /></Lazy>}

        {/* ================= LEADERBOARD ================= */}
        {activeTab === 'leaderboard' && (
          <div className="space-y-8">
            <Lazy><Leaderboard api={api} isAdmin={isAdmin} myType={user.type} flash={flash} user={user} setUser={setUser} /></Lazy>
            <ChallengePanel challenge={challenge} books={books} onMode={changeMode} onOpenQa={() => setQaOpen(true)} />
          </div>
        )}

        {/* ================= ADMIN ================= */}
        {isAdmin && activeTab === 'admin' && (
          <div className="space-y-8">
            <AdminNav />
            <div className="flex items-center justify-between border-b border-slate-800 pb-5">
              <div><h2 className="text-2xl font-bold text-slate-100 font-serif flex items-center gap-2"><Shield className="w-6 h-6 text-amber-400" /> Admin Control & User Inspector</h2><p className="text-slate-400 text-sm">Visible to library admins only. {adminData ? `${adminData.adminCount} admin account(s).` : ''}</p></div>
              <button onClick={() => loadAdmin()} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
              {[['Students', adminData ? adminCounts.student : '…', 'text-slate-100'], ['Staff', adminData ? adminCounts.staff : '…', 'text-purple-300'], ['Total Books', books.length, 'text-slate-100'], ['Total Book Views', adminData?.totalViews ?? '…', 'text-blue-300']].map(([l, v, c]) => (
                <div key={l} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-1 shadow-lg"><span className="text-xs font-semibold uppercase text-slate-400">{l}</span><div className={`text-3xl font-extrabold font-mono ${c}`}>{v}</div></div>
              ))}
            </div>
            <FileAdmin api={api} files={files} onFiles={onFiles} flash={flash} />
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="font-bold text-slate-100 text-lg font-serif flex items-center gap-2"><Users className="w-5 h-5 text-amber-400" /> Students & Staff</h3>
                <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">{[['all', 'All'], ['student', 'Students'], ['staff', 'Staff']].map(([id, t]) => <button key={id} onClick={() => { setAdminType(id); setAdminShow(50); }} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${adminType === id ? 'bg-amber-500 text-[#020617]' : 'text-slate-400 hover:text-slate-100'}`}>{t}</button>)}</div>
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input value={adminQuery} onChange={(e) => { setAdminQuery(e.target.value); setAdminShow(50); }} placeholder="Search name, email, cohort or department..." className="w-full pl-9 pr-8 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500" />
                  {adminQuery && <button onClick={() => setAdminQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-100"><X className="w-3.5 h-3.5" /></button>}
                </div>
              </div>
              {removeMode && <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-500/30 bg-slate-950/60 p-3">
                <span className="text-xs text-slate-300">Tick the people to remove.</span>
                <label className="flex items-center gap-2 text-xs text-slate-300">Activity
                  <select value={adminQuiet} onChange={(e) => { setAdminQuiet(Number(e.target.value)); setAdminShow(50); setPickedPeople([]); }} className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500">
                    <option value={0}>Everyone</option>{[30, 60, 90, 180].map((n) => <option key={n} value={n}>Not active for {n} days</option>)}
                  </select>
                </label>
                {pickedShown.length > 0 && <>
                  <button onClick={() => removeAccounts(pickedShown)} disabled={removing} className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5"><UserMinus className="w-3.5 h-3.5" /> {removing ? 'Removing...' : `Remove ${pickedShown.length} selected`}</button>
                  <button onClick={() => setPickedPeople([])} className="text-xs text-slate-400 hover:text-slate-100 underline">Clear selection</button>
                </>}
                <button onClick={endRemove} className="ml-auto px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold">Done</button>
              </div>}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <p className="text-[11px] text-slate-500">Showing {Math.min(adminShow, adminStudents.length)} of {adminStudents.length} account(s){adminQuery ? ' matching your search' : ''}{adminCounts.unverified ? ` · ${adminCounts.unverified} have not confirmed their email yet` : ''}</p>
                {!removeMode && <button onClick={() => setRemoveMode(true)} className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"><UserMinus className="w-3.5 h-3.5" /> Remove accounts</button>}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 font-mono text-[11px] uppercase"><tr>{removeMode && <th className="p-3 w-8">{adminQuiet > 0 && adminStudents.length > 0 && <input type="checkbox" aria-label="Select everyone shown" checked={adminStudents.slice(0, adminShow).every((s) => pickedPeople.includes(s.email))} onChange={(e) => setPickedPeople(e.target.checked ? adminStudents.slice(0, adminShow).map((s) => s.email) : [])} className="w-4 h-4 accent-amber-500" />}</th>}<th className="p-3">Name</th><th className="p-3">Type</th><th className="p-3">Email</th><th className="p-3">Cohort / dept.</th><th className="p-3">Last active</th><th className="p-3">Read time</th><th className="p-3">In progress</th><th className="p-3">Finished</th><th className="p-3">Points</th><th className="p-3 text-right">Action</th></tr></thead>
                  <tbody className="divide-y divide-slate-800">
                    {adminStudents.slice(0, adminShow).map((s) => (
                      <tr key={s.email} className="hover:bg-slate-800/60">
                        {removeMode && <td className="p-3"><input type="checkbox" aria-label={`Select ${s.name}`} checked={pickedPeople.includes(s.email)} onChange={(e) => setPickedPeople((l) => (e.target.checked ? [...l, s.email] : l.filter((x) => x !== s.email)))} className="w-4 h-4 accent-amber-500" /></td>}
                        <td className="p-3 font-bold text-slate-100"><span className="inline-flex items-center gap-2"><Avatar name={s.name} size={24} />{s.name}{s.hasPhoto && <Camera className="w-3 h-3 text-slate-500" title="Has a profile photo" />}</span></td>
                        <td className="p-3"><TypeBadge role={s.type || 'student'} /></td>
                        <td className="p-3 font-mono text-amber-400"><span className="inline-flex items-center gap-1">{s.email}{s.verified ? <BadgeCheck className="w-3.5 h-3.5 text-emerald-400" title="Email confirmed" /> : <AlertCircle className="w-3.5 h-3.5 text-rose-400" title="Email not confirmed" />}</span></td>
                        <td className="p-3 text-slate-300">{(s.type === 'staff' ? s.department : s.cohort) || '—'}{s.major && <div className="text-[11px] text-slate-500" title={(s.interests || []).length ? `Also interested in: ${s.interests.join(', ')}` : ''}>{s.major}</div>}</td>
                        <td className="p-3 text-slate-400">{s.lastActive ? timeAgo(s.lastActive) : <>Never<div className="text-[11px] text-slate-500">{s.registeredAt ? quietDays(s) < 1 ? 'joined today' : `joined ${quietDays(s)} d ago` : ''}</div></>}</td><td className="p-3 font-mono">{fmtTime(s.seconds)}</td><td className="p-3 font-mono">{s.inProgress}</td><td className="p-3 font-mono text-emerald-400">{s.finished}</td><td className="p-3 font-mono font-bold text-amber-400">{s.points.toLocaleString()}</td>
                        <td className="p-3 text-right"><button onClick={() => openStudent(s.email)} className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#020617] font-bold text-xs inline-flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> View</button></td>
                      </tr>
                    ))}
                    {adminData && adminStudents.length === 0 && <tr><td colSpan={11} className="p-6 text-center text-slate-500">{adminQuiet ? 'Nobody has been away that long.' : adminQuery ? 'Nobody matches your search.' : 'No accounts yet.'}</td></tr>}
                  </tbody>
                </table>
              </div>
              {removeMode && <Lazy><RemovedAccounts list={adminData?.removed} api={api} flash={flash} reload={loadAdmin} /></Lazy>}
              {adminStudents.length > adminShow && <div className="text-center"><button onClick={() => setAdminShow((n) => n + 50)} className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold">Show more ({adminStudents.length - adminShow} remaining)</button></div>}
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3 shadow-xl">
              <h3 className="font-bold text-slate-100 text-lg font-serif">Live Activity Feed</h3>
              {(adminData?.logs || []).map((l, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs">
                  <div><span className="text-amber-400 font-mono font-bold">{l.email}</span> {l.action}<div className="text-slate-400 text-[11px] italic">"{l.bookTitle}"</div></div>
                  <span className="text-slate-500 font-mono text-[11px] shrink-0">{timeAgo(l.ts)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= ANALYTICS / CATALOG MANAGER (admin) ================= */}
        {isAdmin && activeTab === 'analytics' && (
          <div className="space-y-6"><AdminNav /><Lazy><AdminAnalytics api={api} books={books} flash={flash} /></Lazy></div>
        )}
        {isAdmin && activeTab === 'answers' && <div className="space-y-6"><AdminNav /><Lazy><Answers api={api} books={allBooks} flash={flash} count={reviewCount} daily={dailyNew} onCount={setReviewCount} onSeen={seenDaily} onOpenPerson={openStudent} refreshKey={reviewKey} /></Lazy></div>}
        {isAdmin && activeTab === 'library' && <div className="space-y-6"><AdminNav /><Lazy><LibraryAdmin api={api} flash={flash} questions={QUESTIONS} /></Lazy></div>}
        {isAdmin && activeTab === 'bookclub' && (
          <div className="space-y-6"><AdminNav /><Lazy><BookClubAdmin api={api} flash={flash} /></Lazy></div>
        )}
        {isAdmin && activeTab === 'manager' && (
          <div className="space-y-6"><AdminNav /><Lazy><CatalogManager books={allBooks} views={views} categories={allCats} cohorts={knownCohorts} professors={professors} onEditCategories={() => setCatModal(true)} api={api} flash={flash} onSaved={saveMeta} /></Lazy></div>
        )}

        {isAdmin && activeTab === 'upload' && (
          <div className="space-y-6"><AdminNav />
            <Lazy><UploadBooks clientId={GOOGLE_CLIENT_ID} rootFolderId={FOLDER_ID} advisorFolderName={ADVISOR_FOLDER} driveKey={DRIVE_KEY} userEmail={user.email}
              books={books} categories={allCats} professors={professors} cohorts={knownCohorts} guessCategory={(n) => resolveCat(guessCategory(n))} api={api} flash={flash}
              onDone={() => { loadCatalog(true); loadInit().catch(() => {}); }} /></Lazy></div>
        )}

        {/* ================= DRIVE SYNC (admin) ================= */}
        {isAdmin && activeTab === 'drive' && (
          <div className="space-y-6">
          <AdminNav />
          <div className="max-w-3xl mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xl">
            <div className="flex items-center gap-3 border-b border-slate-800 pb-5">
              <div className="p-3 rounded-2xl bg-blue-600/20 border border-blue-500/30 text-blue-400"><HardDrive className="w-6 h-6" /></div>
              <div><h2 className="text-xl font-bold text-slate-100 font-serif">Google Drive Sync</h2><p className="text-slate-400 text-xs">Admin only</p></div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800"><div className="text-slate-400 uppercase font-bold text-[10px]">Books synced</div><div className="text-2xl font-mono font-bold text-slate-100">{books.length}</div></div>
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800"><div className="text-slate-400 uppercase font-bold text-[10px]">Last sync</div><div className="text-2xl font-mono font-bold text-slate-100">{lastSync || '—'}</div></div>
            </div>
            <p className="text-xs text-slate-400 font-mono break-all">Folder: {FOLDER_ID}</p>
            <button onClick={loadCatalog} disabled={catalogLoading} className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition"><RefreshCw className={`w-4 h-4 ${catalogLoading ? 'animate-spin' : ''}`} /> {catalogLoading ? 'Syncing...' : 'Resync from Drive'}</button>
            {catalogError && <p className="text-rose-400 text-xs">{catalogError}</p>}

            <div className="border-t border-slate-800 pt-6 space-y-3">
              <h3 className="font-bold text-slate-100 text-base font-serif flex items-center gap-2"><ImageIcon className="w-5 h-5 text-amber-400" /> Book covers</h3>
              <p className="text-xs text-slate-400">Google Drive has no cover for some PDFs and for all EPUB files. This tool makes a cover for each of them (first page of the PDF, or the cover picture inside the EPUB) and saves it for every student. It downloads files from Drive, so keep this tab open until it finishes. You can stop and continue later.</p>
              <div className="text-xs text-slate-300 font-mono">Books without a Drive cover: {books.filter((b) => !b.thumbnail && (b.format === 'PDF' || b.format === 'EPUB')).length}</div>
              {covGen.total > 0 && (
                <div className="space-y-1">
                  <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden"><div className="h-full bg-amber-500" style={{ width: `${Math.round((covGen.done / covGen.total) * 100)}%` }} /></div>
                  <div className="text-[11px] text-slate-400 flex justify-between"><span>{covGen.done} / {covGen.total} processed • {covGen.failed} without cover</span><span className="truncate ml-3 max-w-[50%]">{covGen.current}</span></div>
                </div>
              )}
              <div className="flex gap-2">
                {!covGen.running
                  ? <button onClick={runCoverGen} disabled={catalogLoading || !books.length} className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#020617] font-bold text-sm">Generate missing covers</button>
                  : <button onClick={() => { covStop.current = true; }} className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm">Stop</button>}
              </div>
            </div>
          </div>
          <Lazy><Duplicates books={allBooks} views={views} flash={flash} onBinned={dropBooks} onBack={() => loadCatalog(true)} drive={{ clientId: GOOGLE_CLIENT_ID, rootFolderId: FOLDER_ID, userEmail: user.email }} /></Lazy>
          <Lazy><SyncPanel api={api} books={books} driveKey={DRIVE_KEY} scanInfo={scanInfo} syncStamp={syncStamp} flash={flash} /></Lazy>
          </div>
        )}
      </main>

      {/* ADMIN: STUDENT PROFILE */}
      {isAdmin && inspect && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-2xl w-full space-y-5 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button onClick={() => setInspect(null)} className="absolute top-5 right-5 text-slate-400 hover:text-slate-100"><X className="w-5 h-5" /></button>
            <div className="flex items-center gap-4">
              <Avatar name={inspect.student.name} photo={inspect.photo} size={72} />
              <div className="min-w-0 space-y-1">
                <h3 className="text-xl font-bold text-slate-100 font-serif">{inspect.student.name}</h3>
                <p className="text-amber-400 font-mono text-xs break-all">{inspect.student.email}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <TypeBadge role={inspect.student.type} />
                  {inspect.student.verified ? <span className="text-[10px] font-bold text-emerald-400 inline-flex items-center gap-1"><BadgeCheck className="w-3 h-3" /> Email confirmed</span> : <span className="text-[10px] font-bold text-rose-400 inline-flex items-center gap-1"><AlertCircle className="w-3 h-3" /> Email not confirmed</span>}
                  {inspect.photo && <button onClick={removeUserPhoto} className="text-[10px] text-slate-400 hover:text-rose-400 underline">Remove photo</button>}
                </div>
                {inspect.student.bio && <p className="text-xs text-slate-300 italic">"{inspect.student.bio}"</p>}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap bg-slate-950 p-3 rounded-xl border border-slate-800">
              <span className="text-xs font-semibold text-slate-300">Account type</span>
              {['student', 'staff'].map((t) => <button key={t} onClick={() => inspect.student.type !== t && setUserType(t)} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${inspect.student.type === t ? 'bg-amber-500 text-[#020617]' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>{t === 'student' ? 'Student' : 'Staff'}</button>)}
              <span className="text-[11px] text-slate-500">Students and staff have separate leaderboards.</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {[['Registered', inspect.student.registeredAt || '—'], ['Last login', inspect.student.lastLogin ? new Date(inspect.student.lastLogin).toLocaleString() : 'Never'], ['Logins', inspect.student.loginCount || 0], ['Password', 'Hidden (secure)']].map(([l, v]) => (
                <div key={l} className="bg-slate-950 p-3 rounded-xl border border-slate-800"><div className="text-slate-400 text-[10px] uppercase font-bold">{l}</div><div className="text-slate-100 font-semibold mt-0.5 break-words">{v}</div></div>
              ))}
            </div>
            {inspect.challenge && (
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-xs text-slate-300 flex flex-wrap gap-x-5 gap-y-1">
                <b className="text-slate-100">Reading Challenge</b>
                <span>{inspect.challenge.days} reading days{inspect.challenge.level ? ` · ${inspect.challenge.level}` : ''}</span>
                <span>Reader {inspect.challenge.reader} pts ({inspect.challenge.readerDays} days)</span>
                <span>Researcher {inspect.challenge.researcher} pts ({inspect.challenge.researcherDays} days)</span>
                <span>Best streak {inspect.challenge.best}</span>
                {inspect.challenge.allRounderWeeks > 0 && <span>All-Rounder ×{inspect.challenge.allRounderWeeks}</span>}
              </div>
            )}
            <div className="flex items-center gap-2 flex-wrap bg-slate-950 p-3 rounded-xl border border-slate-800">
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5"><GraduationCap className="w-4 h-4 text-blue-400" /> {inspect.student.type === 'staff' ? 'Department' : 'Cohort'}</span>
              <input value={cohortEdit} onChange={(e) => setCohortEdit(e.target.value)} list="cohort-list" placeholder={inspect.student.type === 'staff' ? 'e.g. Library' : 'e.g. CS-Y1'} className="px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-slate-100 placeholder-slate-500 text-xs w-36 focus:outline-none focus:ring-2 focus:ring-amber-500" />
              <datalist id="cohort-list">{knownCohorts.map((c) => <option key={c} value={c} />)}</datalist>
              <button onClick={saveStudentCohort} className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#020617] font-bold text-xs">Save</button>
            </div>
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div><div className="text-sm font-bold text-slate-100">Forgot the password?</div><div className="text-[11px] text-slate-400">They can use "Sign in with Google" and set a new one. Or create a temporary password here and give it to them; they choose a new one at next sign-in, and all their old sessions end.</div></div>
                <button onClick={() => doResetPassword(inspect.student.email)} className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#020617] font-bold text-xs inline-flex items-center gap-1.5"><KeyRound className="w-3.5 h-3.5" /> Create temporary password</button>
              </div>
              {resetInfo?.email === inspect.student.email && (
                <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                  <span className="text-xs text-slate-300">Temporary password:</span>
                  <code className="font-mono font-bold text-emerald-400 text-sm select-all">{resetInfo.tempPassword}</code>
                  <button onClick={() => { navigator.clipboard?.writeText(resetInfo.tempPassword); flash('Copied'); }} className="ml-auto p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300"><Copy className="w-3.5 h-3.5" /></button>
                </div>
              )}
            </div>
            {(() => {
              const vals = Object.values(inspect.progress);
              const fin = vals.filter((x) => x.isFinished).length;
              const secs = vals.reduce((a, x) => a + (x.seconds || 0), 0);
              return (
                <div className="grid grid-cols-3 gap-3">
                  {[['Books Opened', vals.length, 'text-slate-100'], ['Finished', fin, 'text-emerald-400'], ['Total Read Time', fmtTime(secs), 'text-amber-400']].map(([l, v, c]) => (
                    <div key={l} className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-center"><div className="text-slate-400 text-[10px] uppercase font-bold">{l}</div><div className={`text-xl font-bold font-mono ${c}`}>{v}</div></div>
                  ))}
                </div>
              );
            })()}
            {Object.keys(inspect.progress).length === 0 && <div className="p-6 text-center text-slate-500 text-xs bg-slate-950/50 rounded-xl border border-dashed border-slate-800">No reading history yet.</div>}
            {Object.entries(inspect.progress).map(([id, p]) => {
              const b = books.find((x) => x.id === id);
              const book = b || { id, title: `Book ${id}` };
              return (
                <div key={id} className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex justify-between gap-3"><h5 translate="no" className="font-bold text-slate-100 text-sm">{book.title}</h5>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${p.isFinished ? 'bg-emerald-500/20 text-emerald-400' : p.quiz?.revoked ? 'bg-rose-500/20 text-rose-400' : 'bg-amber-500/20 text-amber-400'}`}>{p.isFinished ? 'Completed' : p.quiz?.revoked ? 'Rejected' : 'In progress'}</span></div>
                  <div className="text-[11px] text-slate-400 flex justify-between"><span>Read time {fmtTime(p.seconds)}{p.page ? ` • page ${p.page}/${p.totalPages}` : ''} • opened {p.opens || 0}×</span><span>{p.lastRead ? new Date(p.lastRead).toLocaleDateString() : ''}</span></div>
                  {p.quiz?.answers && (
                    <details className="text-xs">
                      <summary className="cursor-pointer text-amber-400 font-semibold">Read the student's 10 answers</summary>
                      <div className="mt-2 space-y-2">{p.quiz.answers.map((a, i) => <div key={i}><div className="text-slate-500 text-[11px]">{i + 1}. {questionsOf(p.quiz.qv)[i]}</div><div translate="no" className="text-slate-200 whitespace-pre-wrap">{a}</div></div>)}</div>
                    </details>
                  )}
                  {p.isFinished && p.quiz && !p.quiz.revoked && (
                    <div className="flex items-center gap-2 text-xs"><span className="text-slate-400">Quiz score (0–10):</span>
                      <select value={typeof p.quiz.score === 'number' ? p.quiz.score : ''} onChange={(e) => rateQuiz(inspect.student.email, book, e.target.value)} className="px-2 py-1 bg-slate-900 border border-slate-800 rounded-lg text-slate-200 text-xs">
                        <option value="" disabled>Not rated</option>{Array.from({ length: 11 }, (_, n) => <option key={n} value={n}>{n}</option>)}</select>
                      {typeof p.quiz.score === 'number' && <span className="text-emerald-400 font-mono font-bold">{p.quiz.score}/10</span>}</div>
                  )}
                  {p.isFinished && <button onClick={() => revoke(inspect.student.email, book)} className="px-3 py-1.5 rounded-lg bg-rose-600/20 text-rose-400 hover:bg-rose-600 hover:text-white text-xs font-bold">Reject answers (remove points)</button>}
                </div>
              );
            })}
            <div className="bg-slate-950 p-4 rounded-xl border border-rose-500/30 flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0 flex-1 basis-56"><div className="text-sm font-bold text-slate-100">Remove this account</div><div className="text-[11px] text-slate-400">For people who left or never use the library. You can bring them back for 30 days.</div></div>
              <button onClick={() => removeAccounts([inspect.student.email])} disabled={removing} className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-bold text-xs inline-flex items-center gap-1.5"><UserMinus className="w-3.5 h-3.5" /> {removing ? 'Removing...' : 'Remove account'}</button>
            </div>
          </div>
        </div>
      )}

      {user && !user.mustChange && !activeBook && allCats.length > 0 && (subjectsOpen || !user.prefsSet) && (
        <Interests user={user} categories={allCats} major={myMajor} interests={myInterests} api={api} flash={flash} theme={theme} setTheme={setTheme} onSaved={(u) => { setUser(u); setSubjectsOpen(false); }} onClose={() => setSubjectsOpen(false)} />
      )}
      {user && requestOpen !== null && <Requests api={api} isAdmin={isAdmin} startTitle={requestOpen} flash={flash} onClose={() => setRequestOpen(null)} onFind={(t) => { setRequestOpen(null); setCollection('all'); setQuick('all'); setSearchQuery(t); }} />}
      {isAdmin && advModal && <Suspense fallback={null}><AdvisorManager config={advConfig} names={professors} books={books} onSave={saveAdvisors} onClose={() => setAdvModal(false)} drive={{ clientId: GOOGLE_CLIENT_ID, rootFolderId: FOLDER_ID, advisorFolderName: ADVISOR_FOLDER, userEmail: user.email, keepCategories: async (updates) => { const d = await api('bulkSetMeta', { updates }); setMeta((prev) => ({ ...prev, ...d.meta })); } }} /></Suspense>}
      {isAdmin && catModal && <Suspense fallback={null}><CategoryManager config={catConfig} books={books} onSave={saveCategories} onClose={() => setCatModal(false)} /></Suspense>}
      {isAdmin && editBook && <Lazy><BookEditor book={editBook} categories={allCats} cohorts={knownCohorts} professors={professors} api={api} onClose={() => setEditBook(null)} onSaved={(id, m) => { saveMeta(id, m); flash('Book details saved.'); }} /></Lazy>}

      {/* CHANGE PASSWORD (forced after an admin reset) */}
      {(pwOpen || mustChange) && (
        <div className="fixed inset-0 z-[60] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={submitPw} className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-sm w-full space-y-4 shadow-2xl relative">
            {!mustChange && <button type="button" onClick={() => setPwOpen(false)} className="absolute top-5 right-5 text-slate-400 hover:text-slate-100"><X className="w-5 h-5" /></button>}
            <div><h3 className="text-lg font-bold text-slate-100 font-serif flex items-center gap-2"><KeyRound className="w-5 h-5 text-amber-400" /> {mustChange ? 'Choose a new password' : 'Change password'}</h3>
              {mustChange && <p className="text-xs text-slate-400 mt-1">Please choose your own password to continue.</p>}
              {!mustChange && <p className="text-xs text-slate-400 mt-1">Your other devices will be signed out.</p>}</div>
            {!mustChange && user.freshGoogle && <p className="text-[11px] text-emerald-400">You just signed in with Google, so you can set a new password without the old one.</p>}
            {!mustChange && !user.freshGoogle && <input type="password" required placeholder="Current password" value={pwCurrent} onChange={(e) => setPwCurrent(e.target.value)} className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />}
            <input type="password" required placeholder={`New password (${MIN_PASSWORD}+ characters)`} value={pwNew} onChange={(e) => setPwNew(e.target.value)} className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
            <input type="password" required placeholder="Confirm new password" value={pwNew2} onChange={(e) => setPwNew2(e.target.value)} className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
            {pwError && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {pwError}</div>}
            <button type="submit" className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#020617] font-bold text-sm">Save new password</button>
          </form>
        </div>
      )}

      {askFile && <AskFile book={askFile} files={files} api={api} onFiles={onFiles} onClose={() => setAskFile(null)} flash={flash} />}

      {/* READER */}
      {activeBook && (
        <div className={`fixed inset-0 z-50 flex flex-col ${big ? `reader-big bg-slate-950 ${barOn ? '' : 'bar-off'}` : 'bg-slate-950/95 backdrop-blur-md'}`}>
          {big && <button onClick={() => fullScreen(false)} className={`reader-exit ${pdfFailed ? 'stay' : ''}`}><Minimize2 className="w-4 h-4" /> Exit full screen</button>}
          <div className={`bg-slate-900 border-b border-slate-800 px-4 py-3 items-center justify-between gap-x-4 gap-y-2 flex-wrap sm:flex-nowrap ${big ? 'hidden' : 'flex'}`}>
            <div className="flex items-center gap-3 overflow-hidden w-full sm:w-auto">
              <button onClick={() => setActiveBook(null)} className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"><ChevronLeft className="w-5 h-5" /></button>
              <div className="min-w-0"><h3 translate="no" className="font-bold text-slate-100 text-sm line-clamp-1">{activeBook.title}</h3><p className="text-xs text-slate-400">{activeBook.format}{activeBook.fileSize ? ` • ${activeBook.fileSize}` : ''}</p></div>
            </div>
            <div className="flex items-center gap-3">
              {!pdfFailed && livePage.total > 0 && <div className="hidden sm:block bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-xs font-mono font-bold text-slate-100">{activeBook.format === 'EPUB' ? 'Part' : 'Page'} {livePage.page} / {livePage.total}</div>}
              <div className="hidden sm:flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-xs font-mono font-bold text-amber-400"><Timer className="w-4 h-4" />{fmtTime(progress[activeBook.id]?.seconds)} read</div>
              {!pdfFailed && <button onClick={() => setNotesOpen(!notesOpen)} aria-expanded={notesOpen} title="Bookmarks and notes" aria-label="Bookmarks and notes" className={`p-2 rounded-lg ${notesOpen ? 'bg-amber-500 text-[#020617]' : 'bg-slate-800 text-slate-300 hover:text-amber-400'}`}><BookMarked className="w-4 h-4" /></button>}
              {activeBook.driveFileId && <FileButton book={activeBook} isAdmin={isAdmin} files={files} dl={dl} onAsk={() => setAskFile(activeBook)} />}
              <button onClick={() => fullScreen(true)} title="Full screen" aria-label="Full screen" className="p-2 lg:px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 bg-slate-800 text-slate-300 hover:text-amber-400"><Maximize2 className="w-4 h-4" /> <span className="hidden lg:inline">Full screen</span></button>
              {!activeFinished && <button onClick={() => requestFinish(activeBook)} className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 ${(progress[activeBook.id]?.seconds || 0) >= MIN_READ_SECONDS ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-slate-800 text-slate-400'}`}>{(progress[activeBook.id]?.seconds || 0) >= MIN_READ_SECONDS ? <CheckCircle className="w-4 h-4" /> : <Lock className="w-4 h-4" />} Finish</button>}
              <button onClick={() => setActiveBook(null)} className="p-2 rounded-lg bg-rose-600/20 text-rose-400 hover:bg-rose-600 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
          </div>
          <ReadingSession key={activeBook.id} big={big} api={api} bookId={activeBook.id} enabled={activeBook.format === 'PDF' ? readerReady || pdfFailed : readerReady && !pdfFailed} opening={!readerReady && !pdfFailed} senses={!pdfFailed || activeBook.format === 'PDF'}
            challenge={challenge} onResult={(d) => onReadResult(activeBook.id, d)} onOpenQa={() => setQaOpen(true)} />
          <div className="flex-1 min-h-0 flex flex-col relative">
          {notesOpen && !big && !pdfFailed && <BookNotes api={api} bookId={activeBook.id} page={livePage.page} unit={activeBook.format === 'EPUB' ? 'Part' : 'Page'} onGo={(page) => setGoTo({ page })} onClose={() => setNotesOpen(false)} />}
          <Lazy>
          {activeBook.format === 'EPUB' ? (pdfFailed ? (
            <div className="flex-1 flex items-center justify-center p-6"><p className="text-slate-300 text-sm text-center max-w-md">This EPUB file could not be opened. It may be damaged. Please tell the library so they can replace it.</p></div>
          ) : (
            <EpubViewer key={activeBook.id} url={`https://www.googleapis.com/drive/v3/files/${activeBook.driveFileId}?alt=media&key=${DRIVE_KEY}`}
              startPage={startPage} goTo={goTo} onLive={(page, total) => { setLivePage({ page, total }); setReaderReady(true); }}
              onSave={(page, total) => savePage(activeBook.id, page, total)} onError={() => setPdfFailed(true)} />
          )) : pdfFailed ? (
            <>
              <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/30 text-amber-300 text-xs text-center">Page tracking is not available for this file, so it opens in the basic viewer. Reading time still counts.</div>
              <iframe title={activeBook.title} src={`https://drive.google.com/file/d/${activeBook.driveFileId}/preview`} className="flex-1 w-full bg-slate-950 border-0" allow="autoplay" />
            </>
          ) : (
            <PdfViewer key={activeBook.id} url={`https://www.googleapis.com/drive/v3/files/${activeBook.driveFileId}?alt=media&key=${DRIVE_KEY}`}
              startPage={startPage} goTo={goTo} onLive={(page, total) => { setLivePage({ page, total }); setReaderReady(true); }}
              onSave={(page, total) => savePage(activeBook.id, page, total)} onError={() => setPdfFailed(true)} />
          )}
          </Lazy>
          </div>
        </div>
      )}

      {qaOpen && challenge && (challenge.qaReady || (challenge.qaOptions || []).length > 0) && (
        <ChallengeQA challenge={challenge} books={books} api={api} onClose={() => setQaOpen(false)}
          onDone={(ch, earned) => { setChallenge(ch); flash(`+${earned} points! Daily goal complete.`); }} />
      )}

      {/* QUIZ: 10 general questions */}
      {quizBook && (
        <div className="fixed inset-0 z-[55] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={submitQuiz} className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-2xl w-full space-y-5 shadow-2xl relative max-h-[92vh] overflow-y-auto">
            <button type="button" onClick={() => setQuizBook(null)} className="absolute top-5 right-5 text-slate-400 hover:text-slate-100"><X className="w-5 h-5" /></button>
            <div><h3 className="text-xl font-bold text-slate-100 font-serif">Finish: {quizBook.title}</h3><p className="text-slate-400 text-xs mt-1">Answer in your own words (at least {MIN_ANSWER_CHARS} characters each). Copied or repeated answers are rejected, and the library can review them.</p></div>
            {QUESTIONS.map((q, i) => {
              const len = (quizAnswers[i] || '').trim().length;
              return (
                <div key={i} className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-200">{i + 1}. {q}</label>
                  <textarea rows={3} value={quizAnswers[i] || ''} onChange={(e) => setQuizAnswers((a) => a.map((x, j) => j === i ? e.target.value : x))}
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
                  <div className={`text-[11px] text-right font-mono ${len >= MIN_ANSWER_CHARS ? 'text-emerald-400' : 'text-slate-500'}`}>{len} / {MIN_ANSWER_CHARS}</div>
                </div>
              );
            })}
            {quizError && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {quizError}</div>}
            <button disabled={quizBusy} type="submit" className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-sm">{quizBusy ? 'Submitting...' : 'Submit answers & finish book'}</button>
          </form>
        </div>
      )}

      {toast && <div className="fixed bottom-6 right-6 z-[70] bg-slate-900 border border-amber-500/40 text-amber-300 px-4 py-3 rounded-xl text-xs font-semibold shadow-2xl flex items-center gap-2 max-w-xs"><Check className="w-4 h-4 shrink-0" /> {toast}</div>}

      <footer className="border-t border-slate-900 bg-slate-950 py-6 text-center text-xs text-slate-500"><p className="mb-1"><button onClick={() => { setActiveTab('help'); window.scrollTo(0, 0); }} className="text-slate-400 hover:text-amber-400 hover:underline">Help</button></p><p>© {new Date().getFullYear()} CamTech University Digital Library • {books.length} books{isAdmin && ` • Active Folder: ${FOLDER_ID.slice(0, 10)}...`}</p></footer>
    </div>
  );
}
