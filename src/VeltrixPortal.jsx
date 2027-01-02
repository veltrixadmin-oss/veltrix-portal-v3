import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  LayoutDashboard, MapPin, Receipt, BookOpen, Truck, Navigation,
  Menu, X, Bell, LogOut, LogIn, Search, Plus, Download,
  Printer, Sparkles, RefreshCw, TrendingUp, IndianRupee,
  Wallet, AlertCircle, CheckCircle2, Pencil, Trash2, Lock,
  QrCode, Landmark, MessageSquarePlus, Wand2, Wrench,
  ArrowRight, ExternalLink, Locate, Clock, ChevronRight,
  BadgeCheck, Mail, Eye, EyeOff, PanelLeftClose, PanelLeftOpen,
  Sun, Moon, Command, Copy, Check, Table as TableIcon, LayoutGrid,
  ShieldCheck, Scale, User, Users, FileText, RotateCcw, Radio,
  Fuel, Activity, Award, ChevronDown, ChevronUp, Tag, Upload
} from 'lucide-react';
import {
  ResponsiveContainer, Bar, XAxis, YAxis, Tooltip,
  CartesianGrid, ComposedChart, Line, PieChart, Pie, Cell
} from 'recharts';

import { supabase } from './lib/supabaseClient';

// ============================================================================
// 1. CONSTANTS, LISTS, FORMATTING & INITIAL STATE (veltrix_portal_state_v3)
// ============================================================================
const UNIFIED_STORAGE_KEY = 'veltrix_portal_state_v3';
const AUTH_STORAGE_KEY = 'veltrix_signed_in';
const DEFAULT_PIN = '9973';
const CHART_COLORS = ['#0B193C', '#059669', '#D97706', '#2563EB', '#7C3AED', '#E11D48', '#0891B2'];

const INCOME_CATEGORIES = [
  'Trip Fare',
  'Advance Received',
  'Part Payment',
  'Refund',
  'Commission Received',
  'Other Income'
];

const EXPENSE_CATEGORIES = [
  'Fuel Expense',
  'Diesel Expense',
  'Commission',
  'Munshi Fee',
  'TDS',
  'Food',
  'Maintenance',
  'Toll',
  'Breakdown',
  'Driver Expense',
  'Challan / Penalty',
  'Loading / Unloading',
  'Tyre / Puncture',
  'RTO / Permit',
  'Other'
];

const TRUCK_SERVICE_LIST = [
  'Preventive Service',
  'Engine Oil & Filter Change',
  'Tyre Replacement / Rotation',
  'Puncture & Wheel Alignment',
  'Brake Liner / Air Brake Repair',
  'Clutch Plate & Gearbox Work',
  'Suspension / Leaf Spring (Patta)',
  'Battery Replacement / Charging',
  'Radiator / Coolant Service',
  'Electrical & Wiring Repair',
  'Self / Alternator Repair',
  'Steering & Axle Work',
  'Body / Tipper Hydraulic Repair',
  'Denting & Painting',
  'AC / Cabin Repair',
  'Greasing & Lubrication',
  'Emission / PUC Check',
  'Roadside Breakdown Recovery',
  'General Checkup / Inspection',
  'Other Service'
];

const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

const formatDateShort = (d) => {
  if (!d) return '';
  const p = String(d).split('-');
  return p.length === 3 ? `${p[2].slice(0, 2)}/${p[1]}/${p[0].slice(-2)}` : d;
};

const getTodayLocalIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const getMonthKey = (d) => (d && d.length >= 7 ? d.slice(0, 7) : getTodayLocalIso().slice(0, 7));

const getMonthLabel = (mk) => {
  const [y, m] = String(mk).split('-').map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' });
};

const formatTimeNow = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

const getDaysUntil = (expiry) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiry);
  exp.setHours(0, 0, 0, 0);
  return Math.round((exp - today) / 86400000);
};

const formatDuration = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}h ${m}m ${r}s` : m > 0 ? `${m}m ${r}s` : `${r}s`;
};

const extractCoordsFromUrl = (url) => {
  if (!url) return null;
  const decoded = (() => {
    try { return decodeURIComponent(url); } catch { return url; }
  })();
  const m = decoded.match(/(-?\d{1,2}\.\d+)[,\s]+(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const lat = parseFloat(m[1]);
  const lng = parseFloat(m[2]);
  if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng };
  return null;
};

const getTripTotalExp = (t) => (t.expenses || []).reduce((s, e) => s + (Number(e.amount) || 0), 0);
const getTripTotalPaid = (t) =>
  (Number(t.advancePayment) || 0) + (t.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
const getTripPending = (t) =>
  t.paymentReceived ? 0 : Math.max(0, (Number(t.totalFare) || 0) - getTripTotalPaid(t));

const downloadCSV = (filename, headers, rows) => {
  const csv = [
    headers.join(','),
    ...rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

// Keep only the initial admin user
const INITIAL_USERS = [
  {
    id: 'U-ADMIN',
    name: 'Gautam Kumar',
    email: 'veltrixadmin@gmail.com',
    password: 'Hanumanji01',
    role: 'admin',
    phone: '+91 6372373174',
    designation: 'Managing Director',
    avatarInitials: 'GK',
    active: true
  },
  {
    id: 'U-STAFF',
    name: 'Anand Kumar',
    email: 'anand0707kr@gmail.com',
    password: 'anand0707',
    role: 'staff',
    phone: '+91 6200787656',
    designation: 'Executive Director',
    avatarInitials: 'AK',
    active: true
  }
];

const INITIAL_STATE = {
  pin: DEFAULT_PIN,
  themeDark: false,
  role: 'admin',
  activeUserId: 'U-ADMIN',
  users: INITIAL_USERS,
  upiConfig: { id: 'veltrix@ybl', qrDataUrl: '' },
  banks: [],
  fleet: [],
  drivers: [],
  docs: [],
  trips: [],
  ledger: [],
  maintLogs: [],
  driverPayouts: [],
  gpsData: {}
};

const loadUnifiedState = () => {
  try {
    const raw = localStorage.getItem(UNIFIED_STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw);
    const mergedDrivers = (Array.isArray(parsed.drivers) ? parsed.drivers : []).map((d) => ({
      ...d,
      baseSalary: Number(d.baseSalary) || 17500
    }));
    return {
      ...INITIAL_STATE,
      ...parsed,
      upiConfig: parsed.upiConfig && parsed.upiConfig.id ? parsed.upiConfig : INITIAL_STATE.upiConfig,
      drivers: mergedDrivers,
      driverPayouts: Array.isArray(parsed.driverPayouts) ? parsed.driverPayouts : [],
      users: Array.isArray(parsed.users) && parsed.users.length ? parsed.users : INITIAL_USERS,
      activeUserId: parsed.activeUserId || 'U-ADMIN'
    };
  } catch {
    return INITIAL_STATE;
  }
};

const PORTAL_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');
  :root {
    --font-display: 'Plus Jakarta Sans', system-ui, sans-serif;
    --font-sans: 'Inter', system-ui, -apple-system, sans-serif;
    --font-mono: 'JetBrains Mono', ui-monospace, monospace;
  }
  body { font-family: var(--font-sans); -webkit-font-smoothing: antialiased; }
  .font-display { font-family: var(--font-display); }
  .font-mono-num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  @keyframes vtViewIn {
    from { opacity: 0; transform: translateY(6px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes vtModalIn {
    from { opacity: 0; transform: scale(0.98) translateY(10px); }
    to { opacity: 1; transform: scale(1) translateY(0); }
  }
  .vt-view-enter { animation: vtViewIn 0.2s cubic-bezier(0.22, 1, 0.36, 1) both; }
  .vt-modal-enter { animation: vtModalIn 0.18s cubic-bezier(0.16, 1, 0.3, 1) both; }
  .vt-scroll::-webkit-scrollbar { width: 5px; height: 5px; }
  .vt-scroll::-webkit-scrollbar-track { background: transparent; }
  .vt-scroll::-webkit-scrollbar-thumb { background: rgba(100, 116, 139, 0.3); border-radius: 999px; }
  select.vt-select {
    appearance: none;
    -webkit-appearance: none;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2364748B' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 0.7rem center;
    background-size: 15px;
    padding-right: 2.2rem !important;
    cursor: pointer;
  }
`;

// ============================================================================
// 2. REUSABLE MODAL, PIN/PASSWORD VERIFICATION, CALENDAR & ENTERPRISE DROPDOWN
// ============================================================================
const Modal = ({ open, onClose, title, subtitle, maxWidth = 'max-w-lg', dark, children }) => {
  if (!open) return null;
  const node = (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-[#060E24]/70 backdrop-blur-md p-0 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={`vt-modal-enter w-full ${maxWidth} rounded-t-[28px] sm:rounded-2xl border max-h-[92vh] flex flex-col overflow-hidden ring-1 ring-white/10 ${
        dark
          ? 'bg-[#0F172A] border-[#1E293B] text-slate-100 shadow-[0_24px_60px_rgba(0,0,0,0.65)]'
          : 'bg-white border-slate-200/80 text-slate-900 shadow-[0_24px_60px_rgba(6,14,36,0.28)]'
      }`}>
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5">
          <span className={`w-10 h-1 rounded-full ${dark ? 'bg-slate-700' : 'bg-slate-300'}`} />
        </div>
        <div className={`flex items-start justify-between gap-3 px-5 py-3.5 border-b ${
          dark ? 'bg-[#070D19]/80 border-[#1E293B]' : 'bg-slate-50/70 border-slate-100'
        }`}>
          <div>
            <h3 className={`font-display text-base font-extrabold tracking-tight ${dark ? 'text-white' : 'text-[#0B193C]'}`}>{title}</h3>
            {subtitle && <p className="text-[11px] font-medium text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-xl transition-colors ${
              dark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-[#0B193C] hover:bg-slate-200/70'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="vt-scroll p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
};

// Security Modal: Supports BOTH 4-digit PIN and Admin/User Account Password to delete anything
const PinModal = ({ open, title, message, expectedPin, expectedPassword, dark, onClose, onConfirm }) => {
  const [secret, setSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setSecret('');
      setShowSecret(false);
      setError('');
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  if (!open) return null;

  const handleVerify = (e) => {
    if (e) e.preventDefault();
    const val = secret.trim();
    if (!val) return setError('Enter your Delete PIN or Password.');
    const validPin = expectedPin || DEFAULT_PIN;
    const validPass = expectedPassword || 'admin';
    if (val !== validPin && val !== validPass) {
      setError('Incorrect PIN or Password. Try again.');
      setSecret('');
      inputRef.current?.focus();
      return;
    }
    onConfirm();
  };

  const node = (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-[#060E24]/70 backdrop-blur-sm p-4">
      <form
        onSubmit={handleVerify}
        className={`vt-modal-enter w-full max-w-xs rounded-2xl border border-t-4 border-t-[#E11D48] p-6 text-center shadow-2xl ${
          dark ? 'bg-[#0F172A] border-[#1E293B] text-white' : 'bg-white border-[#E2E8F0] text-slate-900'
        }`}
      >
        <div className={`w-11 h-11 mx-auto rounded-xl flex items-center justify-center mb-3 ${
          dark ? 'bg-rose-950/60 text-rose-400' : 'bg-rose-50 text-[#E11D48]'
        }`}>
          <Lock className="w-5 h-5" />
        </div>
        <h3 className="font-display text-sm font-bold">{title || 'Delete Verification'}</h3>
        <p className="text-xs text-slate-500 mt-1 mb-4">
          {message || 'Enter your 4-digit Delete PIN or account password to confirm deletion.'}
        </p>
        <div className="relative mb-2">
          <input
            ref={inputRef}
            type={showSecret ? 'text' : 'password'}
            value={secret}
            onChange={(e) => { setSecret(e.target.value); setError(''); }}
            placeholder="Enter Delete PIN or Password"
            className={`w-full pl-3 pr-10 py-2.5 text-center text-sm font-bold rounded-xl border focus:outline-none font-mono-num ${
              dark ? 'bg-slate-900 border-slate-700 text-white focus:border-[#2563EB]' : 'bg-[#F8FAFC] border-slate-300 text-[#0B193C] focus:border-[#0B193C]'
            }`}
          />
          <button
            type="button"
            onClick={() => setShowSecret((s) => !s)}
            className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
          >
            {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        <div className="h-4 text-[11px] font-semibold text-[#E11D48] mb-3">{error}</div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={`py-2.5 rounded-xl text-xs font-semibold border ${dark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-[#E2E8F0] text-[#0B193C]'}`}>Cancel</button>
          <button type="submit" className="py-2.5 rounded-xl text-xs font-semibold bg-[#E11D48] text-white hover:bg-rose-700">Verify &amp; Delete</button>
        </div>
      </form>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
};

// Wider, responsive calendar popup that never squishes inside narrow grid columns
const DatePickerField = ({ value, onChange, dark, inputCls, compact = false }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const initialDate = useMemo(() => {
    const parsed = value ? new Date(`${value}T00:00:00`) : new Date();
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [value]);

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    if (!open) return;
    setViewYear(initialDate.getFullYear());
    setViewMonth(initialDate.getMonth());
  }, [open, initialDate]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleString('en-IN', {
    month: 'long',
    year: 'numeric'
  });

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOffset = new Date(viewYear, viewMonth, 1).getDay();

  const selectIso = (iso) => {
    onChange(iso);
    setOpen(false);
  };

  const todayIso = getTodayLocalIso();

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full ${compact ? 'px-2 py-1.5 text-xs' : 'px-3 py-2.5 text-sm'} font-mono-num font-semibold rounded-xl border flex items-center justify-between gap-1.5 transition focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 ${inputCls}`}
      >
        <span className="truncate">{value ? formatDateShort(value) : 'Select date'}</span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-[#2563EB] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          className={`absolute left-0 mt-1.5 w-[310px] sm:w-[340px] max-w-[90vw] rounded-2xl border p-4 shadow-2xl z-[140] ${
            dark ? 'bg-[#070D19] border-[#1E293B] text-slate-100' : 'bg-white border-slate-200 text-[#0B193C]'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={() => {
                const d = new Date(viewYear, viewMonth - 1, 1);
                setViewYear(d.getFullYear());
                setViewMonth(d.getMonth());
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${dark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'}`}
            >
              Prev
            </button>
            <span className="font-display text-sm font-extrabold">{monthLabel}</span>
            <button
              type="button"
              onClick={() => {
                const d = new Date(viewYear, viewMonth + 1, 1);
                setViewYear(d.getFullYear());
                setViewMonth(d.getMonth());
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${dark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'}`}
            >
              Next
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-slate-400 mb-1.5">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
            {Array.from({ length: firstDayOffset }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const selected = value === iso;
              const isToday = todayIso === iso;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => selectIso(iso)}
                  className={`h-9 rounded-lg font-mono-num font-semibold transition ${
                    selected
                      ? 'bg-[#2563EB] text-white font-extrabold shadow-sm'
                      : isToday
                      ? 'ring-1 ring-[#2563EB] text-[#2563EB] font-bold'
                      : dark
                      ? 'hover:bg-slate-800 text-slate-200'
                      : 'hover:bg-slate-100 text-[#0B193C]'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-500/15 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => selectIso(todayIso)}
              className="font-bold text-[#2563EB] hover:underline"
            >
              Today ({formatDateShort(todayIso)})
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="font-semibold text-slate-400 hover:text-slate-200"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// Enterprise-level SelectDropdown: Opens in a full spacious portal overlay
const SelectDropdown = ({
  value,
  onChange,
  options = [],
  placeholder = 'Select option',
  searchable = false,
  searchPlaceholder = 'Search options...',
  icon: LeftIcon = null,
  disabled = false,
  dark = false,
  compact = false,
  className = ''
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const normalized = useMemo(
    () => options.map((opt) => (typeof opt === 'string' ? { value: opt, label: opt } : opt)),
    [options]
  );

  const selected = normalized.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalized;
    return normalized.filter(
      (o) =>
        String(o.label || '').toLowerCase().includes(q) ||
        String(o.sublabel || '').toLowerCase().includes(q) ||
        String(o.value || '').toLowerCase().includes(q)
    );
  }, [normalized, query]);

  const autoSearch = searchable || normalized.length > 6;

  const overlay = open ? (
    <div
      className="fixed inset-0 z-[160] flex items-end sm:items-center justify-center bg-[#060E24]/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setOpen(false);
          setQuery('');
        }
      }}
    >
      <div
        className={`vt-modal-enter w-full sm:max-w-md max-h-[82vh] flex flex-col rounded-t-[28px] sm:rounded-2xl border shadow-2xl overflow-hidden ${
          dark
            ? 'bg-[#0F172A] border-[#1E293B] text-slate-100 shadow-black/70'
            : 'bg-white border-slate-200 text-[#0B193C] shadow-[0_24px_60px_rgba(11,25,60,0.28)]'
        }`}
      >
        <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${dark ? 'border-[#1E293B] bg-[#070D19]' : 'border-slate-100 bg-slate-50'}`}>
          <span className="font-display text-sm font-extrabold truncate">{placeholder}</span>
          <button
            type="button"
            onClick={() => { setOpen(false); setQuery(''); }}
            className="p-1.5 rounded-lg hover:bg-slate-500/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {autoSearch && (
          <div className={`p-3 border-b ${dark ? 'border-[#1E293B] bg-[#070D19]/70' : 'border-slate-100 bg-slate-50/80'}`}>
            <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${dark ? 'bg-[#0F172A] border-[#1E293B]' : 'bg-white border-slate-200'}`}>
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-xs font-medium focus:outline-none placeholder-slate-400"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} className="text-slate-400 hover:text-slate-600">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="vt-scroll flex-1 overflow-y-auto divide-y divide-slate-500/10 p-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs font-medium text-slate-400">No matching options</div>
          ) : (
            filtered.map((opt) => {
              const isSelected = opt.value === value;
              const OptIcon = opt.icon;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={opt.disabled}
                  onClick={() => {
                    if (opt.disabled) return;
                    onChange(opt.value);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-3 rounded-xl text-left transition-all duration-150 ${
                    opt.disabled
                      ? 'opacity-45 cursor-not-allowed'
                      : isSelected
                      ? dark
                        ? 'bg-[#2563EB]/20 border border-[#2563EB] text-white'
                        : 'bg-[#EFF6FF] border border-[#2563EB] text-[#0B193C]'
                      : dark
                      ? 'border border-transparent hover:bg-slate-800/80 text-slate-200'
                      : 'border border-transparent hover:bg-slate-50 text-[#0B193C]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    {OptIcon && (
                      <OptIcon
                        className={`w-4 h-4 shrink-0 ${
                          isSelected ? 'text-[#2563EB]' : 'text-slate-400'
                        }`}
                      />
                    )}
                    <span className="min-w-0">
                      <span className={`block text-xs truncate ${isSelected ? 'font-bold' : 'font-semibold'}`}>
                        {opt.label}
                      </span>
                      {opt.sublabel && (
                        <span className="block text-[10px] text-slate-400 truncate mt-0.5">{opt.sublabel}</span>
                      )}
                    </span>
                  </span>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all ${
                      isSelected
                        ? 'bg-[#2563EB] text-white scale-100'
                        : dark
                        ? 'border border-slate-700'
                        : 'border border-slate-300'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className={`relative w-full ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen(true)}
        className={`w-full ${compact ? 'px-2.5 py-1.5 text-xs rounded-lg' : 'px-3 py-2.5 text-sm rounded-xl'} border flex items-center justify-between gap-2 text-left transition-all duration-150 focus:outline-none ${
          disabled
            ? 'opacity-50 cursor-not-allowed bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
            : open
            ? dark
              ? 'bg-[#0F172A] border-[#2563EB] ring-2 ring-[#2563EB]/25 text-white shadow-sm'
              : 'bg-white border-[#2563EB] ring-2 ring-[#2563EB]/20 text-[#0B193C] shadow-sm'
            : dark
            ? 'bg-[#070D19] border-[#1E293B] text-slate-100 hover:border-[#334155]'
            : 'bg-white border-slate-200 text-[#0B193C] hover:border-slate-300 shadow-[0_1px_2px_rgba(11,25,60,0.04)]'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {LeftIcon && <LeftIcon className={`w-4 h-4 shrink-0 ${open ? 'text-[#2563EB]' : 'text-slate-400'}`} />}
          <span className={`truncate font-semibold ${!selected ? 'text-slate-400 font-medium' : ''}`}>
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#2563EB]' : 'text-slate-400'
          }`}
        />
      </button>
      {typeof document !== 'undefined' && overlay ? createPortal(overlay, document.body) : overlay}
    </div>
  );
};

// ============================================================================
// 3. MAIN APPLICATION SHELL
// ============================================================================
export default function App() {
  const [state, setState] = useState(loadUnifiedState);
  const { banks, fleet, drivers, docs, trips, ledger, maintLogs, driverPayouts, gpsData, upiConfig, pin: securityPin, themeDark: dark, role, users, activeUserId } = state;

  const activeUser = useMemo(
    () => users.find((u) => u.id === activeUserId) || users[0] || INITIAL_USERS[0],
    [users, activeUserId]
  );

  useEffect(() => {
    try { localStorage.setItem(UNIFIED_STORAGE_KEY, JSON.stringify(state)); } catch {}
  }, [state]);

  // Safe, non-destructive Supabase loader
  useEffect(() => {
    let cancelled = false;
    const loadFromSupabase = async () => {
      try {
        if (!supabase) return;
        if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) return;

        const [
          tripsRes,
          ledgerRes,
          banksRes,
          fleetRes,
          driversRes,
          docsRes,
          payoutsRes,
          usersRes
        ] = await Promise.all([
          supabase.from('trips').select('*'),
          supabase.from('ledger').select('*'),
          supabase.from('bank_accounts').select('*'),
          supabase.from('fleet').select('*'),
          supabase.from('drivers').select('*'),
          supabase.from('documents').select('*'),
          supabase.from('driver_payouts').select('*'),
          supabase.from('portal_users').select('*')
        ]);

        if (cancelled) return;

        const parseJsonArray = (val) => {
          if (Array.isArray(val)) return val;
          if (typeof val === 'string' && val.trim()) {
            try {
              const parsed = JSON.parse(val);
              return Array.isArray(parsed) ? parsed : [];
            } catch {
              return [];
            }
          }
          return [];
        };

        setState((prev) => {
          const next = { ...prev };

          if (!tripsRes.error && Array.isArray(tripsRes.data) && tripsRes.data.length > 0) {
            next.trips = tripsRes.data.map((t) => ({
              ...t,
              ratePerTon: Number(t.rate_per_ton ?? t.ratePerTon ?? 0),
              loadQty: Number(t.load_qty ?? t.loadQty ?? 0),
              totalFare: Number(t.total_fare ?? t.totalFare ?? 0),
              advancePayment: Number(t.advance_payment ?? t.advancePayment ?? 0),
              paymentReceived: Boolean(t.payment_received ?? t.paymentReceived ?? false),
              challanNo: t.challan_no ?? t.challanNo ?? '',
              expenses: parseJsonArray(t.expenses_json ?? t.expenses),
              payments: parseJsonArray(t.payments_json ?? t.payments)
            }));
          }

          if (!ledgerRes.error && Array.isArray(ledgerRes.data) && ledgerRes.data.length > 0) {
            next.ledger = ledgerRes.data.map((l) => ({
              ...l,
              time: l.time ?? '',
              tripId: l.trip_id ?? l.tripId ?? '',
              desc: l.description ?? l.desc ?? '',
              paidBy: l.paid_by ?? l.paidBy ?? 'Company',
              bankId: l.bank_account_id ?? l.bank_id ?? l.bankId ?? '',
              amount: Number(l.amount ?? 0)
            }));
          }

          if (!banksRes.error && Array.isArray(banksRes.data) && banksRes.data.length > 0) {
            next.banks = banksRes.data.map((b) => {
              const acct = String(b.account_number ?? b.account_no ?? b.accountNo ?? '');
              return {
                ...b,
                name: b.bank_name ?? b.name ?? 'Bank Account',
                accountNo: acct,
                ifsc: b.ifsc ?? b.ifsc_code ?? '',
                branch: b.branch ?? '',
                balance: Number(b.balance ?? 0),
                last4: b.last4 ?? acct.slice(-4)
              };
            });
          }

          if (!fleetRes.error && Array.isArray(fleetRes.data) && fleetRes.data.length > 0) {
            next.fleet = fleetRes.data.map((f) => ({
              ...f,
              plate: f.plate_no ?? f.plate ?? '',
              driver: f.driver_name ?? f.driver ?? ''
            }));
          }

          if (!driversRes.error && Array.isArray(driversRes.data) && driversRes.data.length > 0) {
            next.drivers = driversRes.data.map((d) => ({
              ...d,
              plate: d.assigned_plate ?? d.plate ?? '',
              baseSalary: Number(d.base_salary ?? d.baseSalary ?? 17500)
            }));
          }

          if (!docsRes.error && Array.isArray(docsRes.data) && docsRes.data.length > 0) {
            next.docs = docsRes.data;
          }

          if (!payoutsRes.error && Array.isArray(payoutsRes.data) && payoutsRes.data.length > 0) {
            next.driverPayouts = payoutsRes.data.map((p) => ({
              ...p,
              driverId: p.driver_id ?? p.driverId ?? '',
              driverName: p.driver_name ?? p.driverName ?? '',
              tripId: p.trip_id ?? p.tripId ?? '',
              grossAmount: Number(p.gross_amount ?? p.grossAmount ?? 0),
              advanceRecovery: Number(p.advance_recovery ?? p.advanceRecovery ?? 0),
              deductions: parseJsonArray(p.deductions),
              netAmount: Number(p.net_amount ?? p.netAmount ?? 0),
              paidBy: p.paid_by ?? p.paidBy ?? 'Company',
              bankId: p.bank_account_id ?? p.bank_id ?? p.bankId ?? ''
            }));
          }

          if (!usersRes.error && Array.isArray(usersRes.data) && usersRes.data.length > 0) {
            next.users = usersRes.data.map((u) => ({
              id: u.id,
              name: u.name,
              email: u.email,
              password: u.password,
              role: u.role,
              phone: u.phone || '',
              designation: u.designation || '',
              avatarInitials: u.avatar_initials || (u.name || 'VT').slice(0, 2).toUpperCase(),
              active: u.active !== false
            }));
          }

          return next;
        });
      } catch (err) {
        console.warn('Supabase sync skipped (using local cache):', err);
      }
    };

    loadFromSupabase();
    return () => { cancelled = true; };
  }, []);

  const setSlice = (key) => (updater) => {
    setState((prev) => ({
      ...prev,
      [key]: typeof updater === 'function' ? updater(prev[key]) : updater
    }));
  };

  const setBanks = setSlice('banks');
  const setFleet = setSlice('fleet');
  const setDrivers = setSlice('drivers');
  const setDocs = setSlice('docs');
  const setTrips = setSlice('trips');
  const setLedger = setSlice('ledger');
  const setMaintLogs = setSlice('maintLogs');
  const setDriverPayouts = setSlice('driverPayouts');
  const setGpsData = setSlice('gpsData');
  const setUsers = setSlice('users');
  const setUpiConfig = setSlice('upiConfig');
  const setDark = (val) => setState((prev) => ({ ...prev, themeDark: val }));
  const setSecurityPin = (val) => setState((prev) => ({ ...prev, pin: val }));
  const setRole = (val) => {
    setState((prev) => {
      const targetUser = prev.users.find((u) => u.role === val && u.active !== false);
      return { ...prev, role: val, activeUserId: targetUser ? targetUser.id : prev.activeUserId };
    });
  };

  const [activeView, setActiveView] = useState('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(() => {   try {     return localStorage.getItem(AUTH_STORAGE_KEY) === 'true';   } catch {     return false;   } });  useEffect(() => {   try {     if (isSignedIn) {       localStorage.setItem(AUTH_STORAGE_KEY, 'true');     } else {       localStorage.removeItem(AUTH_STORAGE_KEY);     }   } catch {} }, [isSignedIn]); = useState(() => {
  try {
    return localStorage.getItem(AUTH_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
});

useEffect(() => {
  try {
    if (isSignedIn) {
      localStorage.setItem(AUTH_STORAGE_KEY, 'true');
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {}
}, [isSignedIn]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileTab, setProfileTab] = useState('profile');
  const [bankDrawerOpen, setBankDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [toast, setToast] = useState(null);
  const [pinDialog, setPinDialog] = useState({ open: false, title: '', message: '', onConfirm: null });

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };
  const askPin = (title, message, onConfirm) => {
    if (!isAdmin) {
      showToast('Admin authority required to delete records', 'danger');
      return;
    }
    setPinDialog({ open: true, title, message, onConfirm });
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
        setCmdQuery('');
      }
      if (e.key === 'Escape') {
        setCmdOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const ongoingTripsCount = useMemo(() => trips.filter((t) => t.status === 'ongoing').length, [trips]);
  const pendingTripsCount = useMemo(() => trips.filter((t) => getTripPending(t) > 0).length, [trips]);
  const pendingDriverPayoutsCount = useMemo(() => (driverPayouts || []).filter((p) => p.status === 'Pending').length, [driverPayouts]);
  const docAlerts = useMemo(
    () => docs.filter((d) => getDaysUntil(d.expiry) <= 30).map((d) => ({ ...d, daysLeft: getDaysUntil(d.expiry) })),
    [docs]
  );
  const totalNotifs = pendingTripsCount + docAlerts.length;
  const isAdmin = role === 'admin';

  // Sign In state (blank by default)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showPass, setShowPass] = useState(false);

  const navGroups = [
    {
      group: 'OVERVIEW',
      items: [
        { id: 'dashboard', label: 'Command Center', short: 'Dashboard', icon: LayoutDashboard, badge: 0 }
      ]
    },
    {
      group: 'OPERATIONS',
      items: [
        { id: 'trips', label: 'Trip Logs', short: 'Trips', icon: MapPin, badge: ongoingTripsCount, badgeTone: 'emerald' }
      ]
    },
    {
      group: 'FINANCE',
      items: [
        { id: 'expenses', label: 'Financial Ledger', short: 'Expenses', icon: Receipt, badge: pendingTripsCount, badgeTone: 'amber' },
        { id: 'ledger', label: 'Ledger Book', short: 'Ledger', icon: BookOpen, badge: 0 },
        { id: 'driverPayments', label: 'Driver Payments', short: 'Payroll', icon: Wallet, badge: pendingDriverPayoutsCount, badgeTone: 'amber' }
      ]
    },
    {
      group: 'ASSETS',
      items: [
        { id: 'fleet', label: 'Fleet Management', short: 'Fleet', icon: Truck, badge: docAlerts.length, badgeTone: 'rose' },
        { id: 'gps', label: 'Live GPS Tracking', short: 'GPS', icon: Navigation, badge: 0 }
      ]
    }
  ];

  const flatNavItems = navGroups.flatMap((g) => g.items);
  const bottomNavItems = flatNavItems.filter((i) => ['dashboard', 'trips', 'expenses', 'fleet'].includes(i.id));
  const activeNavObj = flatNavItems.find((i) => i.id === activeView) || flatNavItems[0];
  const activeGroupObj = navGroups.find((g) => g.items.some((i) => i.id === activeView)) || navGroups[0];

  const handleViewChange = (id) => {
    setActiveView(id);
    setMobileMenuOpen(false);
  };

  const cardCls = dark ? 'bg-[#0F172A] border-[#1E293B] text-slate-100' : 'bg-white border-[#E2E8F0] text-slate-900';
  const headingText = dark ? 'text-white' : 'text-[#0B193C]';
  const mutedText = dark ? 'text-slate-400' : 'text-slate-500';
  const inputCls = dark ? 'bg-[#070D19] border-[#1E293B] text-white placeholder-slate-500' : 'bg-white border-[#E2E8F0] text-[#0B193C] placeholder-slate-400';

  const cmdActions = [
    ...flatNavItems.map((n) => ({ label: `Go to ${n.label}`, icon: n.icon, run: () => { handleViewChange(n.id); setCmdOpen(false); } })),
    { label: 'Manage Bank & UPI Details', icon: Landmark, run: () => { setBankDrawerOpen(true); setCmdOpen(false); } },
    { label: 'Switch Role (Admin / Staff)', icon: ShieldCheck, run: () => { const n = isAdmin ? 'staff' : 'admin'; setRole(n); showToast(`Switched to ${n.toUpperCase()} view`); setCmdOpen(false); } },
    { label: 'Toggle Dark / Light Theme', icon: dark ? Sun : Moon, run: () => { setDark(!dark); setCmdOpen(false); } },
    { label: 'Open Profile Settings', icon: User, run: () => { setProfileTab('profile'); setProfileModalOpen(true); setCmdOpen(false); } }
  ].filter((a) => !cmdQuery.trim() || a.label.toLowerCase().includes(cmdQuery.toLowerCase()));

  if (!isSignedIn) {
    const handleSignIn = async (e) => {
      e.preventDefault();
      setLoginError('');
      const emailInput = loginEmail.trim().toLowerCase();
      let dbUsers = null;
      let supabaseErrMsg = '';

      // Always fetch latest users from Supabase portal_users on sign-in
      try {
        const rawUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
        const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
        const isValidSupabaseUrl = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(rawUrl);

        if (supabase && isValidSupabaseUrl && anonKey) {
          const { data, error } = await supabase.from('portal_users').select('*');
          if (error) {
            supabaseErrMsg = error.message || 'Supabase query failed';
          } else if (Array.isArray(data) && data.length > 0) {
            dbUsers = data.map((u) => ({
              id: u.id,
              name: u.name || 'Portal User',
              email: u.email || '',
              password: u.password ?? '',
              role: u.role === 'admin' ? 'admin' : 'staff',
              phone: u.phone || '',
              designation: u.designation || '',
              avatarInitials: u.avatar_initials || (u.name || 'VT').slice(0, 2).toUpperCase(),
              active: u.active !== false
            }));
            setUsers(dbUsers);
          }
        }
      } catch (err) {
        supabaseErrMsg = err?.message || 'Network error';
      }

      const pool = dbUsers || users;
      const match =
        pool.find((u) => String(u.email || '').trim().toLowerCase() === emailInput) ||
        INITIAL_USERS.find((u) => String(u.email || '').trim().toLowerCase() === emailInput);
      if (!match) {
        const emails = pool.map((u) => u.email).filter(Boolean).join(', ');
        return setLoginError(
          `Account not found (${pool.length} account(s) loaded: ${emails || 'none'}${supabaseErrMsg ? `, DB: ${supabaseErrMsg}` : ''}).`
        );
      }
      const storedPass = String(match.password ?? '').trim();
      const enteredPass = String(loginPass ?? '').trim();
      if (storedPass && storedPass !== enteredPass) {
        return setLoginError(
          `Incorrect password for ${match.email}${supabaseErrMsg ? ` (DB notice: ${supabaseErrMsg})` : ''}.`
        );
      }
      setState((prev) => ({ ...prev, activeUserId: match.id, role: match.role }));
      setIsSignedIn(true);
      showToast(`Signed in as ${match.name} (${match.role.toUpperCase()})`);
    };

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#060E24] p-4 antialiased">
        <style>{PORTAL_STYLES}</style>
        <div className="vt-modal-enter w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-white">
          <div className="hidden md:flex flex-col justify-between p-10 bg-gradient-to-br from-[#060E24] via-[#0B193C] to-[#064E3B] text-white">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#059669] flex items-center justify-center font-display font-extrabold text-base">V</div>
                <div>
                  <div className="font-display text-xl font-extrabold tracking-wider">VELTRIX</div>
                  <div className="text-[10px] font-bold tracking-[0.26em] text-emerald-400">GROUP OPERATIONS</div>
                </div>
              </div>
            </div>
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-extrabold leading-tight">Executive Coal &amp; FTL Logistics Control</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Two-way synchronized dispatch, bank-linked financial ledger, partner settlements, fleet compliance alerts, and live GPS telemetry.
              </p>
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                  <div className="font-mono-num text-lg font-bold text-emerald-400">{fleet.length} Trucks</div>
                  <div className="text-[10px] text-slate-300 uppercase tracking-wider">Active Registry</div>
                </div>
                <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                  <div className="font-mono-num text-lg font-bold text-white">{trips.length} Dispatches</div>
                  <div className="text-[10px] text-slate-300 uppercase tracking-wider">Synced Trips</div>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
              Role-Based Access &bull; PIN &amp; Password Protected
            </div>
          </div>

          <div className="p-8 sm:p-10 bg-white text-slate-900">
            <div className="md:hidden mb-5">
              <div className="font-display text-2xl font-extrabold tracking-wider text-[#0B193C]">VELTRIX</div>
              <div className="text-[10px] font-bold tracking-[0.22em] text-[#059669]">GROUP OPERATIONS</div>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B193C] tracking-tight">Sign In</h1>
            <p className="text-xs text-slate-500 mt-1 mb-5">Authorized access for Admin and Staff accounts.</p>

            {loginError && (
              <div className="mb-4 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-[#E11D48]">{loginError}</div>
            )}

            <form onSubmit={handleSignIn} className="space-y-3.5" autoComplete="off">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="Enter your email address"
                    className="w-full pl-9 pr-3 py-2 text-sm font-medium border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#0B193C] text-[#0B193C]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-9 pr-10 py-2 text-sm font-medium border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#0B193C] text-[#0B193C]"
                  />
                  <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-3 top-2.5 text-slate-400 hover:text-[#0B193C]">{showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                </div>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0B193C] hover:bg-[#060E24] text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2">
                <LogIn className="w-4 h-4" /> Sign In to Portal
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen flex transition-colors duration-200 antialiased ${dark ? 'bg-[#070D19] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'}`}>
      <style>{PORTAL_STYLES}</style>

      {/* Grouped Collapsible Desktop Sidebar */}
      <aside className={`hidden lg:flex flex-col sticky top-0 h-screen transition-all duration-200 shrink-0 z-30 border-r bg-[#060E24] border-white/10 text-white ${sidebarCollapsed ? 'w-[70px]' : 'w-60'}`}>
        <div className="flex items-center justify-between px-4 h-14 border-b border-white/10">
          {!sidebarCollapsed ? (
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-md bg-[#059669] flex items-center justify-center font-display font-extrabold text-xs text-white">V</div>
              <div className="leading-none">
                <div className="font-display text-sm font-extrabold tracking-tight">VELTRIX</div>
                <div className="text-[9px] font-bold tracking-[0.2em] text-emerald-400 mt-0.5">GROUP OS</div>
              </div>
            </div>
          ) : (
            <div className="w-7 h-7 mx-auto rounded-md bg-[#059669] flex items-center justify-center font-display font-extrabold text-xs text-white">V</div>
          )}
          {!sidebarCollapsed && (
            <button onClick={() => setSidebarCollapsed(true)} className="p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-white" title="Collapse">
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <button onClick={() => setSidebarCollapsed(false)} className="mx-auto mt-3 p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-white" title="Expand">
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}

        <nav className="vt-scroll flex-1 p-2.5 space-y-4 overflow-y-auto mt-1">
          {navGroups.map((grp) => (
            <div key={grp.group} className="space-y-1">
              {!sidebarCollapsed && (
                <div className="px-3 text-[9px] font-bold uppercase tracking-[0.18em] text-slate-500">{grp.group}</div>
              )}
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                const badgeBg = item.badgeTone === 'rose' ? 'bg-[#E11D48]' : item.badgeTone === 'amber' ? 'bg-[#D97706]' : 'bg-[#059669]';
                return (
                  <button
                    key={item.id}
                    onClick={() => handleViewChange(item.id)}
                    className={`relative w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                      active ? 'bg-white/10 text-white font-semibold' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    } ${sidebarCollapsed ? 'justify-center px-2' : ''}`}
                    title={sidebarCollapsed ? item.label : undefined}
                  >
                    {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#10B981]" />}
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#10B981]' : 'text-slate-400'}`} />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!sidebarCollapsed && item.badge > 0 && (
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold text-white font-mono-num ${badgeBg}`}>{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}

          {/* Bank & UPI Quick Trigger in Sidebar */}
          <div className="space-y-1 pt-2 border-t border-white/10">
            {!sidebarCollapsed && (
              <div className="px-3 text-[9px] font-bold uppercase tracking-[0.18em] text-slate-500">BANK &amp; UPI</div>
            )}
            <button
              onClick={() => setBankDrawerOpen(true)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-white/5 hover:text-white ${sidebarCollapsed ? 'justify-center px-2' : ''}`}
              title="Bank & UPI Details"
            >
              <Landmark className="w-4 h-4 shrink-0 text-emerald-400" />
              {!sidebarCollapsed && <span className="truncate">Bank &amp; UPI Details</span>}
            </button>
          </div>
        </nav>

        <div className="p-2.5 border-t border-white/10 space-y-1">
          {!sidebarCollapsed && (
            <div className="px-3 py-1.5 rounded-lg bg-white/5 flex items-center gap-2 text-[10px] font-semibold text-slate-300">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" /> Two-Way Sync &bull; v3
            </div>
          )}
          <button
            onClick={() => { setIsSignedIn(false); showToast('Signed out securely'); }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:bg-rose-500/15 hover:text-rose-300 ${sidebarCollapsed ? 'justify-center' : ''}`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#060E24]/70" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-[#060E24] text-white h-full flex flex-col z-10 shadow-2xl">
            <div className="flex items-center justify-between px-4 h-14 border-b border-white/10">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-md bg-[#059669] flex items-center justify-center font-display font-extrabold text-xs">V</div>
                <span className="font-display text-sm font-extrabold">VELTRIX <span className="text-emerald-400">GROUP</span></span>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1.5 rounded-md hover:bg-white/10"><X className="w-4 h-4" /></button>
            </div>
            <nav className="flex-1 p-2.5 space-y-3 overflow-y-auto">
              {navGroups.map((grp) => (
                <div key={grp.group} className="space-y-1">
                  <div className="px-3 text-[9px] font-bold uppercase tracking-[0.18em] text-slate-500">{grp.group}</div>
                  {grp.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeView === item.id;
                    return (
                      <button key={item.id} onClick={() => handleViewChange(item.id)} className={`relative w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium ${active ? 'bg-white/10 text-white font-semibold' : 'text-slate-300 hover:bg-white/5'}`}>
                        {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#10B981]" />}
                        <span className="flex items-center gap-2.5"><Icon className={`w-4 h-4 ${active ? 'text-[#10B981]' : 'text-slate-400'}`} />{item.label}</span>
                        {item.badge > 0 && <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#059669] text-white font-mono-num">{item.badge}</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
              <div className="pt-2 border-t border-white/10">
                <button
                  onClick={() => { setMobileMenuOpen(false); setBankDrawerOpen(true); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-emerald-300 hover:bg-white/5"
                >
                  <Landmark className="w-4 h-4" /> Bank &amp; UPI Details
                </button>
              </div>
            </nav>
            <div className="p-3 border-t border-white/10">
              <button onClick={() => { setMobileMenuOpen(false); setIsSignedIn(false); }} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-rose-300 hover:bg-rose-500/15">
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-8">
        <header className={`sticky top-0 z-20 h-14 border-b px-3 sm:px-5 flex items-center justify-between gap-3 ${
          dark ? 'bg-[#0B1224]/95 border-[#1E293B] backdrop-blur-xs' : 'bg-white/95 border-[#E2E8F0] backdrop-blur-xs'
        }`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <button onClick={() => setMobileMenuOpen(true)} className={`lg:hidden p-1.5 rounded-lg ${dark ? 'text-white hover:bg-slate-800' : 'text-[#0B193C] hover:bg-slate-100'}`}>
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden lg:flex items-center gap-1.5 text-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{activeGroupObj.group}</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className={`font-display font-bold ${headingText}`}>{activeNavObj.label}</span>
            </div>
            <div className="lg:hidden flex items-center gap-1.5">
              <div className="w-6 h-6 rounded bg-[#0B193C] text-white flex items-center justify-center font-display font-extrabold text-[10px]">V</div>
              <span className={`font-display text-sm font-extrabold ${headingText}`}>VELTRIX</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => { setCmdOpen(true); setCmdQuery(''); }}
              className={`hidden md:flex items-center justify-between gap-3 px-3 py-1.5 rounded-lg border w-64 text-xs font-medium transition-colors ${
                dark ? 'bg-[#070D19] border-[#1E293B] text-slate-400 hover:border-emerald-500' : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-500 hover:border-[#0B193C]'
              }`}
            >
              <span className="flex items-center gap-2 truncate"><Search className="w-3.5 h-3.5" /> Search commands...</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-semibold border ${dark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-white border-[#E2E8F0] text-slate-500'}`}>⌘K</span>
            </button>

            <button
              onClick={() => { setDark(!dark); showToast(`Switched to ${dark ? 'Light' : 'Dark'} mode`); }}
              className={`p-1.5 rounded-lg border transition-colors ${dark ? 'bg-slate-800 border-slate-700 text-amber-400' : 'bg-white border-[#E2E8F0] text-[#0B193C] hover:bg-slate-50'}`}
              title="Toggle Light / Dark"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={() => { const n = isAdmin ? 'staff' : 'admin'; setRole(n); showToast(`Switched to ${n.toUpperCase()} view`); }}
              className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                isAdmin
                  ? (dark ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800' : 'bg-emerald-50 text-[#059669] border-emerald-200')
                  : (dark ? 'bg-amber-950/50 text-amber-400 border-amber-800/50' : 'bg-amber-50 text-[#D97706] border-amber-200')
              }`}
            >
              {isAdmin ? 'Admin' : 'Staff'}
            </button>

            <div className="relative">
              <button
                onClick={() => { setNotifOpen(!notifOpen); setProfileOpen(false); }}
                className={`relative p-1.5 rounded-lg border ${dark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-white border-[#E2E8F0] text-[#0B193C] hover:bg-slate-50'}`}
              >
                <Bell className="w-4 h-4" />
                {totalNotifs > 0 && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#E11D48]" />}
              </button>
              {notifOpen && (
                <div className={`absolute right-0 mt-2 w-80 rounded-xl border shadow-xl p-3 z-40 space-y-2 ${cardCls}`}>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-500/15">
                    <span className="text-[11px] font-bold uppercase tracking-wider">Alerts ({totalNotifs})</span>
                    <button onClick={() => setNotifOpen(false)} className="text-slate-400 hover:text-[#059669]"><X className="w-3.5 h-3.5" /></button>
                  </div>
                  {pendingTripsCount > 0 && (
                    <button onClick={() => { setNotifOpen(false); handleViewChange('trips'); }} className={`w-full text-left p-2.5 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-amber-50/70 border-amber-200'}`}>
                      <div className="text-xs font-semibold text-[#D97706]">{pendingTripsCount} Unpaid Trip Bills</div>
                      <div className="text-[11px] text-slate-500">Click to open Trip Logs &amp; reconcile</div>
                    </button>
                  )}
                  {docAlerts.map((d) => (
                    <button key={d.id} onClick={() => { setNotifOpen(false); handleViewChange('fleet'); }} className={`w-full text-left p-2.5 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-rose-50/60 border-rose-200'}`}>
                      <div className="text-xs font-semibold text-[#E11D48] font-mono-num">{d.plate} &bull; {d.type}</div>
                      <div className="text-[11px] text-slate-500">{d.daysLeft < 0 ? `Expired ${Math.abs(d.daysLeft)} days ago` : `Expires in ${d.daysLeft} days`}</div>
                    </button>
                  ))}
                  {totalNotifs === 0 && <div className="text-xs text-slate-400 py-4 text-center">All clear. No pending alerts.</div>}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                onClick={() => { setProfileOpen(!profileOpen); setNotifOpen(false); }}
                className="w-8 h-8 rounded-lg bg-[#0B193C] text-white flex items-center justify-center font-display text-xs font-extrabold tracking-tight hover:opacity-90"
                title={activeUser.name}
              >
                {activeUser.avatarInitials || activeUser.name.slice(0, 2).toUpperCase()}
              </button>
              {profileOpen && (
                <div className={`absolute right-0 mt-2 w-64 rounded-xl border shadow-2xl p-2 z-40 ${dark ? 'bg-[#0F172A] border-[#1E293B] text-slate-100' : 'bg-white border-[#E2E8F0] text-slate-900'}`}>
                  <div className="px-3 py-2.5 border-b border-slate-500/15 mb-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold uppercase truncate">{activeUser.name}</div>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${isAdmin ? 'bg-emerald-500/15 text-[#059669]' : 'bg-amber-500/15 text-[#D97706]'}`}>{activeUser.role}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{activeUser.email}</div>
                    <div className="text-[10px] font-medium text-slate-400 mt-1">{activeUser.designation}</div>
                  </div>
                  <button onClick={() => { setProfileOpen(false); setBankDrawerOpen(true); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                    <Landmark className="w-3.5 h-3.5 text-[#059669]" /> Bank &amp; UPI Details
                  </button>
                  <button onClick={() => { setProfileOpen(false); setProfileTab('profile'); setProfileModalOpen(true); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                    <User className="w-3.5 h-3.5 text-[#059669]" /> Profile Settings
                  </button>
                  {isAdmin && (
                    <button onClick={() => { setProfileOpen(false); setProfileTab('users'); setProfileModalOpen(true); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                      <Users className="w-3.5 h-3.5 text-blue-500" /> Manage Users ({users.length})
                    </button>
                  )}
                  <button onClick={() => { setProfileOpen(false); const n = isAdmin ? 'staff' : 'admin'; setRole(n); showToast(`Switched to ${n.toUpperCase()} view`); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                    <ShieldCheck className="w-3.5 h-3.5 text-slate-500" /> Switch to {isAdmin ? 'Staff / Munshi' : 'Admin'}
                  </button>
                  <div className="my-1 border-t border-slate-500/15" />
                  <button onClick={() => { setProfileOpen(false); setIsSignedIn(false); }} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#E11D48] hover:bg-rose-500/10">
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto p-3 sm:p-4">
          <div key={activeView} className="vt-view-enter">
            {activeView === 'dashboard' && (
              <DashboardView
                trips={trips} setTrips={setTrips} fleet={fleet} banks={banks} docs={docs}
                isAdmin={isAdmin} dark={dark} cardCls={cardCls} headingText={headingText} mutedText={mutedText}
                showToast={showToast}
              />
            )}
            {activeView === 'trips' && (
              <TripsView
                trips={trips} setTrips={setTrips} fleet={fleet} ledger={ledger} setLedger={setLedger}
                banks={banks} setBanks={setBanks} isAdmin={isAdmin}
                dark={dark} cardCls={cardCls} headingText={headingText} mutedText={mutedText} inputCls={inputCls}
                askPin={askPin} showToast={showToast}
              />
            )}
            {activeView === 'expenses' && (
              <ExpensesView
                banks={banks} setBanks={setBanks} fleet={fleet} ledger={ledger} setLedger={setLedger}
                trips={trips} setTrips={setTrips} upiConfig={upiConfig} setUpiConfig={setUpiConfig}
                openBankDrawer={() => setBankDrawerOpen(true)}
                isAdmin={isAdmin} dark={dark} cardCls={cardCls} headingText={headingText} mutedText={mutedText} inputCls={inputCls}
                askPin={askPin} showToast={showToast}
              />
            )}
            {activeView === 'ledger' && (
              <LedgerBookView
                ledger={ledger} setLedger={setLedger} banks={banks} fleet={fleet} trips={trips} setTrips={setTrips}
                dark={dark} cardCls={cardCls} headingText={headingText} mutedText={mutedText} inputCls={inputCls}
                showToast={showToast}
              />
            )}
            {activeView === 'driverPayments' && (
              <DriverPaymentsView
                drivers={drivers} trips={trips} banks={banks} setBanks={setBanks}
                driverPayouts={driverPayouts || []} setDriverPayouts={setDriverPayouts}
                setLedger={setLedger} isAdmin={isAdmin}
                dark={dark} cardCls={cardCls} headingText={headingText} mutedText={mutedText} inputCls={inputCls}
                askPin={askPin} showToast={showToast}
              />
            )}
            {activeView === 'fleet' && (
              <FleetView
                fleet={fleet} setFleet={setFleet} drivers={drivers} setDrivers={setDrivers}
                docs={docs} setDocs={setDocs} maintLogs={maintLogs} setMaintLogs={setMaintLogs}
                trips={trips} setLedger={setLedger} banks={banks} setBanks={setBanks} isAdmin={isAdmin}
                dark={dark} cardCls={cardCls} headingText={headingText} mutedText={mutedText} inputCls={inputCls}
                askPin={askPin} showToast={showToast}
              />
            )}
            {activeView === 'gps' && (
              <LiveGpsView
                fleet={fleet} trips={trips} gpsData={gpsData} setGpsData={setGpsData}
                dark={dark} cardCls={cardCls} headingText={headingText} mutedText={mutedText} inputCls={inputCls}
                showToast={showToast}
              />
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className={`lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t px-1 py-1.5 flex items-center justify-around ${
        dark ? 'bg-[#0B1224] border-[#1E293B]' : 'bg-white border-[#E2E8F0]'
      }`}>
        {bottomNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleViewChange(item.id)}
              className={`relative flex flex-col items-center gap-0.5 flex-1 py-1 rounded-lg ${
                active ? (dark ? 'text-[#10B981]' : 'text-[#0B193C]') : 'text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[9px] font-bold uppercase tracking-wider">{item.short}</span>
              {active && <span className="absolute -top-1.5 w-6 h-0.5 rounded-full bg-[#059669]" />}
            </button>
          );
        })}
      </nav>

      {/* Bank & UPI Side Drawer */}
      <BankAndUpiDrawer
        open={bankDrawerOpen}
        onClose={() => setBankDrawerOpen(false)}
        banks={banks}
        setBanks={setBanks}
        upiConfig={upiConfig}
        setUpiConfig={setUpiConfig}
        dark={dark}
        inputCls={inputCls}
        askPin={askPin}
        isAdmin={isAdmin}
        showToast={showToast}
      />

      {/* Command Palette (Ctrl+K / Cmd+K) */}
      {cmdOpen && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center pt-16 sm:pt-24 bg-[#060E24]/65 backdrop-blur-xs p-4" onClick={(e) => e.target === e.currentTarget && setCmdOpen(false)}>
          <div className={`vt-modal-enter w-full max-w-lg rounded-xl border shadow-2xl overflow-hidden ${cardCls}`}>
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-500/15">
              <Command className="w-4 h-4 text-[#059669]" />
              <input
                autoFocus value={cmdQuery} onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Type a command or section..."
                className="w-full bg-transparent text-sm font-medium focus:outline-none"
              />
              <button onClick={() => setCmdOpen(false)} className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-slate-500/30 text-slate-400">ESC</button>
            </div>
            <div className="vt-scroll max-h-80 overflow-y-auto p-2 space-y-0.5">
              {cmdActions.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">No matching commands found.</div>
              ) : (
                cmdActions.map((act, idx) => {
                  const Icon = act.icon;
                  return (
                    <button key={idx} onClick={act.run} className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-xs font-medium ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                      <span className="flex items-center gap-2.5"><Icon className="w-4 h-4 text-[#059669]" /><span>{act.label}</span></span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Profile & Users Modal */}
      <ProfileSettingsModal
        open={profileModalOpen} onClose={() => setProfileModalOpen(false)} initialTab={profileTab}
        activeUser={activeUser} users={users} setUsers={setUsers}
        securityPin={securityPin} setSecurityPin={setSecurityPin} isAdmin={isAdmin}
        dark={dark} inputCls={inputCls} showToast={showToast}
      />

      {/* PIN / Password Verification Modal */}
      <PinModal
        open={pinDialog.open} title={pinDialog.title} message={pinDialog.message}
        expectedPin={securityPin} expectedPassword={activeUser?.password || 'admin'} dark={dark}
        onClose={() => setPinDialog({ open: false, title: '', message: '', onConfirm: null })}
        onConfirm={() => { const cb = pinDialog.onConfirm; setPinDialog({ open: false, title: '', message: '', onConfirm: null }); cb?.(); }}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-[150] flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#060E24] text-white text-xs font-semibold shadow-xl border border-white/10">
          {toast.type === 'danger' ? <AlertCircle className="w-4 h-4 text-rose-400" /> : <CheckCircle2 className="w-4 h-4 text-[#10B981]" />}
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3B. BANK DETAILS & UPI QR SIDE DRAWER
// ============================================================================
function BankAndUpiDrawer({ open, onClose, banks, setBanks, upiConfig, setUpiConfig, dark, inputCls, askPin, isAdmin, showToast }) {
  const [drawerTab, setDrawerTab] = useState('banks');
  const [editingBankId, setEditingBankId] = useState(null);
  const [bankForm, setBankForm] = useState({ name: '', accountNo: '', ifsc: '', branch: '', balance: '' });
  const [upiIdInput, setUpiIdInput] = useState(upiConfig?.id || 'veltrix@ybl');
  const [upiQrPreview, setUpiQrPreview] = useState(upiConfig?.qrDataUrl || '');
  const [copiedUpi, setCopiedUpi] = useState(false);

  useEffect(() => {
    if (open) {
      setUpiIdInput(upiConfig?.id || 'veltrix@ybl');
      setUpiQrPreview(upiConfig?.qrDataUrl || '');
    }
  }, [open, upiConfig]);

  if (!open) return null;

  const resetBankForm = () => {
    setEditingBankId(null);
    setBankForm({ name: '', accountNo: '', ifsc: '', branch: '', balance: '' });
  };

  const handleSaveBank = (e) => {
    e.preventDefault();
    if (!isAdmin) return showToast('Only Admin can modify bank details', 'danger');
    const ac = bankForm.accountNo.replace(/\s+/g, '');
    const payload = {
      name: bankForm.name.trim(),
      accountNo: ac,
      last4: ac.slice(-4),
      ifsc: bankForm.ifsc.trim().toUpperCase(),
      branch: bankForm.branch.trim(),
      balance: Number(bankForm.balance) || 0
    };
    if (editingBankId) {
      setBanks((prev) => prev.map((b) => (b.id === editingBankId ? { ...b, ...payload } : b)));
      showToast('Bank account updated');
    } else {
      setBanks((prev) => [...prev, { id: 'B-' + Date.now(), ...payload }]);
      showToast('Bank account added');
    }
    resetBankForm();
  };

  const handleEditBank = (b) => {
    if (!isAdmin) return showToast('Only Admin can edit bank details', 'danger');
    setEditingBankId(b.id);
    setBankForm({
      name: b.name || '',
      accountNo: b.accountNo || '',
      ifsc: b.ifsc || '',
      branch: b.branch || '',
      balance: b.balance ?? ''
    });
  };

  const handleQrUpload = (e) => {
    if (!isAdmin) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUpiQrPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveUpi = (e) => {
    e.preventDefault();
    if (!isAdmin) return showToast('Only Admin can update UPI ID & QR', 'danger');
    setUpiConfig({ id: upiIdInput.trim() || 'veltrix@ybl', qrDataUrl: upiQrPreview });
    showToast('UPI ID & QR saved');
  };

  const fieldLabel = 'block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1';
  const fieldInput = `w-full px-3 py-2 text-xs font-semibold rounded-xl border focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 ${inputCls}`;

  const node = (
    <div className="fixed inset-0 z-[105] flex justify-end bg-[#060E24]/65 backdrop-blur-xs" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`vt-modal-enter w-full max-w-md h-full flex flex-col border-l shadow-2xl ${dark ? 'bg-[#0F172A] border-[#1E293B] text-slate-100' : 'bg-white border-slate-200 text-slate-900'}`}>
        <div className={`px-5 py-4 border-b flex items-center justify-between ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-slate-50 border-slate-200'}`}>
          <div>
            <h2 className="font-display text-base font-extrabold">Bank &amp; UPI Details</h2>
            <p className="text-[11px] text-slate-500">Add or edit bank accounts, IFSC, branch &amp; UPI QR</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-500/15"><X className="w-5 h-5" /></button>
        </div>

        <div className="px-5 pt-3">
          <div className={`grid grid-cols-2 gap-1 p-1 rounded-xl border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-slate-100 border-slate-200'}`}>
            <button onClick={() => setDrawerTab('banks')} className={`py-2 rounded-lg text-[11px] font-bold uppercase flex items-center justify-center gap-1.5 ${drawerTab === 'banks' ? 'bg-[#0B193C] text-white' : 'text-slate-500'}`}>
              <Landmark className="w-3.5 h-3.5" /> Banks ({banks.length})
            </button>
            <button onClick={() => setDrawerTab('upi')} className={`py-2 rounded-lg text-[11px] font-bold uppercase flex items-center justify-center gap-1.5 ${drawerTab === 'upi' ? 'bg-[#0B193C] text-white' : 'text-slate-500'}`}>
              <QrCode className="w-3.5 h-3.5" /> UPI ID &amp; QR
            </button>
          </div>
        </div>

        <div className="vt-scroll flex-1 overflow-y-auto p-5 space-y-4">
          {drawerTab === 'banks' ? (
            <>
              <div className="space-y-2">
                {banks.length === 0 ? (
                  <div className="text-center text-xs text-slate-400 py-4 border border-dashed rounded-xl border-slate-500/20">No bank accounts added yet.</div>
                ) : (
                  banks.map((b) => (
                    <div key={b.id} className={`p-3 rounded-xl border space-y-1.5 ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-slate-200'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold">{b.name}</div>
                          <div className="text-[11px] font-mono-num text-slate-500">A/c: {b.accountNo || `••${b.last4}`}</div>
                          {(b.ifsc || b.branch) && (
                            <div className="text-[10px] text-slate-400 font-mono-num mt-0.5">
                              {b.ifsc ? `IFSC: ${b.ifsc}` : ''}{b.ifsc && b.branch ? ' • ' : ''}{b.branch ? `Branch: ${b.branch}` : ''}
                            </div>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-mono-num font-bold text-[#059669]">{inr(b.balance)}</div>
                          {isAdmin && (
                            <div className="flex items-center justify-end gap-1 mt-1">
                              <button onClick={() => handleEditBank(b)} className="p-1 rounded border border-slate-500/20 text-slate-400 hover:text-[#0B193C]" title="Edit Bank"><Pencil className="w-3 h-3" /></button>
                              <button onClick={() => askPin('Delete Bank?', `Remove ${b.name}?`, () => { setBanks((prev) => prev.filter((x) => x.id !== b.id)); showToast('Bank removed', 'danger'); })} className="p-1 rounded border border-rose-500/20 text-[#E11D48]" title="Delete Bank"><Trash2 className="w-3 h-3" /></button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {isAdmin ? (
                <form onSubmit={handleSaveBank} className={`p-3.5 rounded-xl border space-y-2.5 ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider">{editingBankId ? 'Edit Bank Account' : 'Add New Bank Account'}</span>
                    {editingBankId && <button type="button" onClick={resetBankForm} className="text-[10px] font-bold text-[#E11D48]">Cancel Edit</button>}
                  </div>
                  <div>
                    <label className={fieldLabel}>Bank Name</label>
                    <input required value={bankForm.name} onChange={(e) => setBankForm({ ...bankForm, name: e.target.value })} placeholder="e.g. HDFC Bank / SBI" className={fieldInput} />
                  </div>
                  <div>
                    <label className={fieldLabel}>Account Number</label>
                    <input required value={bankForm.accountNo} onChange={(e) => setBankForm({ ...bankForm, accountNo: e.target.value })} placeholder="Full Account Number" className={`font-mono-num ${fieldInput}`} />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className={fieldLabel}>IFSC Code</label>
                      <input value={bankForm.ifsc} onChange={(e) => setBankForm({ ...bankForm, ifsc: e.target.value })} placeholder="HDFC0001234" className={`font-mono-num uppercase ${fieldInput}`} />
                    </div>
                    <div>
                      <label className={fieldLabel}>Branch</label>
                      <input value={bankForm.branch} onChange={(e) => setBankForm({ ...bankForm, branch: e.target.value })} placeholder="Branch Name" className={fieldInput} />
                    </div>
                  </div>
                  <div>
                    <label className={fieldLabel}>Balance (₹)</label>
                    <input type="number" required value={bankForm.balance} onChange={(e) => setBankForm({ ...bankForm, balance: e.target.value })} placeholder="0" className={`font-mono-num ${fieldInput}`} />
                  </div>
                  <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0B193C] text-white text-xs font-bold uppercase tracking-wider">
                    {editingBankId ? 'Update Bank Details' : 'Save Bank Account'}
                  </button>
                </form>
              ) : (
                <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs font-semibold text-[#D97706] flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Only Admin can add, edit, or delete bank accounts.</span>
                </div>
              )}
            </>
          ) : (
            <form onSubmit={handleSaveUpi} className="space-y-4">
              <div className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col items-center shadow-sm text-center">
                {upiQrPreview ? (
                  <img src={upiQrPreview} alt="UPI QR" className="w-52 h-52 object-contain rounded-lg" />
                ) : (
                  <img
                    src="/VelrtixQR.png"
                    alt="M/S Veltrix UPI QR Code"
                    className="w-52 h-52 object-contain rounded-lg"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      const fb = e.currentTarget.nextElementSibling;
                      if (fb) fb.style.display = 'flex';
                    }}
                  />
                )}
                <div className="hidden w-48 h-48 flex-col items-center justify-center text-slate-400">
                  <QrCode className="w-24 h-24 text-[#0B193C]" />
                  <span className="text-[10px] font-semibold mt-2">Upload a QR image below</span>
                </div>
                <div className="font-display text-xs font-extrabold text-[#0B193C] mt-2">M/S VELTRIX</div>
                <div className="text-[11px] font-mono-num text-slate-500">{upiIdInput || 'veltrix@ybl'}</div>
              </div>

              <div>
                <label className={fieldLabel}>UPI ID</label>
                <div className="flex gap-2">
                  <input required disabled={!isAdmin} value={upiIdInput} onChange={(e) => setUpiIdInput(e.target.value)} placeholder="veltrix@ybl" className={`font-mono-num ${fieldInput} ${!isAdmin ? 'opacity-65 cursor-not-allowed' : ''}`} />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(upiIdInput || 'veltrix@ybl');
                      setCopiedUpi(true);
                      showToast('Copied UPI ID');
                      setTimeout(() => setCopiedUpi(false), 1800);
                    }}
                    className="px-3 rounded-xl border border-emerald-500/40 text-[#059669] text-xs font-bold shrink-0"
                  >
                    {copiedUpi ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isAdmin ? (
                <>
                  <div>
                    <label className={fieldLabel}>Upload QR Code Image</label>
                    <label className={`w-full py-2.5 px-3 rounded-xl border border-dashed cursor-pointer flex items-center justify-center gap-2 text-xs font-bold ${dark ? 'border-slate-700 bg-[#070D19] hover:border-emerald-500' : 'border-slate-300 bg-slate-50 hover:border-[#0B193C]'}`}>
                      <Upload className="w-4 h-4 text-[#059669]" />
                      <span>{upiQrPreview ? 'Change Uploaded QR Image' : 'Choose QR Image (PNG / JPG)'}</span>
                      <input type="file" accept="image/*" onChange={handleQrUpload} className="hidden" />
                    </label>
                    {upiQrPreview && (
                      <button type="button" onClick={() => setUpiQrPreview('')} className="text-[11px] font-semibold text-[#E11D48] mt-1.5 hover:underline">
                        Remove uploaded QR (use default)
                      </button>
                    )}
                  </div>

                  <button type="submit" className="w-full py-3 rounded-xl bg-[#059669] hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider">
                    Save UPI ID &amp; QR
                  </button>
                </>
              ) : (
                <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs font-semibold text-[#D97706] flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Only Admin can edit the UPI ID or upload a QR code.</span>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
}

// ============================================================================
// 4. COMMAND CENTER (DASHBOARD)
// ============================================================================
function DashboardView({ trips, setTrips, fleet, banks, docs, isAdmin, dark, cardCls, headingText, mutedText, showToast }) {
  const [filterMode, setFilterMode] = useState('all');
  const months = useMemo(() => [...new Set(trips.map((t) => getMonthKey(t.date)))].sort().reverse(), [trips]);
  const [selectedMonth, setSelectedMonth] = useState(months[0] || getTodayLocalIso().slice(0, 7));
  const [pendingModalOpen, setPendingModalOpen] = useState(false);
  const [aiAnswer, setAiAnswer] = useState('');

  const filteredTrips = useMemo(
    () => (filterMode === 'month' ? trips.filter((t) => getMonthKey(t.date) === selectedMonth) : trips),
    [trips, filterMode, selectedMonth]
  );

  const metrics = useMemo(() => {
    const revenue = filteredTrips.reduce((s, t) => s + (Number(t.totalFare) || 0), 0);
    const expense = filteredTrips.reduce((s, t) => s + getTripTotalExp(t), 0);
    const profit = revenue - expense;
    const totalTons = filteredTrips.reduce((s, t) => s + (Number(t.loadQty) || 0), 0);
    const revPerTon = totalTons > 0 ? revenue / totalTons : 0;
    const avgProfitPerTrip = filteredTrips.length > 0 ? profit / filteredTrips.length : 0;
    const fuel = filteredTrips.reduce((s, t) => s + (t.expenses || []).filter((e) => /diesel|fuel/i.test(e.category)).reduce((a, b) => a + Number(b.amount || 0), 0), 0);
    const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
    const fuelRatio = revenue > 0 ? (fuel / revenue) * 100 : 0;
    const pendingTrips = trips.filter((t) => getTripPending(t) > 0);
    const totalPending = pendingTrips.reduce((s, t) => s + getTripPending(t), 0);
    const totalBank = banks.reduce((s, b) => s + (Number(b.balance) || 0), 0);
    const coveragePct = totalPending > 0 ? Math.round((totalBank / totalPending) * 100) : 100;
    const activeTrucks = fleet.filter((f) => f.status !== 'maintenance').length;
    const idleTrucks = fleet.filter((f) => f.status === 'active').length;

    const catTotals = {};
    filteredTrips.forEach((t) => (t.expenses || []).forEach((e) => {
      const k = (e.category || 'OTHER').toUpperCase();
      catTotals[k] = (catTotals[k] || 0) + (Number(e.amount) || 0);
    }));
    const catPie = Object.entries(catTotals).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }));

    const byRoute = {}, byClient = {};
    filteredTrips.forEach((t) => {
      const route = `${t.origin} → ${t.destination}`;
      const p = (Number(t.totalFare) || 0) - getTripTotalExp(t);
      byRoute[route] = byRoute[route] || { route, client: t.client, trips: 0, rev: 0, profit: 0 };
      byRoute[route].trips += 1; byRoute[route].rev += Number(t.totalFare) || 0; byRoute[route].profit += p;

      byClient[t.client] = byClient[t.client] || { client: t.client, profit: 0, pending: 0, trips: 0 };
      byClient[t.client].profit += p; byClient[t.client].pending += getTripPending(t); byClient[t.client].trips += 1;
    });

    const routeMatrix = Object.values(byRoute).sort((a, b) => b.profit - a.profit);
    const topRoute = routeMatrix[0];
    const topClient = Object.values(byClient).sort((a, b) => b.profit - a.profit)[0];
    const topDebtor = Object.values(byClient).sort((a, b) => b.pending - a.pending)[0];
    const lossTrips = filteredTrips.filter((t) => (Number(t.totalFare) || 0) - getTripTotalExp(t) < 0);

    const healthScore = Math.min(
      100,
      Math.max(35, Math.round(Math.min(40, (margin / 65) * 40) + (fuelRatio <= 30 ? 30 : 18) + (coveragePct >= 100 ? 20 : 10) + (lossTrips.length === 0 ? 10 : 0)))
    );

    const alerts = [];
    if (lossTrips.length > 0) alerts.push({ tone: 'rose', text: `${lossTrips.length} loss-making trip(s) detected.` });
    if (fuelRatio > 35) alerts.push({ tone: 'amber', text: `Fuel ratio at ${fuelRatio.toFixed(1)}% (target ≤35%).` });
    if (topDebtor && topDebtor.pending > 0) alerts.push({ tone: 'amber', text: `Top Debtor: ${topDebtor.client} owes ${inr(topDebtor.pending)}.` });
    if (idleTrucks > 0) alerts.push({ tone: 'slate', text: `${idleTrucks} truck(s) currently idle/available for dispatch.` });
    if (alerts.length === 0) alerts.push({ tone: 'emerald', text: 'All corridors profitable and collections healthy.' });

    return {
      revenue, expense, profit, revPerTon, avgProfitPerTrip, fuel, margin, fuelRatio,
      pendingTrips, totalPending, totalBank, coveragePct, activeTrucks, idleTrucks,
      catPie, routeMatrix, topRoute, topClient, topDebtor, healthScore, alerts
    };
  }, [filteredTrips, trips, banks, fleet]);

  const composedData = useMemo(() => {
    const byMonth = {};
    trips.forEach((t) => {
      const mk = getMonthKey(t.date);
      if (!byMonth[mk]) byMonth[mk] = { name: getMonthLabel(mk).split(' ')[0], Revenue: 0, Expense: 0, Profit: 0 };
      const rev = Number(t.totalFare) || 0;
      const exp = getTripTotalExp(t);
      byMonth[mk].Revenue += rev;
      byMonth[mk].Expense += exp;
      byMonth[mk].Profit += rev - exp;
    });
    return Object.entries(byMonth).sort((a, b) => a[0].localeCompare(b[0])).map(([, v]) => v);
  }, [trips]);

  const handleAskAi = (topic) => {
    if (topic === 'route') setAiAnswer(metrics.topRoute ? `Best Route: ${metrics.topRoute.route} generated ${inr(metrics.topRoute.profit)} profit across ${metrics.topRoute.trips} trip(s).` : 'No route data.');
    else if (topic === 'collect') setAiAnswer(metrics.totalPending > 0 && metrics.topDebtor ? `Top Pending Client: Follow up with ${metrics.topDebtor.client} for ${inr(metrics.topDebtor.pending)} due.` : 'All bills are settled.');
    else if (topic === 'save') setAiAnswer(`Current margin is ${metrics.margin.toFixed(1)}% with fuel at ${metrics.fuelRatio.toFixed(1)}%. Prioritize ${metrics.topRoute?.route || 'top coal corridors'} and dispatch ${metrics.idleTrucks} idle truck(s).`);
    else setAiAnswer(`Cash Health: Bank liquidity is ${inr(metrics.totalBank)} vs ${inr(metrics.totalPending)} receivables (${metrics.coveragePct}% coverage).`);
  };

  const gaugeCirc = 2 * Math.PI * 20;
  const gaugeOffset = gaugeCirc - (metrics.healthScore / 100) * gaugeCirc;

  return (
    <div className="space-y-4">
      <div className={`rounded-xl border border-t-[3px] border-t-[#0B193C] p-4 flex flex-wrap items-center justify-between gap-3 ${cardCls}`}>
        <div>
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#059669] mb-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" /> Executive Telemetry Live
          </div>
          <h1 className={`font-display text-lg font-extrabold tracking-tight ${headingText}`}>Command Center</h1>
          <p className={`text-[11px] ${mutedText}`}>Real-time coal &amp; FTL revenue intelligence, bank liquidity &amp; AI fleet advisor.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className={`inline-flex p-0.5 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-slate-100 border-[#E2E8F0]'}`}>
            {['all', 'month'].map((m) => (
              <button key={m} onClick={() => setFilterMode(m)} className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase ${filterMode === m ? 'bg-[#0B193C] text-white' : 'text-slate-500'}`}>
                {m === 'all' ? 'All Time' : 'Month-Wise'}
              </button>
            ))}
          </div>
          {filterMode === 'month' && (
            <SelectDropdown
              compact
              value={selectedMonth}
              onChange={setSelectedMonth}
              options={months.map((m) => ({ value: m, label: getMonthLabel(m) }))}
              dark={dark}
              className="w-36"
            />
          )}
          <button onClick={() => { downloadCSV('veltrix-report.csv', ['TripID', 'Date', 'Plate', 'Client', 'Fare', 'Expense', 'Profit'], filteredTrips.map((t) => [t.id, t.date, t.plate, t.client, t.totalFare, getTripTotalExp(t), t.totalFare - getTripTotalExp(t)])); showToast('Report CSV exported'); }} className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 ${dark ? 'bg-[#070D19] border-[#1E293B] text-slate-200' : 'bg-white border-[#E2E8F0] text-[#0B193C]'}`}>
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button onClick={() => window.print()} className="h-8 px-2.5 rounded-lg bg-[#0B193C] text-white text-[11px] font-semibold flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className={`rounded-xl border p-3 ${cardCls}`}>
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>Total Revenue</span><IndianRupee className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className={`font-display font-mono-num text-base font-extrabold mt-1 ${headingText}`}>{inr(metrics.revenue)}</div>
          <div className="text-[10px] text-slate-400 mt-0.5 font-mono-num">{inr(metrics.revPerTon)}/MT avg</div>
        </div>

        <div className={`rounded-xl border p-3 ${cardCls}`}>
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>Net Profit</span><TrendingUp className="w-3.5 h-3.5 text-[#059669]" />
          </div>
          <div className="font-display font-mono-num text-base font-extrabold mt-1 text-[#059669]">{inr(metrics.profit)}</div>
          <div className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-500/15 text-[#059669] font-mono-num">{metrics.margin.toFixed(1)}% margin</div>
        </div>

        <button onClick={() => setPendingModalOpen(true)} className={`text-left rounded-xl border border-l-[3px] border-l-[#D97706] p-3 transition-colors ${dark ? 'hover:bg-slate-900' : 'hover:bg-amber-50/40'} ${cardCls}`}>
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#D97706]">
            <span>Receivables</span><Wallet className="w-3.5 h-3.5 text-[#D97706]" />
          </div>
          <div className="font-display font-mono-num text-base font-extrabold mt-1 text-[#D97706]">{inr(metrics.totalPending)}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">{metrics.pendingTrips.length} open &bull; Tap audit</div>
        </button>

        <div className={`rounded-xl border p-3 ${cardCls}`}>
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>Fleet Util.</span><Truck className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className={`font-display font-mono-num text-base font-extrabold mt-1 ${headingText}`}>{metrics.activeTrucks}/{fleet.length}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">{metrics.idleTrucks} idle / available</div>
        </div>

        <div className={`rounded-xl border p-3 ${cardCls}`}>
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>Bank Liquidity</span><Landmark className="w-3.5 h-3.5 text-[#059669]" />
          </div>
          <div className="font-display font-mono-num text-base font-extrabold mt-1 text-[#059669]">{inr(metrics.totalBank)}</div>
          <div className="text-[10px] text-slate-400 mt-0.5 font-mono-num">{metrics.coveragePct}% due cover</div>
        </div>

        <div className={`rounded-xl border p-3 ${cardCls}`}>
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>Avg / Trip</span><Activity className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className={`font-display font-mono-num text-base font-extrabold mt-1 ${headingText}`}>{inr(metrics.avgProfitPerTrip)}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">{filteredTrips.length} trips in view</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <section className={`lg:col-span-7 rounded-xl border p-4 ${cardCls}`}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Monthly Revenue vs Expense &amp; Net Profit</h2>
            <div className="flex items-center gap-3 text-[10px] font-semibold text-slate-400">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-[#0B193C]" />Rev</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-slate-400" />Exp</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#059669]" />Profit</span>
            </div>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={composedData}>
                <CartesianGrid strokeDasharray="3 3" stroke={dark ? '#1E293B' : '#E2E8F0'} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v) => inr(v)} contentStyle={{ borderRadius: 8, background: dark ? '#0F172A' : '#fff', borderColor: dark ? '#1E293B' : '#E2E8F0', fontSize: 11 }} />
                <Bar dataKey="Revenue" fill="#0B193C" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Expense" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                <Line type="monotone" dataKey="Profit" stroke="#059669" strokeWidth={2.5} dot={{ r: 3.5, fill: '#059669' }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className={`lg:col-span-5 rounded-xl border p-4 flex flex-col ${cardCls}`}>
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Expense Mix Breakdown</h2>
            <span className="text-[10px] font-mono-num font-bold text-slate-400">{metrics.catPie.length} categories</span>
          </div>
          {metrics.catPie.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400 h-56">No expenses logged</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center flex-1">
              <div className="relative h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={metrics.catPie} dataKey="value" nameKey="name" innerRadius={48} outerRadius={70} paddingAngle={2} stroke="none">
                      {metrics.catPie.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Pie>
                    <Tooltip
                      formatter={(v, name) => {
                        const pct = metrics.expense > 0 ? ((v / metrics.expense) * 100).toFixed(1) : '0.0';
                        return [`${inr(v)} (${pct}%)`, name];
                      }}
                      contentStyle={{ borderRadius: 8, background: dark ? '#0F172A' : '#fff', borderColor: dark ? '#1E293B' : '#E2E8F0', fontSize: 11 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Total Spend</span>
                  <span className={`font-display font-mono-num text-sm font-extrabold ${headingText}`}>{inr(metrics.expense)}</span>
                </div>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto vt-scroll pr-1">
                {metrics.catPie.map((item, i) => {
                  const pct = metrics.expense > 0 ? ((item.value / metrics.expense) * 100).toFixed(0) : 0;
                  return (
                    <div key={item.name} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="flex items-center gap-1.5 font-semibold truncate">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="font-mono-num font-bold shrink-0 ml-2">
                          {inr(item.value)} <span className="text-slate-400 font-medium">({pct}%)</span>
                        </span>
                      </div>
                      <div className={`w-full h-1.5 rounded-full overflow-hidden ${dark ? 'bg-slate-800' : 'bg-slate-100'}`}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      <section className={`rounded-xl border border-t-[3px] border-t-[#059669] p-4 space-y-3 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${dark ? 'bg-emerald-950/60 text-emerald-400' : 'bg-emerald-50 text-[#059669]'}`}><Sparkles className="w-4 h-4" /></div>
            <div>
              <h2 className="font-display text-sm font-bold flex items-center gap-2">Veltrix AI Advisor <span className="text-[9px] font-bold uppercase bg-[#059669] text-white px-2 py-0.5 rounded">Pro Engine</span></h2>
              <p className={`text-[11px] ${mutedText}`}>Automated health score, margin diagnostics &amp; action alerts</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative w-11 h-11">
              <svg className="w-11 h-11 -rotate-90" viewBox="0 0 48 48">
                <circle cx="24" cy="24" r="20" fill="none" stroke={dark ? '#1E293B' : '#E2E8F0'} strokeWidth="4" />
                <circle cx="24" cy="24" r="20" fill="none" stroke="#059669" strokeWidth="4" strokeLinecap="round" strokeDasharray={gaugeCirc} strokeDashoffset={gaugeOffset} />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center font-mono-num text-xs font-extrabold">{metrics.healthScore}</span>
            </div>
            <button onClick={() => showToast('AI Deep Audit refreshed')} className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-white border-[#E2E8F0]'}`}>
              <RefreshCw className="w-3 h-3" /> Audit
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
          <div className={`p-2.5 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
            <span className="text-[9px] font-bold uppercase text-slate-400">Profit Margin</span>
            <div className="font-mono-num text-sm font-bold text-[#059669] mt-0.5">{metrics.margin.toFixed(1)}%</div>
          </div>
          <div className={`p-2.5 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
            <span className="text-[9px] font-bold uppercase text-slate-400">Fuel / Freight</span>
            <div className="font-mono-num text-sm font-bold text-[#D97706] mt-0.5">{metrics.fuelRatio.toFixed(1)}%</div>
          </div>
          <div className={`p-2.5 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
            <span className="text-[9px] font-bold uppercase text-slate-400">Top Client</span>
            <div className="text-xs font-bold truncate mt-0.5">{metrics.topClient?.client || '—'}</div>
          </div>
          <div className={`p-2.5 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
            <span className="text-[9px] font-bold uppercase text-slate-400">Bank Coverage</span>
            <div className="font-mono-num text-sm font-bold text-[#059669] mt-0.5">{metrics.coveragePct}%</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {metrics.alerts.map((a, idx) => (
            <div key={idx} className={`px-3 py-2 rounded-lg border-l-[3px] text-xs font-medium ${
              a.tone === 'rose' ? 'border-l-[#E11D48] bg-rose-500/10' :
              a.tone === 'amber' ? 'border-l-[#D97706] bg-amber-500/10' :
              a.tone === 'emerald' ? 'border-l-[#059669] bg-emerald-500/10' :
              (dark ? 'border-l-slate-500 bg-[#070D19]' : 'border-l-slate-400 bg-slate-50')
            }`}>
              {a.text}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-500/15">
          <span className="text-[10px] font-bold uppercase text-slate-400">Ask AI:</span>
          {[{ id: 'route', l: 'Best Route?' }, { id: 'collect', l: 'Who Owes Most?' }, { id: 'save', l: 'How to Increase Profit?' }, { id: 'cash', l: 'Cash Health?' }].map((c) => (
            <button key={c.id} onClick={() => handleAskAi(c.id)} className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border ${dark ? 'bg-[#070D19] border-[#1E293B] hover:border-emerald-500' : 'bg-white border-[#E2E8F0] hover:border-[#0B193C]'}`}>
              {c.l}
            </button>
          ))}
        </div>
        {aiAnswer && <div className={`p-2.5 rounded-lg border text-xs font-medium ${dark ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-300' : 'bg-emerald-50/70 border-emerald-200 text-[#0B193C]'}`}>{aiAnswer}</div>}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <section className={`lg:col-span-7 rounded-xl border p-4 ${cardCls}`}>
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">Route &amp; Client Profitability Matrix</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[420px]">
              <thead className={`text-[10px] font-bold uppercase border-b ${dark ? 'border-[#1E293B] text-slate-400' : 'border-[#E2E8F0] text-slate-500'}`}>
                <tr><th className="pb-2">Corridor</th><th className="pb-2">Client</th><th className="pb-2 text-right">Trips</th><th className="pb-2 text-right">Revenue</th><th className="pb-2 text-right">Net Profit</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-500/15">
                {metrics.routeMatrix.map((r) => (
                  <tr key={r.route}>
                    <td className="py-2 font-bold">{r.route}</td>
                    <td className="py-2 text-slate-400">{r.client}</td>
                    <td className="py-2 text-right font-mono-num">{r.trips}</td>
                    <td className="py-2 text-right font-mono-num">{inr(r.rev)}</td>
                    <td className="py-2 text-right font-mono-num font-bold text-[#059669]">{inr(r.profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={`lg:col-span-5 rounded-xl border p-4 ${cardCls}`}>
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">Live Operational Feed</h2>
          <div className="divide-y divide-slate-500/15">
            {filteredTrips.slice(0, 5).map((t) => {
              const p = getTripPending(t);
              return (
                <div key={t.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold font-mono-num truncate">{t.plate} &bull; <span className="text-slate-400">{t.id}</span></div>
                    <div className="text-[11px] text-slate-400 truncate">{t.client} &bull; {t.origin} → {t.destination}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase whitespace-nowrap font-mono-num ${p > 0 ? 'bg-amber-500/15 text-[#D97706]' : 'bg-emerald-500/15 text-[#059669]'}`}>
                    {p > 0 ? `DUE ${inr(p)}` : 'PAID'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <Modal open={pendingModalOpen} onClose={() => setPendingModalOpen(false)} title="Pending Collections Audit" dark={dark}>
        <div className="space-y-2">
          {metrics.pendingTrips.length === 0 ? (
            <div className="text-center text-xs text-slate-400 py-8">All trips are fully settled.</div>
          ) : (
            metrics.pendingTrips.map((t) => (
              <div key={t.id} className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
                <div>
                  <div className="text-xs font-bold font-mono-num">{t.plate} &bull; {t.id}</div>
                  <div className="text-[11px] text-slate-500">{t.client} &bull; {t.origin} → {t.destination}</div>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="text-right">
                    <div className="text-xs font-bold text-[#D97706] font-mono-num">{inr(getTripPending(t))}</div>
                    <div className="text-[10px] text-slate-400 font-mono-num">Fare {inr(t.totalFare)}</div>
                  </div>
                  {isAdmin && (
                    <button onClick={() => { setTrips((prev) => prev.map((x) => (x.id === t.id ? { ...x, paymentReceived: true } : x))); showToast(`${t.id} marked PAID`); }} className="px-2.5 py-1 rounded-md bg-[#059669] text-white text-[10px] font-bold uppercase">
                      Mark Paid
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}

// ============================================================================
// 5. TRIP LOGS (FLEET PLATE DROPDOWN, COMPACT CARDS, PART-PAYMENT DATES)
// ============================================================================
function TripsView({ trips, setTrips, fleet, setLedger, banks, setBanks, isAdmin, dark, cardCls, headingText, mutedText, inputCls, askPin, showToast }) {
  const [viewMode, setViewMode] = useState('cards');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState(null);
  const [invoiceTrip, setInvoiceTrip] = useState(null);
  const [expCat, setExpCat] = useState(EXPENSE_CATEGORIES[0]);
  const [expAmt, setExpAmt] = useState('');
  const [payDate, setPayDate] = useState(getTodayLocalIso());
  const [payAmt, setPayAmt] = useState('');
  const [payNote, setPayNote] = useState('');

  const fleetPlates = useMemo(() => fleet.map((f) => f.plate).filter(Boolean), [fleet]);
  const months = useMemo(() => [...new Set(trips.map((t) => getMonthKey(t.date)))].sort().reverse(), [trips]);

  const [form, setForm] = useState({
    plate: fleetPlates[0] || '', status: 'ongoing', date: getTodayLocalIso(), challanNo: '', client: '',
    origin: 'Jampali', destination: 'Balco', material: 'COAL', ratePerTon: 770,
    loadQty: 30, advancePayment: 0, days: 1, paymentReceived: false, expenses: [], payments: []
  });

  const filtered = useMemo(() => trips.filter((t) => {
    if (monthFilter !== 'all' && getMonthKey(t.date) !== monthFilter) return false;
    const paid = t.paymentReceived || getTripPending(t) === 0;
    if (statusFilter === 'ongoing' && t.status !== 'ongoing') return false;
    if (statusFilter === 'completed' && t.status !== 'completed') return false;
    if (statusFilter === 'unpaid' && paid) return false;
    const q = search.trim().toLowerCase();
    return !q || `${t.id} ${t.plate} ${t.client} ${t.challanNo} ${t.origin} ${t.destination} ${t.material}`.toLowerCase().includes(q);
  }), [trips, monthFilter, statusFilter, search]);

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.plate) return showToast('Add a vehicle in Fleet Management first', 'danger');
    if (form.paymentReceived && !form.challanNo.trim()) {
      return showToast('Challan No. is mandatory to mark Paid', 'danger');
    }
    const totalFare = (Number(form.ratePerTon) || 0) * (Number(form.loadQty) || 0);
    const prefix = new Date().toLocaleString('en-US', { month: 'short' }).toUpperCase() + String(new Date().getFullYear()).slice(-2);
    const id = editingTrip ? editingTrip.id : `${prefix}${String(trips.length + 1).padStart(2, '0')}`;
    const savedTrip = { ...form, id, totalFare, plate: form.plate.toUpperCase(), client: form.client.toUpperCase(), challanNo: form.challanNo.toUpperCase() };

    if (editingTrip) {
      setTrips((prev) => prev.map((t) => (t.id === editingTrip.id ? savedTrip : t)));
      setLedger((prev) => {
        const keep = prev.filter((l) => !(l.tripId === id && l.source === 'Trip' && l.type === 'expense'));
        const syncedExps = (savedTrip.expenses || []).map((ex, i) => ({
          id: ex.id || `TEXP-${id}-${i}`,
          date: savedTrip.date,
          time: formatTimeNow(),
          tripId: id,
          vehicle: savedTrip.plate,
          type: 'expense',
          category: String(ex.category || 'OTHER').toUpperCase(),
          desc: `${ex.category} (${savedTrip.client})`,
          amount: Number(ex.amount) || 0,
          paidBy: 'Company',
          bankId: banks[0]?.id || '',
          source: 'Trip'
        }));
        return [...syncedExps, ...keep];
      });
      showToast(`Trip ${id} updated & synced`);
    } else {
      setTrips((prev) => [{ ...savedTrip, distance: 215, fuelLitres: 54, idleHours: 1.0 }, ...prev]);
      if (Number(savedTrip.advancePayment) > 0) {
        const adv = Number(savedTrip.advancePayment);
        const bankId = banks[1]?.id || banks[0]?.id || '';
        setLedger((prev) => [{
          id: 'L-ADV-' + Date.now(), date: savedTrip.date, time: formatTimeNow(), tripId: id, vehicle: savedTrip.plate,
          type: 'income', category: 'ADVANCE', desc: `Trip advance from ${savedTrip.client}`,
          amount: adv, paidBy: 'Company', bankId, source: 'Trip'
        }, ...prev]);
        if (bankId) setBanks((p) => p.map((b) => (b.id === bankId ? { ...b, balance: b.balance + adv } : b)));
      }
      showToast(`Trip ${id} created & synced`);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className={`font-display text-lg font-extrabold tracking-tight ${headingText}`}>Trip Logs</h1>
          <p className={`text-[11px] ${mutedText}`}>Dispatch, challan tracking &amp; freight profitability</p>
        </div>
        <div className="flex items-center gap-2">
          <div className={`inline-flex p-0.5 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-white border-[#E2E8F0]'}`}>
            <button onClick={() => setViewMode('cards')} className={`p-1.5 rounded-md ${viewMode === 'cards' ? 'bg-[#0B193C] text-white' : 'text-slate-400'}`}><LayoutGrid className="w-3.5 h-3.5" /></button>
            <button onClick={() => setViewMode('table')} className={`p-1.5 rounded-md ${viewMode === 'table' ? 'bg-[#0B193C] text-white' : 'text-slate-400'}`}><TableIcon className="w-3.5 h-3.5" /></button>
          </div>
          <button onClick={() => { downloadCSV('veltrix-trips.csv', ['ID', 'Date', 'Plate', 'Client', 'From', 'To', 'Fare', 'Pending', 'Profit'], filtered.map((t) => [t.id, t.date, t.plate, t.client, t.origin, t.destination, t.totalFare, getTripPending(t), t.totalFare - getTripTotalExp(t)])); showToast('Trips CSV exported'); }} className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 ${cardCls}`}>
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <div className={`rounded-xl border p-2.5 ${cardCls}`}><div className="text-[10px] font-bold uppercase text-slate-400">Total Trips</div><div className={`font-display font-mono-num text-base font-extrabold ${headingText}`}>{filtered.length}</div></div>
        <div className={`rounded-xl border p-2.5 ${cardCls}`}><div className="text-[10px] font-bold uppercase text-slate-400">Ongoing</div><div className="font-display font-mono-num text-base font-extrabold text-[#059669]">{filtered.filter((t) => t.status === 'ongoing').length}</div></div>
        <div className={`rounded-xl border p-2.5 ${cardCls}`}><div className="text-[10px] font-bold uppercase text-slate-400">Completed</div><div className="font-display font-mono-num text-base font-extrabold text-[#059669]">{filtered.filter((t) => t.status === 'completed').length}</div></div>
        <div className={`rounded-xl border p-2.5 ${cardCls}`}><div className="text-[10px] font-bold uppercase text-slate-400">Outstanding</div><div className="font-display font-mono-num text-base font-extrabold text-[#D97706]">{inr(filtered.reduce((s, t) => s + getTripPending(t), 0))}</div></div>
      </div>

      <button
        onClick={() => {
          setEditingTrip(null);
          setPayDate(getTodayLocalIso());
          setPayAmt('');
          setPayNote('');
          setForm({
            plate: fleetPlates[0] || '',
            status: 'ongoing',
            date: getTodayLocalIso(),
            challanNo: '',
            client: '',
            origin: 'Jampali',
            destination: 'Balco',
            material: 'COAL',
            ratePerTon: 770,
            loadQty: 30,
            advancePayment: 0,
            days: 1,
            paymentReceived: false,
            expenses: [],
            payments: []
          });
          setModalOpen(true);
        }}
        className="w-full py-2.5 rounded-xl bg-[#0B193C] hover:bg-[#060E24] text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-colors"
      >
        <Plus className="w-4 h-4" /> CREATE TRIP
      </button>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`flex items-center border rounded-xl px-3 h-9 flex-1 min-w-[180px] ${inputCls}`}>
          <Search className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by trip ID, truck, customer, material, challan..."
            className="w-full bg-transparent text-xs focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className={`inline-flex p-0.5 rounded-xl border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-slate-100 border-[#E2E8F0]'}`}>
            {['all', 'ongoing', 'completed', 'unpaid'].map((f) => (
              <button
                key={f}
                onClick={() => setStatusFilter(f)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase ${statusFilter === f ? 'bg-[#0B193C] text-white' : 'text-slate-500'}`}
              >
                {f}
              </button>
            ))}
          </div>
          <SelectDropdown
            compact
            value={monthFilter}
            onChange={setMonthFilter}
            options={[{ value: 'all', label: 'All Months' }, ...months.map((m) => ({ value: m, label: getMonthLabel(m) }))]}
            dark={dark}
            className="w-36"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className={`rounded-xl border p-8 text-center text-xs font-medium ${mutedText} ${cardCls}`}>
          No trips found for this view. Click &quot;+ CREATE TRIP&quot; to add a trip.
        </div>
      ) : viewMode === 'cards' ? (
        <div className="space-y-2">
          {filtered.map((t) => {
            const exp = getTripTotalExp(t);
            const pending = getTripPending(t);
            const isPaid = t.paymentReceived || pending === 0;
            return (
              <div key={t.id} className={`rounded-xl border border-l-[3px] ${isPaid ? 'border-l-[#059669]' : 'border-l-[#D97706]'} p-2.5 space-y-2 ${cardCls}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 leading-tight">
                    <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono-num font-bold border ${dark ? 'bg-slate-800 border-slate-700' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>{t.id}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${t.status === 'ongoing' ? 'bg-blue-500/15 text-blue-500' : 'bg-[#059669] text-white'}`}>{t.status}</span>
                      {isPaid && <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-[#059669]">PAID</span>}
                    </div>
                    <h3 className="font-mono-num text-sm font-extrabold">{t.plate}</h3>
                    <div className={`text-[11px] font-mono-num font-semibold ${mutedText}`}>Challan no.: {t.challanNo || '—'}</div>
                    <div className={`text-[11px] font-medium truncate ${mutedText}`}>{t.client} &bull; {t.material}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[9px] font-bold uppercase text-slate-400">Total Fare</div>
                    <div className={`font-display font-mono-num text-sm font-extrabold ${headingText}`}>{inr(t.totalFare)}</div>
                    <div className="text-[10px] font-mono-num text-slate-400 mt-0.5">{t.origin} → {t.destination}</div>
                    <div className="text-[10px] font-mono-num text-slate-400">{formatDateShort(t.date)} &bull; {t.days}D</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-500/15">
                  <div className="grid grid-cols-4 gap-3 text-[11px]">
                    <div><span className="text-[9px] font-bold uppercase text-slate-400 block">Exp</span><span className="font-mono-num font-bold text-[#E11D48]">{inr(exp)}</span></div>
                    <div><span className="text-[9px] font-bold uppercase text-slate-400 block">Paid</span><span className="font-mono-num font-bold text-[#059669]">{inr(getTripTotalPaid(t))}</span></div>
                    <div><span className="text-[9px] font-bold uppercase text-slate-400 block">Due</span><span className="font-mono-num font-bold text-[#D97706]">{inr(pending)}</span></div>
                    <div><span className="text-[9px] font-bold uppercase text-slate-400 block">Profit</span><span className="font-mono-num font-bold text-[#059669]">{inr(t.totalFare - exp)}</span></div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setInvoiceTrip(t)} title="Freight Memo" className={`p-1.5 rounded-md border ${dark ? 'border-slate-700' : 'border-[#E2E8F0] text-[#0B193C]'}`}><Printer className="w-3.5 h-3.5" /></button>
                    {t.status === 'ongoing' && <button onClick={() => { setTrips((p) => p.map((x) => (x.id === t.id ? { ...x, status: 'completed' } : x))); showToast(`${t.id} completed`); }} title="Mark Complete" className="p-1.5 rounded-md border border-emerald-500/30 text-[#059669]"><CheckCircle2 className="w-3.5 h-3.5" /></button>}
                    {!isPaid && isAdmin && <button onClick={() => { if (!t.challanNo) { showToast('Challan No. required to mark Paid', 'danger'); setEditingTrip(t); setForm({ ...t }); setModalOpen(true); return; } setTrips((p) => p.map((x) => (x.id === t.id ? { ...x, paymentReceived: true } : x))); showToast(`${t.id} marked PAID`); }} title="Mark Paid" className="p-1.5 rounded-md border border-emerald-500/30 text-[#059669]"><BadgeCheck className="w-3.5 h-3.5" /></button>}
                    <button onClick={() => { setEditingTrip(t); setPayDate(getTodayLocalIso()); setPayAmt(''); setPayNote(''); setForm({ ...t }); setModalOpen(true); }} title="Edit Trip" className={`p-1.5 rounded-md border ${dark ? 'border-slate-700' : 'border-[#E2E8F0] text-[#0B193C]'}`}><Pencil className="w-3.5 h-3.5" /></button>
                    {isAdmin && <button onClick={() => askPin('Delete Trip?', `Delete ${t.id} (${t.plate}) & synced ledger entries?`, () => { setTrips((p) => p.filter((x) => x.id !== t.id)); setLedger((p) => p.filter((l) => l.tripId !== t.id)); showToast(`Deleted ${t.id}`, 'danger'); })} title="Delete" className="p-1.5 rounded-md border border-rose-500/30 text-[#E11D48]"><Trash2 className="w-3.5 h-3.5" /></button>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className={`rounded-xl border overflow-hidden ${cardCls}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[740px] text-xs">
              <thead className={`text-[10px] font-bold uppercase border-b ${dark ? 'bg-[#070D19] border-[#1E293B] text-slate-400' : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-500'}`}>
                <tr><th className="p-2.5">Trip ID</th><th className="p-2.5">Date</th><th className="p-2.5">Truck / Challan / Client</th><th className="p-2.5">Route</th><th className="p-2.5 text-right">Fare</th><th className="p-2.5 text-right">Pending</th><th className="p-2.5 text-right">Profit</th><th className="p-2.5 text-center">Memo</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-500/15">
                {filtered.map((t) => (
                  <tr key={t.id} className={dark ? 'hover:bg-slate-900' : 'hover:bg-slate-50/70'}>
                    <td className="p-2.5 font-mono-num font-bold">{t.id}</td>
                    <td className="p-2.5 font-mono-num text-slate-500">{formatDateShort(t.date)}</td>
                    <td className="p-2.5"><div className="font-mono-num font-bold">{t.plate}</div><div className="text-[10px] font-mono-num text-slate-500">Challan no.: {t.challanNo || '—'}</div><div className="text-[11px] text-slate-400">{t.client} &bull; {t.material}</div></td>
                    <td className="p-2.5">{t.origin} → {t.destination}</td>
                    <td className="p-2.5 text-right font-mono-num font-bold">{inr(t.totalFare)}</td>
                    <td className="p-2.5 text-right font-mono-num font-semibold text-[#D97706]">{inr(getTripPending(t))}</td>
                    <td className="p-2.5 text-right font-mono-num font-bold text-[#059669]">{inr(t.totalFare - getTripTotalExp(t))}</td>
                    <td className="p-2.5 text-center"><button onClick={() => setInvoiceTrip(t)} className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${dark ? 'border-slate-700' : 'border-[#E2E8F0]'}`}>Invoice</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={Boolean(invoiceTrip)} onClose={() => setInvoiceTrip(null)} title="Freight Memo / Tax Receipt" dark={dark}>
        {invoiceTrip && (
          <div className="space-y-3">
            <div className={`p-4 rounded-xl border border-dashed ${dark ? 'border-slate-700 bg-[#070D19]' : 'border-slate-300 bg-[#F8FAFC]'} space-y-3`}>
              <div className="flex justify-between items-start border-b border-slate-500/20 pb-2.5">
                <div><div className="font-display text-base font-extrabold">VELTRIX GROUP</div><div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#059669]">Coal &amp; FTL Logistics</div></div>
                <div className="text-right text-xs font-mono-num"><div className="font-bold">TRIP: {invoiceTrip.id}</div><div className="text-slate-500">{formatDateShort(invoiceTrip.date)}</div></div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div><span className="text-slate-400 block text-[10px] uppercase font-bold">Client</span><strong>{invoiceTrip.client}</strong></div>
                <div className="text-right"><span className="text-slate-400 block text-[10px] uppercase font-bold">Truck / Challan</span><strong className="font-mono-num">{invoiceTrip.plate} &bull; Challan no.: {invoiceTrip.challanNo || 'N/A'}</strong></div>
                <div><span className="text-slate-400 block text-[10px] uppercase font-bold">Route</span><strong>{invoiceTrip.origin} → {invoiceTrip.destination}</strong></div>
                <div className="text-right"><span className="text-slate-400 block text-[10px] uppercase font-bold">Material</span><strong>{invoiceTrip.material} &bull; {invoiceTrip.loadQty} MT</strong></div>
              </div>
              <div className="pt-2.5 border-t border-slate-500/20 space-y-1 text-xs">
                <div className="flex justify-between"><span>Freight ({invoiceTrip.loadQty} MT × {inr(invoiceTrip.ratePerTon)})</span><strong className="font-mono-num">{inr(invoiceTrip.totalFare)}</strong></div>
                <div className="flex justify-between text-[#059669]"><span>Less Advance &amp; Payments</span><strong className="font-mono-num">-{inr(getTripTotalPaid(invoiceTrip))}</strong></div>
                <div className="flex justify-between text-sm font-bold pt-2 border-t border-slate-500/20"><span>Balance Due</span><span className="text-[#D97706] font-mono-num">{inr(getTripPending(invoiceTrip))}</span></div>
              </div>
            </div>
            <button onClick={() => window.print()} className="w-full py-2.5 rounded-xl bg-[#0B193C] text-white text-xs font-bold uppercase flex items-center justify-center gap-2"><Printer className="w-4 h-4" /> Print Freight Receipt</button>
          </div>
        )}
      </Modal>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingTrip ? `Edit Trip ${editingTrip.id}` : 'Create New Trip'} dark={dark}>
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">TRUCK PLATE NO (FROM FLEET)</label>
              <SelectDropdown
                value={form.plate}
                onChange={(val) => setForm({ ...form, plate: val })}
                options={fleet.map((f) => ({ value: f.plate, label: f.plate, sublabel: f.model || f.driver, icon: Truck }))}
                placeholder="Select Vehicle"
                icon={Truck}
                dark={dark}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">STATUS</label>
              <SelectDropdown
                value={form.status}
                onChange={(val) => setForm({ ...form, status: val })}
                options={[
                  { value: 'ongoing', label: 'In-Progress', icon: Navigation },
                  { value: 'completed', label: 'Completed', icon: CheckCircle2 }
                ]}
                dark={dark}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">DISPATCH DATE</label>
              <DatePickerField value={form.date} onChange={(d) => setForm({ ...form, date: d })} dark={dark} inputCls={inputCls} />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">CHALLAN NO.</label>
              <input
                value={form.challanNo}
                onChange={(e) => setForm({ ...form, challanNo: e.target.value })}
                placeholder="e.g., 2251"
                className={`w-full px-3 py-2.5 text-sm font-medium rounded-xl border focus:outline-none focus:border-[#2563EB] ${inputCls}`}
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">CLIENT / PARTY NAME</label>
            <input
              required
              value={form.client}
              onChange={(e) => setForm({ ...form, client: e.target.value })}
              placeholder="Select or type party name (e.g., PRTPL)"
              className={`w-full px-3 py-2.5 text-sm font-medium rounded-xl border focus:outline-none focus:border-[#2563EB] ${inputCls}`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">FROM</label>
              <input
                required
                value={form.origin}
                onChange={(e) => setForm({ ...form, origin: e.target.value })}
                placeholder="Jampali"
                className={`w-full px-3 py-2.5 text-sm font-medium rounded-xl border focus:outline-none focus:border-[#2563EB] ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">TO</label>
              <input
                required
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
                placeholder="Balco"
                className={`w-full px-3 py-2.5 text-sm font-medium rounded-xl border focus:outline-none focus:border-[#2563EB] ${inputCls}`}
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">MATERIAL</label>
            <input
              required
              value={form.material}
              onChange={(e) => setForm({ ...form, material: e.target.value })}
              placeholder="COAL"
              className={`w-full px-3 py-2.5 text-sm font-medium rounded-xl border focus:outline-none focus:border-[#2563EB] ${inputCls}`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">FARE PER TON (₹)</label>
              <input
                type="number"
                required
                disabled={Boolean(editingTrip) && !isAdmin}
                value={form.ratePerTon}
                onChange={(e) => setForm({ ...form, ratePerTon: e.target.value })}
                className={`w-full px-3 py-2.5 text-sm font-mono-num font-semibold rounded-xl border focus:outline-none focus:border-[#2563EB] ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">LOAD QTY (TONS)</label>
              <input
                type="number"
                required
                disabled={Boolean(editingTrip) && !isAdmin}
                value={form.loadQty}
                onChange={(e) => setForm({ ...form, loadQty: e.target.value })}
                className={`w-full px-3 py-2.5 text-sm font-mono-num font-semibold rounded-xl border focus:outline-none focus:border-[#2563EB] ${inputCls}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">ADVANCE (₹)</label>
              <input
                type="number"
                disabled={Boolean(editingTrip) && !isAdmin}
                value={form.advancePayment}
                onChange={(e) => setForm({ ...form, advancePayment: e.target.value })}
                className={`w-full px-3 py-2.5 text-sm font-mono-num font-semibold rounded-xl border focus:outline-none focus:border-[#2563EB] ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">DURATION (DAYS)</label>
              <input
                type="number"
                min="1"
                value={form.days}
                onChange={(e) => setForm({ ...form, days: e.target.value })}
                className={`w-full px-3 py-2.5 text-sm font-mono-num font-semibold rounded-xl border focus:outline-none focus:border-[#2563EB] ${inputCls}`}
              />
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setForm({ ...form, paymentReceived: !form.paymentReceived })}
              className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-all ${
                form.paymentReceived
                  ? dark
                    ? 'bg-[#2563EB]/20 border-[#2563EB] text-white'
                    : 'bg-[#EFF6FF] border-[#2563EB] text-[#0B193C]'
                  : dark
                  ? 'bg-[#070D19] border-[#1E293B] text-slate-300'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <span>Full Payment Received (Pending ₹0)</span>
              <span className={`w-5 h-5 rounded-full flex items-center justify-center ${form.paymentReceived ? 'bg-[#2563EB] text-white' : 'border border-slate-300'}`}>
                {form.paymentReceived && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
            </button>
          )}

          <div className={`flex justify-between items-center px-4 py-3 rounded-xl border text-xs font-bold ${
            dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
          }`}>
            <span className={dark ? 'text-slate-200' : 'text-[#0B193C]'}>Total Fare (Per Ton × Load Qty)</span>
            <span className="text-[#059669] font-mono-num text-base font-extrabold">
              {inr((Number(form.ratePerTon) || 0) * (Number(form.loadQty) || 0))}
            </span>
          </div>

          {editingTrip && (
            <>
              <div className="pt-2 border-t border-slate-500/15 space-y-1.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">Trip Expenses</div>
                <div className="grid grid-cols-3 gap-1.5">
                  <SelectDropdown
                    compact
                    value={expCat}
                    onChange={setExpCat}
                    options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c, icon: Tag }))}
                    dark={dark}
                  />
                  <input type="number" value={expAmt} onChange={(e) => setExpAmt(e.target.value)} placeholder="₹ Amt" className={`px-2 py-1.5 text-xs font-mono-num rounded-lg border ${inputCls}`} />
                  <button type="button" onClick={() => { if (!expAmt) return; setForm({ ...form, expenses: [...(form.expenses || []), { id: 'TEXP-' + Date.now(), category: expCat, amount: Number(expAmt) }] }); setExpAmt(''); }} className="rounded-lg bg-[#059669] text-white text-xs font-semibold">+ Add</button>
                </div>
                {(form.expenses || []).map((ex, i) => (
                  <div key={i} className={`flex justify-between items-center text-xs px-2.5 py-1 rounded border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
                    <span>{ex.category}</span>
                    <span className="flex items-center gap-2">
                      <span className="font-mono-num font-bold text-[#E11D48]">{inr(ex.amount)}</span>
                      <button type="button" onClick={() => setForm({ ...form, expenses: form.expenses.filter((_, idx) => idx !== i) })} className="text-slate-400 hover:text-[#E11D48]"><X className="w-3 h-3" /></button>
                    </span>
                  </div>
                ))}
              </div>
              {isAdmin && (
                <div className="pt-2 border-t border-slate-500/15 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Part-Payments (with Date)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-1.5">
                    <DatePickerField compact value={payDate} onChange={setPayDate} dark={dark} inputCls={inputCls} />
                    <input type="number" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} placeholder="₹ Amt" className={`px-2 py-1.5 text-xs font-mono-num rounded-lg border ${inputCls}`} />
                    <input value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Note / NEFT" className={`px-2 py-1.5 text-xs rounded-lg border ${inputCls}`} />
                    <button type="button" onClick={() => { if (!payAmt) return; setForm({ ...form, payments: [...(form.payments || []), { date: payDate || getTodayLocalIso(), amount: Number(payAmt), note: payNote }] }); setPayAmt(''); setPayNote(''); }} className="rounded-lg bg-[#0B193C] text-white text-xs font-semibold py-1.5">+ Log</button>
                  </div>
                  {(form.payments || []).map((pm, i) => (
                    <div key={i} className={`flex justify-between items-center text-xs px-2.5 py-1 rounded border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
                      <span className="font-mono-num text-slate-400">{formatDateShort(pm.date)} &bull; <span className="text-slate-600 dark:text-slate-200">{pm.note || 'Part Payment'}</span></span>
                      <span className="font-mono-num font-bold text-[#059669]">{inr(pm.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          <button
            type="submit"
            className="w-full py-3.5 rounded-xl bg-[#0B193C] hover:bg-[#060E24] text-white text-xs font-bold uppercase tracking-wider shadow-md"
          >
            SAVE TRIP RECORD
          </button>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 6. FINANCIAL LEDGER (ENTERPRISE DROPDOWNS & CLEAN BANK CARD)
// ============================================================================
function ExpensesView({ banks, setBanks, fleet, ledger, setLedger, trips, setTrips, upiConfig, openBankDrawer, isAdmin, dark, cardCls, headingText, mutedText, inputCls, askPin, showToast }) {
  const [typeFilter, setTypeFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [qrOpen, setQrOpen] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const [entryOpen, setEntryOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [smsRaw, setSmsRaw] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  const fleetPlates = useMemo(() => fleet.map((f) => f.plate).filter(Boolean), [fleet]);

  const defaultEntry = (type = 'expense') => ({
    type,
    date: getTodayLocalIso(),
    time: formatTimeNow(),
    vehicle: fleetPlates[0] || 'GENERAL',
    tripId: 'GENERAL',
    category: type === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0],
    desc: '',
    amount: '',
    paidBy: 'Company',
    bankId: banks[0]?.id || '',
    source: 'Manual'
  });

  const [entryForm, setEntryForm] = useState(() => defaultEntry('expense'));
  const [smsForm, setSmsForm] = useState(() => ({ ...defaultEntry('expense'), source: 'SMS' }));

  const totalBank = useMemo(() => banks.reduce((s, b) => s + (Number(b.balance) || 0), 0), [banks]);
  const months = useMemo(() => [...new Set(ledger.map((e) => getMonthKey(e.date)))].sort().reverse(), [ledger]);

  const ledgerWithRunning = useMemo(() => {
    const asc = [...ledger].sort((a, b) => `${a.date} ${a.time || '00:00'}`.localeCompare(`${b.date} ${b.time || '00:00'}`));
    const totalDelta = asc.reduce((s, e) => s + (e.type === 'income' ? Number(e.amount || 0) : -Number(e.amount || 0)), 0);
    let bal = totalBank - totalDelta;
    const withBal = asc.map((e) => {
      bal += e.type === 'income' ? Number(e.amount || 0) : -Number(e.amount || 0);
      return { ...e, runningBalance: bal };
    });
    return withBal.reverse();
  }, [ledger, totalBank]);

  const filtered = useMemo(() => ledgerWithRunning.filter((e) => {
    if (monthFilter !== 'all' && getMonthKey(e.date) !== monthFilter) return false;
    if (typeFilter !== 'all' && e.type !== typeFilter) return false;
    const q = search.trim().toLowerCase();
    return !q || `${e.vehicle} ${e.tripId} ${e.category} ${e.desc} ${e.paidBy}`.toLowerCase().includes(q);
  }), [ledgerWithRunning, monthFilter, typeFilter, search]);

  const totalInc = ledger.filter((e) => e.type === 'income').reduce((s, e) => s + Number(e.amount), 0);
  const totalExp = ledger.filter((e) => e.type === 'expense').reduce((s, e) => s + Number(e.amount), 0);

  const handleAutoFillSms = () => {
    if (!smsRaw.trim()) return showToast('Paste a bank or UPI SMS first', 'danger');
    const amtMatch = smsRaw.match(/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i);
    const isCredit = /\b(credited|received|deposited)\b/i.test(smsRaw);
    const acMatch = smsRaw.match(/(?:a\/c|acct|account)\s*(?:no\.?|ending|x+|\*+)*\s*(\d{4})/i);
    const matchedBank = acMatch ? banks.find((b) => b.last4 === acMatch[1]) : banks[0];
    const plateMatch = smsRaw.match(/\b([A-Z]{2}\d{2}[A-Z]{1,2}\d{4})\b/i);
    const matchedTrip = plateMatch ? trips.find((t) => t.plate === plateMatch[1].toUpperCase()) : null;
    const detectedCat = /fuel|diesel|hp|iocl|bpcl/i.test(smsRaw)
      ? 'Fuel Expense'
      : /toll|fastag/i.test(smsRaw)
      ? 'Toll'
      : /food|dhaba|hotel/i.test(smsRaw)
      ? 'Food'
      : /tds/i.test(smsRaw)
      ? 'TDS'
      : /breakdown|puncture|repair/i.test(smsRaw)
      ? 'Breakdown'
      : isCredit
      ? 'Trip Fare'
      : 'Other';

    setSmsForm({
      type: isCredit ? 'income' : 'expense',
      amount: amtMatch ? amtMatch[1].replace(/,/g, '') : '',
      date: getTodayLocalIso(),
      time: formatTimeNow(),
      paidBy: 'Company',
      bankId: matchedBank?.id || banks[0]?.id || '',
      vehicle: plateMatch ? plateMatch[1].toUpperCase() : (matchedTrip?.plate || fleetPlates[0] || 'GENERAL'),
      tripId: matchedTrip?.id || 'GENERAL',
      category: detectedCat,
      desc: smsRaw.trim().slice(0, 80),
      source: 'SMS'
    });
    showToast('SMS auto-filled successfully');
  };

  const handleSaveSms = (e) => {
    e.preventDefault();
    const amt = Number(smsForm.amount) || 0;
    if (amt <= 0) return showToast('Enter a valid amount', 'danger');
    const isGeneral = !smsForm.tripId || smsForm.tripId === 'GENERAL';
    const newItem = {
      ...smsForm,
      id: 'L-SMS-' + Date.now(),
      tripId: isGeneral ? 'GENERAL' : smsForm.tripId,
      category: String(smsForm.category || 'OTHER').toUpperCase(),
      vehicle: String(smsForm.vehicle || '').toUpperCase(),
      amount: amt,
      source: 'SMS'
    };
    setLedger((p) => [newItem, ...p]);
    if (smsForm.paidBy === 'Company' && smsForm.bankId) {
      setBanks((p) => p.map((b) => (b.id === smsForm.bankId ? { ...b, balance: b.balance + (smsForm.type === 'income' ? amt : -amt) } : b)));
    }
    if (smsForm.type === 'expense' && !isGeneral) {
      setTrips((p) => p.map((t) => (t.id === smsForm.tripId ? { ...t, expenses: [...(t.expenses || []), { id: newItem.id, category: smsForm.category, amount: amt }] } : t)));
    }
    setSmsOpen(false);
    setSmsRaw('');
    setSmsForm({ ...defaultEntry('expense'), source: 'SMS' });
    showToast('SMS transaction saved & synced');
  };

  const handleSaveEntry = (e) => {
    e.preventDefault();
    const amt = Number(entryForm.amount) || 0;
    if (amt <= 0) return showToast('Enter a valid amount', 'danger');
    const isGeneral = !entryForm.tripId || entryForm.tripId === 'GENERAL';
    const normalized = {
      ...entryForm,
      tripId: isGeneral ? 'GENERAL' : entryForm.tripId,
      amount: amt,
      category: String(entryForm.category || 'OTHER').toUpperCase(),
      vehicle: String(entryForm.vehicle || '').toUpperCase()
    };
    if (editingEntry) {
      if (editingEntry.paidBy === 'Company' && editingEntry.bankId) {
        setBanks((p) => p.map((b) => (b.id === editingEntry.bankId ? { ...b, balance: b.balance + (editingEntry.type === 'income' ? -editingEntry.amount : editingEntry.amount) } : b)));
      }
      const updated = { ...editingEntry, ...normalized };
      setLedger((p) => p.map((x) => (x.id === editingEntry.id ? updated : x)));
      if (updated.paidBy === 'Company' && updated.bankId) {
        setBanks((p) => p.map((b) => (b.id === updated.bankId ? { ...b, balance: b.balance + (updated.type === 'income' ? amt : -amt) } : b)));
      }
      showToast('Entry updated & bank synced');
    } else {
      const newItem = { ...normalized, time: entryForm.time || formatTimeNow(), id: 'L-' + Date.now() };
      setLedger((p) => [newItem, ...p]);
      if (normalized.paidBy === 'Company' && normalized.bankId) {
        setBanks((p) => p.map((b) => (b.id === normalized.bankId ? { ...b, balance: b.balance + (normalized.type === 'income' ? amt : -amt) } : b)));
      }
      if (normalized.type === 'expense' && !isGeneral) {
        setTrips((p) => p.map((t) => (t.id === normalized.tripId ? { ...t, expenses: [...(t.expenses || []), { id: newItem.id, category: entryForm.category, amount: amt }] } : t)));
      }
      showToast(normalized.type === 'income' ? 'Income saved & synced' : 'Expense saved & synced');
    }
    setEntryOpen(false);
    setEditingEntry(null);
  };

  const handleDeleteEntry = (e) => {
    askPin('Delete Ledger Entry?', `Delete "${e.desc}" (${inr(e.amount)})?`, () => {
      if (e.paidBy === 'Company' && e.bankId) {
        setBanks((p) => p.map((b) => (b.id === e.bankId ? { ...b, balance: b.balance + (e.type === 'income' ? -e.amount : e.amount) } : b)));
      }
      setLedger((p) => p.filter((x) => x.id !== e.id));
      if (e.tripId && e.tripId !== 'GENERAL') {
        setTrips((p) => p.map((t) => (t.id === e.tripId ? { ...t, expenses: (t.expenses || []).filter((ex) => ex.id !== e.id) } : t)));
      }
      showToast('Entry deleted & reversed', 'danger');
    });
  };

  const fieldLabel = 'block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1';
  const fieldInput = `w-full px-3 py-2.5 text-sm font-semibold rounded-xl border focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 transition ${inputCls}`;

  const vehicleOptions = [
    { value: 'GENERAL', label: 'GENERAL', sublabel: 'Non-vehicle expense', icon: Tag },
    ...fleet.map((f) => ({ value: f.plate, label: f.plate, sublabel: f.model || f.driver, icon: Truck }))
  ];
  const tripOptions = [
    { value: 'GENERAL', label: 'GENERAL', sublabel: 'General / Overhead', icon: Tag },
    ...trips.map((t) => ({ value: t.id, label: `${t.id} (${t.plate})`, sublabel: `${t.origin} → ${t.destination}`, icon: MapPin }))
  ];
  const bankOptions = banks.length
    ? banks.map((b) => ({ value: b.id, label: `${b.name} (${b.last4})`, sublabel: inr(b.balance), icon: Landmark }))
    : [{ value: '', label: 'No bank linked', disabled: true }];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h1 className={`font-display text-lg font-extrabold tracking-tight ${headingText}`}>Financial Ledger</h1><p className={`text-[11px] ${mutedText}`}>Cash flow, linked bank accounts &amp; SMS parser</p></div>
        <button onClick={() => { downloadCSV('veltrix-financial-ledger.csv', ['Date', 'Time', 'TripID', 'Vehicle', 'PaidBy', 'Category', 'Type', 'Amount', 'Balance'], filtered.map((e) => [e.date, e.time || '', e.tripId, e.vehicle, e.paidBy, e.category, e.type, e.amount, e.runningBalance])); showToast('Ledger CSV exported'); }} className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 ${cardCls}`}><Download className="w-3.5 h-3.5" /> CSV</button>
      </div>

      {/* Total Linked Bank Balance Card */}
      <section className={`rounded-xl border border-t-[3px] border-t-[#0B193C] p-3.5 space-y-2.5 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Linked Bank Balance</div><div className="font-display font-mono-num text-xl font-extrabold">{inr(totalBank)}</div></div>
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => { setSmsForm({ ...defaultEntry('expense'), source: 'SMS' }); setSmsRaw(''); setSmsOpen(true); }} className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-white border-[#E2E8F0]'}`}><MessageSquarePlus className="w-3.5 h-3.5 text-[#059669]" /> Capture SMS</button>
            <button onClick={() => setQrOpen(true)} className="px-2.5 py-1.5 rounded-lg bg-[#0B193C] text-white text-[11px] font-semibold flex items-center gap-1"><QrCode className="w-3.5 h-3.5" /> UPI QR</button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {banks.map((b) => (
            <div key={b.id} className={`p-2.5 rounded-lg border flex justify-between items-center ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
              <div><div className="text-xs font-bold">{b.name}</div><div className="text-[10px] font-mono-num text-slate-500">A/c ••{b.last4}{b.ifsc ? ` • ${b.ifsc}` : ''}</div></div>
              <div className="text-sm font-mono-num font-bold text-[#059669]">{inr(b.balance)}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-3 gap-2">
        <button onClick={() => setTypeFilter(typeFilter === 'income' ? 'all' : 'income')} className={`text-left p-2.5 rounded-xl border ${typeFilter === 'income' ? 'border-[#059669] ring-1 ring-[#059669]' : ''} ${cardCls}`}><div className="text-[10px] font-bold uppercase text-slate-500">Total Income</div><div className="font-display font-mono-num text-base font-extrabold text-[#059669] mt-0.5">{inr(totalInc)}</div></button>
        <button onClick={() => setTypeFilter(typeFilter === 'expense' ? 'all' : 'expense')} className={`text-left p-2.5 rounded-xl border ${typeFilter === 'expense' ? 'border-[#E11D48] ring-1 ring-[#E11D48]' : ''} ${cardCls}`}><div className="text-[10px] font-bold uppercase text-slate-500">Total Expenses</div><div className="font-display font-mono-num text-base font-extrabold text-[#E11D48] mt-0.5">{inr(totalExp)}</div></button>
        <div className={`p-2.5 rounded-xl border ${cardCls}`}><div className="text-[10px] font-bold uppercase text-slate-500">Net Profit</div><div className="font-display font-mono-num text-base font-extrabold mt-0.5">{inr(totalInc - totalExp)}</div></div>
      </div>

      {/* Add Income (Green) & Add Expense (Red) */}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => { setEditingEntry(null); setEntryForm(defaultEntry('income')); setEntryOpen(true); }} className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-green-700 text-white text-xs font-bold uppercase tracking-wide shadow-sm">+ Add Income</button>
        <button onClick={() => { setEditingEntry(null); setEntryForm(defaultEntry('expense')); setEntryOpen(true); }} className="px-3.5 py-2 rounded-xl bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold uppercase tracking-wide shadow-sm">- Add Expense</button>
        <SelectDropdown
          compact
          value={monthFilter}
          onChange={setMonthFilter}
          options={[{ value: 'all', label: 'All Months' }, ...months.map((m) => ({ value: m, label: getMonthLabel(m) }))]}
          dark={dark}
          className="w-36"
        />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search Trip ID, Truck, Paid By..." className={`flex-1 min-w-[160px] h-9 px-3 rounded-xl border text-xs ${inputCls}`} />
      </div>

      <div className={`rounded-xl border overflow-hidden ${cardCls}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[760px] text-xs">
            <thead className={`text-[10px] font-bold uppercase border-b ${dark ? 'bg-[#070D19] border-[#1E293B] text-slate-400' : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-500'}`}>
              <tr><th className="p-2">Date &amp; Time</th><th className="p-2">Trip ID</th><th className="p-2">Vehicle / Paid By</th><th className="p-2">Category</th><th className="p-2">Description</th><th className="p-2 text-right">Amount</th><th className="p-2 text-right">Balance</th><th className="p-2 text-center">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-500/15">
              {filtered.map((e) => (
                <tr key={e.id} className={dark ? 'hover:bg-slate-900' : 'hover:bg-slate-50/70'}>
                  <td className="p-2 font-mono-num text-slate-500 whitespace-nowrap">
                    <div className="font-semibold">{formatDateShort(e.date)}</div>
                    <div className="text-[10px] text-slate-400">{e.time || '—'}</div>
                  </td>
                  <td className="p-2"><span className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-bold border ${dark ? 'bg-slate-800 border-slate-700' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>{e.tripId || 'GENERAL'}</span></td>
                  <td className="p-2"><div className="font-mono-num font-bold leading-tight">{e.vehicle}</div><span className={`text-[10px] font-semibold ${e.paidBy === 'Anand' ? 'text-blue-500' : e.paidBy === 'Gautam' ? 'text-violet-500' : 'text-slate-400'}`}>{e.paidBy}</span></td>
                  <td className="p-2"><span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${e.type === 'income' ? 'bg-emerald-500/15 text-[#059669]' : 'bg-rose-500/15 text-[#E11D48]'}`}>{e.category}</span></td>
                  <td className="p-2 text-slate-500 text-[11px]">{e.desc}</td>
                  <td className={`p-2 text-right font-mono-num font-bold whitespace-nowrap ${e.type === 'income' ? 'text-[#059669]' : 'text-[#E11D48]'}`}>{e.type === 'income' ? '+' : '-'}{inr(e.amount)}</td>
                  <td className="p-2 text-right font-mono-num font-bold whitespace-nowrap">{inr(e.runningBalance)}</td>
                  <td className="p-2 text-center">
                    <div className="inline-flex items-center gap-1">
                      <button onClick={() => { setEditingEntry(e); setEntryForm({ ...e, tripId: e.tripId || 'GENERAL' }); setEntryOpen(true); }} className="p-1 text-slate-400 hover:text-[#0B193C]"><Pencil className="w-3.5 h-3.5" /></button>
                      {isAdmin && <button onClick={() => handleDeleteEntry(e)} className="p-1 text-slate-400 hover:text-[#E11D48]"><Trash2 className="w-3.5 h-3.5" /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Capture Expense from SMS Modal */}
      <Modal open={smsOpen} onClose={() => setSmsOpen(false)} title="Capture Expense from SMS" dark={dark}>
        <form onSubmit={handleSaveSms} className="space-y-3.5">
          <div>
            <label className={fieldLabel}>Paste Bank / UPI SMS Message</label>
            <textarea
              rows={3}
              value={smsRaw}
              onChange={(e) => setSmsRaw(e.target.value)}
              placeholder="e.g. Rs. 2,450 debited from A/c XX1234 on 21-12-26 at HP Fuel Station Highway via UPI."
              className={`w-full p-3 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 ${inputCls}`}
            />
            <p className="text-[11px] text-slate-400 mt-1">Extracts amount, debit/credit, account last 4 digits, and merchant automatically.</p>
          </div>

          <button
            type="button"
            onClick={handleAutoFillSms}
            className="w-full py-2.5 rounded-xl bg-[#0B193C] hover:bg-[#060E24] text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm"
          >
            <Wand2 className="w-4 h-4" /> Auto-Fill from SMS
          </button>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={fieldLabel}>Type</label>
              <SelectDropdown
                value={smsForm.type}
                onChange={(val) => setSmsForm({ ...smsForm, type: val, category: val === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0] })}
                options={[
                  { value: 'expense', label: 'Expense (Debit)' },
                  { value: 'income', label: 'Income (Credit)' }
                ]}
                dark={dark}
              />
            </div>
            <div>
              <label className={fieldLabel}>Amount (₹)</label>
              <input type="number" required value={smsForm.amount} onChange={(e) => setSmsForm({ ...smsForm, amount: e.target.value })} placeholder="500" className={`font-mono-num ${fieldInput}`} />
            </div>
            <div>
              <label className={fieldLabel}>Date</label>
              <DatePickerField value={smsForm.date} onChange={(d) => setSmsForm({ ...smsForm, date: d })} dark={dark} inputCls={inputCls} />
            </div>
            <div>
              <label className={fieldLabel}>Paid By</label>
              <SelectDropdown
                value={smsForm.paidBy}
                onChange={(val) => setSmsForm({ ...smsForm, paidBy: val })}
                options={['Company', 'Anand', 'Gautam']}
                icon={User}
                dark={dark}
              />
            </div>
          </div>

          {smsForm.paidBy === 'Company' && (
            <div>
              <label className={fieldLabel}>Bank Account</label>
              <SelectDropdown
                value={smsForm.bankId}
                onChange={(val) => setSmsForm({ ...smsForm, bankId: val })}
                options={bankOptions}
                icon={Landmark}
                dark={dark}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={fieldLabel}>Vehicle Plate (Fleet)</label>
              <SelectDropdown
                value={smsForm.vehicle}
                onChange={(val) => setSmsForm({ ...smsForm, vehicle: val })}
                options={vehicleOptions}
                icon={Truck}
                dark={dark}
              />
            </div>
            <div>
              <label className={fieldLabel}>Trip ID / General</label>
              <SelectDropdown
                value={smsForm.tripId}
                onChange={(val) => {
                  const tr = trips.find((x) => x.id === val);
                  setSmsForm({ ...smsForm, tripId: val, vehicle: tr?.plate || smsForm.vehicle });
                }}
                options={tripOptions}
                icon={MapPin}
                dark={dark}
              />
            </div>
          </div>

          <div>
            <label className={fieldLabel}>Category</label>
            <SelectDropdown
              value={smsForm.category}
              onChange={(val) => setSmsForm({ ...smsForm, category: val })}
              options={(smsForm.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => ({ value: c, label: c, icon: Tag }))}
              icon={Tag}
              dark={dark}
            />
          </div>

          <div>
            <label className={fieldLabel}>Description / Merchant</label>
            <input required value={smsForm.desc} onChange={(e) => setSmsForm({ ...smsForm, desc: e.target.value })} placeholder="Merchant or note" className={fieldInput} />
          </div>

          <button type="submit" className="w-full py-3 rounded-xl bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold uppercase tracking-wider shadow-sm">
            Save SMS Transaction
          </button>
        </form>
      </Modal>

      {/* Add / Edit Income & Expense Modal */}
      <Modal
        open={entryOpen}
        onClose={() => setEntryOpen(false)}
        title={editingEntry ? 'Edit Transaction' : (entryForm.type === 'income' ? 'Add Income Entry' : 'Add Expense Entry')}
        dark={dark}
      >
        <form onSubmit={handleSaveEntry} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={fieldLabel}>Type</label>
              <SelectDropdown
                value={entryForm.type}
                onChange={(val) => setEntryForm({ ...entryForm, type: val, category: val === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0] })}
                options={[
                  { value: 'income', label: 'Income' },
                  { value: 'expense', label: 'Expense' }
                ]}
                dark={dark}
              />
            </div>
            <div>
              <label className={fieldLabel}>Date</label>
              <DatePickerField value={entryForm.date} onChange={(d) => setEntryForm({ ...entryForm, date: d })} dark={dark} inputCls={inputCls} />
            </div>
            <div>
              <label className={fieldLabel}>Paid By</label>
              <SelectDropdown
                value={entryForm.paidBy}
                onChange={(val) => setEntryForm({ ...entryForm, paidBy: val })}
                options={['Company', 'Anand', 'Gautam']}
                icon={User}
                dark={dark}
              />
            </div>
            <div>
              <label className={fieldLabel}>Bank Account</label>
              <SelectDropdown
                value={entryForm.bankId}
                onChange={(val) => setEntryForm({ ...entryForm, bankId: val })}
                options={bankOptions}
                icon={Landmark}
                dark={dark}
              />
            </div>
            <div>
              <label className={fieldLabel}>Vehicle Plate (Fleet)</label>
              <SelectDropdown
                value={entryForm.vehicle}
                onChange={(val) => setEntryForm({ ...entryForm, vehicle: val })}
                options={vehicleOptions}
                icon={Truck}
                dark={dark}
              />
            </div>
            <div>
              <label className={fieldLabel}>Trip ID / General</label>
              <SelectDropdown
                value={entryForm.tripId}
                onChange={(val) => {
                  const tr = trips.find((x) => x.id === val);
                  setEntryForm({ ...entryForm, tripId: val, vehicle: tr?.plate || entryForm.vehicle });
                }}
                options={tripOptions}
                icon={MapPin}
                dark={dark}
              />
            </div>
          </div>

          <div>
            <label className={fieldLabel}>Category</label>
            <SelectDropdown
              value={entryForm.category}
              onChange={(val) => setEntryForm({ ...entryForm, category: val })}
              options={(entryForm.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => ({ value: c, label: c, icon: Tag }))}
              icon={Tag}
              dark={dark}
            />
          </div>

          <div>
            <label className={fieldLabel}>Description</label>
            <input required value={entryForm.desc} onChange={(e) => setEntryForm({ ...entryForm, desc: e.target.value })} placeholder="Expense or income note" className={fieldInput} />
          </div>

          <div>
            <label className={fieldLabel}>Amount (₹)</label>
            <input type="number" required value={entryForm.amount} onChange={(e) => setEntryForm({ ...entryForm, amount: e.target.value })} placeholder="500" className={`font-mono-num ${fieldInput}`} />
          </div>

          <button
            type="submit"
            className={`w-full py-3 rounded-xl text-white text-xs font-bold uppercase tracking-wider shadow-sm transition ${
              entryForm.type === 'income' ? 'bg-[#16A34A] hover:bg-green-700' : 'bg-[#DC2626] hover:bg-red-700'
            }`}
          >
            {entryForm.type === 'income' ? 'Save Income' : 'Save Expense'}
          </button>
        </form>
      </Modal>

      {/* UPI QR Quick Modal */}
      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="Veltrix Payment QR" dark={dark} maxWidth="max-w-xs">
        <div className="text-center space-y-3">
          <div className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col items-center shadow-sm">
            {upiConfig?.qrDataUrl ? (
              <img src={upiConfig.qrDataUrl} alt="UPI QR Code" className="w-56 h-56 object-contain rounded-lg" />
            ) : (
              <img
                src="/VelrtixQR.png"
                alt="M/S Veltrix UPI QR Code"
                className="w-56 h-56 object-contain rounded-lg"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  const fb = e.currentTarget.nextElementSibling;
                  if (fb) fb.style.display = 'flex';
                }}
              />
            )}
            <div className="hidden w-48 h-48 flex-col items-center justify-center text-slate-400">
              <QrCode className="w-24 h-24 text-[#0B193C]" />
              <span className="text-[10px] font-semibold mt-2">Upload QR in Bank &amp; UPI Drawer</span>
            </div>
            <div className="font-display text-xs font-extrabold text-[#0B193C] mt-2">M/S VELTRIX</div>
            <div className="text-[11px] font-mono-num text-slate-500">{upiConfig?.id || 'veltrix@ybl'}</div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                navigator.clipboard?.writeText(upiConfig?.id || 'veltrix@ybl');
                setCopiedUpi(true);
                showToast(`Copied UPI ID: ${upiConfig?.id || 'veltrix@ybl'}`);
                setTimeout(() => setCopiedUpi(false), 1800);
              }}
              className="py-2.5 rounded-xl bg-[#059669] text-white text-xs font-bold uppercase flex items-center justify-center gap-1.5"
            >
              {copiedUpi ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} Copy
            </button>
            {isAdmin && (
              <button
                onClick={() => { setQrOpen(false); openBankDrawer(); }}
                className="py-2.5 rounded-xl bg-[#0B193C] text-white text-xs font-bold uppercase"
              >
                Edit UPI
              </button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ============================================================================
// 7. LEDGER BOOK (MONTH-WISE REPORT & ANAND/GAUTAM SETTLEMENTS)
// ============================================================================
function LedgerBookView({ ledger, setLedger, banks, fleet, trips, setTrips, dark, cardCls, headingText, mutedText, inputCls, showToast }) {
  const [person, setPerson] = useState('all');
  const [selectedParty, setSelectedParty] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const fleetPlates = useMemo(() => fleet.map((f) => f.plate).filter(Boolean), [fleet]);
  const [form, setForm] = useState({ date: getTodayLocalIso(), paidBy: 'Anand', type: 'expense', vehicle: fleetPlates[0] || 'GENERAL', tripId: 'GENERAL', category: EXPENSE_CATEGORIES[0], desc: '', amount: '' });

  const personal = ledger.filter((e) => e.paidBy === 'Anand' || e.paidBy === 'Gautam');
  const sum = (p) => personal.filter((e) => e.paidBy === p).reduce((s, e) => s + (e.type === 'expense' ? Number(e.amount) : -Number(e.amount)), 0);
  const anand = sum('Anand');
  const gautam = sum('Gautam');
  const diff = Math.abs(anand - gautam) / 2;

  const partyChips = useMemo(() => {
    const map = {};
    personal.forEach((e) => {
      const key = `${e.paidBy} • ${e.vehicle || 'GENERAL'}`;
      map[key] = (map[key] || 0) + (e.type === 'expense' ? Number(e.amount) : -Number(e.amount));
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [personal]);

  const rows = personal.filter((e) => {
    if (person !== 'all' && e.paidBy !== person) return false;
    if (selectedParty && `${e.paidBy} • ${e.vehicle || 'GENERAL'}` !== selectedParty) return false;
    return true;
  });

  const totalBank = banks.reduce((s, b) => s + Number(b.balance || 0), 0);
  const totalInc = ledger.filter((e) => e.type === 'income').reduce((s, e) => s + Number(e.amount), 0);
  const totalExp = ledger.filter((e) => e.type === 'expense').reduce((s, e) => s + Number(e.amount), 0);
  const openingBal = totalBank - (totalInc - totalExp);

  const catTotals = useMemo(() => {
    const map = {};
    ledger.filter((e) => e.type === 'expense').forEach((e) => {
      const k = (e.category || 'OTHER').toUpperCase();
      map[k] = (map[k] || 0) + Number(e.amount || 0);
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [ledger]);

  const handleAdd = (e) => {
    e.preventDefault();
    const amt = Number(form.amount) || 0;
    const isGeneral = !form.tripId || form.tripId === 'GENERAL';
    const item = { ...form, tripId: isGeneral ? 'GENERAL' : form.tripId, id: 'L-P-' + Date.now(), time: formatTimeNow(), amount: amt, source: 'LedgerBook', bankId: '' };
    setLedger((p) => [item, ...p]);
    if (form.type === 'expense' && !isGeneral) {
      setTrips((p) => p.map((t) => (t.id === form.tripId ? { ...t, expenses: [...(t.expenses || []), { id: item.id, category: form.category, amount: amt }] } : t)));
    }
    setAddOpen(false);
    showToast('Partner entry added & synced');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h1 className={`font-display text-lg font-extrabold tracking-tight ${headingText}`}>Ledger Book</h1><p className={`text-[11px] ${mutedText}`}>Month-wise financial report &amp; Anand/Gautam settlements</p></div>
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => { downloadCSV('veltrix-monthly-report.csv', ['Metric', 'Amount'], [['Opening Balance', openingBal], ['Total Income', totalInc], ['Total Expense', totalExp], ['Closing Balance', totalBank]]); showToast('Report CSV exported'); }} className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 ${cardCls}`}><Download className="w-3.5 h-3.5" /> Report CSV</button>
          <button onClick={() => { downloadCSV('veltrix-ledger-book.csv', ['Date', 'Partner', 'Vehicle', 'TripID', 'Category', 'Description', 'Amount'], rows.map((e) => [e.date, e.paidBy, e.vehicle, e.tripId, e.category, e.desc, e.amount])); showToast('Ledger CSV exported'); }} className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 ${cardCls}`}><Download className="w-3.5 h-3.5" /> Ledger CSV</button>
          <button onClick={() => setAddOpen(true)} className="px-3 py-1.5 rounded-lg bg-[#0B193C] text-white text-xs font-semibold flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Entry</button>
        </div>
      </div>

      <section className={`rounded-xl border border-t-[3px] border-t-[#0B193C] p-4 space-y-3 ${cardCls}`}>
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Month-Wise Financial Report</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
          <div className={`p-3 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}><span className="text-[10px] font-bold uppercase text-slate-400">Opening Balance</span><div className="font-display font-mono-num text-base font-extrabold mt-0.5">{inr(openingBal)}</div></div>
          <div className={`p-3 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}><span className="text-[10px] font-bold uppercase text-[#059669]">Total Income</span><div className="font-display font-mono-num text-base font-extrabold text-[#059669] mt-0.5">{inr(totalInc)}</div></div>
          <div className={`p-3 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}><span className="text-[10px] font-bold uppercase text-[#E11D48]">Total Expense</span><div className="font-display font-mono-num text-base font-extrabold text-[#E11D48] mt-0.5">{inr(totalExp)}</div></div>
          <div className={`p-3 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}><span className="text-[10px] font-bold uppercase text-slate-400">Closing Balance</span><div className="font-display font-mono-num text-base font-extrabold mt-0.5">{inr(totalBank)}</div></div>
        </div>
        <div className="space-y-1.5 pt-1">
          <div className="text-[10px] font-bold uppercase text-slate-400">Expense Breakdown by Category</div>
          {catTotals.map(([cat, amt]) => {
            const pct = totalExp > 0 ? Math.round((amt / totalExp) * 100) : 0;
            return (
              <div key={cat} className="space-y-0.5">
                <div className="flex justify-between text-[11px] font-semibold"><span>{cat} <span className="text-slate-400">({pct}%)</span></span><span className="font-mono-num">{inr(amt)}</span></div>
                <div className={`w-full h-1.5 rounded-full overflow-hidden ${dark ? 'bg-slate-800' : 'bg-slate-100'}`}><div className="h-full bg-[#0B193C] rounded-full" style={{ width: `${pct}%` }} /></div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className={`rounded-xl border p-3.5 ${cardCls}`}><div className="text-[10px] font-bold uppercase text-blue-500">Anand Paid (Net)</div><div className={`font-display font-mono-num text-xl font-extrabold mt-1 ${headingText}`}>{inr(anand)}</div></div>
        <div className={`rounded-xl border p-3.5 ${cardCls}`}><div className="text-[10px] font-bold uppercase text-violet-500">Gautam Paid (Net)</div><div className={`font-display font-mono-num text-xl font-extrabold mt-1 ${headingText}`}>{inr(gautam)}</div></div>
        <div className={`rounded-xl border border-l-[3px] border-l-[#059669] p-3.5 ${cardCls}`}>
          <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1"><Scale className="w-3.5 h-3.5 text-[#059669]" /> Combined &amp; Settlement</div>
          <div className="text-xs font-bold text-[#059669] mt-1">{anand === gautam ? 'All Settled' : `${anand > gautam ? 'Gautam owes Anand' : 'Anand owes Gautam'} ${inr(diff)}`}</div>
          <div className="text-[10px] font-mono-num text-slate-400 mt-0.5">Combined: {inr(anand + gautam)}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`inline-flex p-0.5 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-slate-100 border-[#E2E8F0]'}`}>
          {['all', 'Anand', 'Gautam'].map((p) => (
            <button key={p} onClick={() => { setPerson(p); setSelectedParty(''); }} className={`px-3 py-1 rounded-md text-[10px] font-bold uppercase ${person === p ? 'bg-[#0B193C] text-white' : 'text-slate-500'}`}>{p}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {partyChips.map(([label, val]) => (
            <button key={label} onClick={() => setSelectedParty(selectedParty === label ? '' : label)} className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${selectedParty === label ? 'bg-[#2563EB] text-white border-[#2563EB]' : cardCls}`}>
              {label} ({inr(val)})
            </button>
          ))}
        </div>
      </div>

      <div className={`rounded-xl border overflow-hidden ${cardCls}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[540px] text-xs">
            <thead className={`text-[10px] font-bold uppercase border-b ${dark ? 'bg-[#070D19] border-[#1E293B] text-slate-400' : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-500'}`}>
              <tr><th className="p-2.5">Date</th><th className="p-2.5">Partner</th><th className="p-2.5">Truck / Trip</th><th className="p-2.5">Description</th><th className="p-2.5 text-right">Amount</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-500/15">
              {rows.map((e) => (
                <tr key={e.id} className={dark ? 'hover:bg-slate-900' : 'hover:bg-slate-50/70'}>
                  <td className="p-2.5 font-mono-num text-slate-500">{formatDateShort(e.date)}</td>
                  <td className="p-2.5"><span className={`px-2 py-0.5 rounded text-[10px] font-bold ${e.paidBy === 'Anand' ? 'bg-blue-500/15 text-blue-500' : 'bg-violet-500/15 text-violet-500'}`}>{e.paidBy}</span></td>
                  <td className="p-2.5 font-mono-num font-semibold">{e.vehicle} <span className="text-slate-400">({e.tripId || 'GENERAL'})</span></td>
                  <td className="p-2.5 text-slate-500">{e.desc}</td>
                  <td className="p-2.5 text-right font-mono-num font-bold text-[#E11D48]">{inr(e.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Partner Transaction" dark={dark}>
        <form onSubmit={handleAdd} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <SelectDropdown
              compact
              value={form.paidBy}
              onChange={(val) => setForm({ ...form, paidBy: val })}
              options={['Anand', 'Gautam']}
              icon={User}
              dark={dark}
            />
            <DatePickerField compact value={form.date} onChange={(d) => setForm({ ...form, date: d })} dark={dark} inputCls={inputCls} />
            <SelectDropdown
              compact
              value={form.vehicle}
              onChange={(val) => setForm({ ...form, vehicle: val })}
              options={[{ value: 'GENERAL', label: 'GENERAL' }, ...fleet.map((f) => ({ value: f.plate, label: f.plate, icon: Truck }))]}
              icon={Truck}
              dark={dark}
            />
            <SelectDropdown
              compact
              value={form.tripId}
              onChange={(val) => {
                const tr = trips.find((x) => x.id === val);
                setForm({ ...form, tripId: val, vehicle: tr?.plate || form.vehicle });
              }}
              options={[{ value: 'GENERAL', label: 'GENERAL' }, ...trips.map((t) => ({ value: t.id, label: `${t.id} (${t.plate})`, icon: MapPin }))]}
              icon={MapPin}
              dark={dark}
            />
          </div>
          <SelectDropdown
            value={form.category}
            onChange={(val) => setForm({ ...form, category: val })}
            options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c, icon: Tag }))}
            icon={Tag}
            dark={dark}
          />
          <input required value={form.desc} onChange={(e) => setForm({ ...form, desc: e.target.value })} placeholder="Description" className={`w-full px-3 py-2 text-xs rounded-xl border ${inputCls}`} />
          <input type="number" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="Amount (₹)" className={`w-full px-3 py-2 text-xs font-mono-num rounded-xl border ${inputCls}`} />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0B193C] text-white text-xs font-bold uppercase">Save &amp; Sync</button>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 8. FLEET MANAGEMENT (FULL EDIT + DELETE BESIDE EDIT + SERVICE LIST)
// ============================================================================
function FleetView({ fleet, setFleet, drivers, setDrivers, docs, setDocs, maintLogs, setMaintLogs, trips, setLedger, banks, setBanks, isAdmin, dark, cardCls, headingText, mutedText, inputCls, askPin, showToast }) {
  const [tab, setTab] = useState('vehicles');
  const [search, setSearch] = useState('');
  const [truckModal, setTruckModal] = useState(false);
  const [editingTruck, setEditingTruck] = useState(null);
  const [maintModal, setMaintModal] = useState(false);
  const [editingMaint, setEditingMaint] = useState(null);
  const [driverModal, setDriverModal] = useState(false);
  const [editingDriver, setEditingDriver] = useState(null);
  const [docModal, setDocModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState(null);

  const [tForm, setTForm] = useState({ plate: '', model: '', driver: '', status: 'active' });
  const [mForm, setMForm] = useState({ plate: fleet[0]?.plate || '', type: TRUCK_SERVICE_LIST[0], date: getTodayLocalIso(), cost: '', notes: '', setMaint: true });
  const [dForm, setDForm] = useState({ name: '', phone: '', plate: fleet[0]?.plate || '', baseSalary: 17500, status: 'available' });
  const [docForm, setDocForm] = useState({ plate: fleet[0]?.plate || '', type: 'Insurance', number: '', expiry: '2027-06-30' });

  const q = search.trim().toLowerCase();
  const fleetOpts = fleet.map((f) => ({ value: f.plate, label: f.plate, sublabel: f.model || f.driver, icon: Truck }));

  const openAddTruck = () => {
    setEditingTruck(null);
    setTForm({ plate: '', model: '', driver: '', status: 'active' });
    setTruckModal(true);
  };

  const openEditTruck = (truck) => {
    setEditingTruck(truck);
    setTForm({ plate: truck.plate, model: truck.model, driver: truck.driver, status: truck.status });
    setTruckModal(true);
  };

  const handleSaveTruck = (e) => {
    e.preventDefault();
    const payload = {
      plate: tForm.plate.toUpperCase(),
      model: tForm.model.toUpperCase(),
      driver: tForm.driver,
      status: tForm.status
    };
    if (editingTruck) {
      setFleet((p) => p.map((x) => (x.id === editingTruck.id ? { ...x, ...payload } : x)));
      showToast(`${payload.plate} updated`);
    } else {
      setFleet((p) => [{ id: 'F-' + Date.now(), ...payload }, ...p]);
      showToast('Truck added');
    }
    setTruckModal(false);
    setEditingTruck(null);
  };

  const openAddMaint = () => {
    setEditingMaint(null);
    setMForm({ plate: fleet[0]?.plate || '', type: TRUCK_SERVICE_LIST[0], date: getTodayLocalIso(), cost: '', notes: '', setMaint: true });
    setMaintModal(true);
  };

  const openEditMaint = (m) => {
    setEditingMaint(m);
    setMForm({ plate: m.plate, type: m.type, date: m.date, cost: m.cost, notes: m.notes || '', setMaint: false });
    setMaintModal(true);
  };

  const handleSaveMaint = (e) => {
    e.preventDefault();
    const cost = Number(mForm.cost) || 0;
    const item = {
      id: editingMaint ? editingMaint.id : 'MNT-' + Date.now(),
      plate: mForm.plate.toUpperCase(),
      type: mForm.type,
      date: mForm.date,
      cost,
      notes: mForm.notes
    };
    const bankId = banks[0]?.id || '';
    if (editingMaint) {
      setMaintLogs((p) => p.map((x) => (x.id === editingMaint.id ? item : x)));
      setLedger((p) => p.map((l) => (l.id === editingMaint.id ? { ...l, date: item.date, vehicle: item.plate, desc: `${item.type}${item.notes ? ` — ${item.notes}` : ''}`, amount: cost } : l)));
      showToast('Maintenance record updated');
    } else {
      setMaintLogs((p) => [item, ...p]);
      setLedger((p) => [{
        id: item.id, date: item.date, time: formatTimeNow(), tripId: 'GENERAL', vehicle: item.plate,
        type: 'expense', category: 'MAINTENANCE', desc: `${item.type}${item.notes ? ` — ${item.notes}` : ''}`,
        amount: cost, paidBy: 'Company', bankId, source: 'Maintenance'
      }, ...p]);
      if (bankId && cost > 0) setBanks((p) => p.map((b) => (b.id === bankId ? { ...b, balance: b.balance - cost } : b)));
      if (mForm.setMaint) setFleet((p) => p.map((f) => (f.plate === item.plate ? { ...f, status: 'maintenance' } : f)));
      showToast('Maintenance logged & synced to Ledger');
    }
    setMaintModal(false);
    setEditingMaint(null);
  };

  const openAddDriver = () => {
    setEditingDriver(null);
    setDForm({ name: '', phone: '', plate: fleet[0]?.plate || '', baseSalary: 17500, status: 'available' });
    setDriverModal(true);
  };

  const openEditDriver = (d) => {
    setEditingDriver(d);
    setDForm({ name: d.name, phone: d.phone, plate: d.plate, baseSalary: d.baseSalary || 17500, status: d.status || 'available' });
    setDriverModal(true);
  };

  const handleSaveDriver = (e) => {
    e.preventDefault();
    const payload = { ...dForm, baseSalary: Number(dForm.baseSalary) || 17500 };
    if (editingDriver) {
      setDrivers((p) => p.map((x) => (x.id === editingDriver.id ? { ...x, ...payload } : x)));
      showToast('Driver updated');
    } else {
      setDrivers((p) => [{ id: 'D-' + Date.now(), ...payload }, ...p]);
      showToast('Driver added');
    }
    setDriverModal(false);
    setEditingDriver(null);
  };

  const openAddDoc = () => {
    setEditingDoc(null);
    setDocForm({ plate: fleet[0]?.plate || '', type: 'Insurance', number: '', expiry: '2027-06-30' });
    setDocModal(true);
  };

  const openEditDoc = (doc) => {
    setEditingDoc(doc);
    setDocForm({ plate: doc.plate, type: doc.type, number: doc.number, expiry: doc.expiry });
    setDocModal(true);
  };

  const handleSaveDoc = (e) => {
    e.preventDefault();
    if (editingDoc) {
      setDocs((p) => p.map((x) => (x.id === editingDoc.id ? { ...x, ...docForm } : x)));
      showToast('Document updated');
    } else {
      setDocs((p) => [{ id: 'DOC-' + Date.now(), ...docForm }, ...p]);
      showToast('Document saved');
    }
    setDocModal(false);
    setEditingDoc(null);
  };

  const driverStats = useMemo(() => drivers.map((d) => {
    const dTrips = trips.filter((t) => t.plate === d.plate);
    const dist = dTrips.reduce((s, t) => s + (Number(t.distance) || 0), 0);
    const fuel = dTrips.reduce((s, t) => s + (Number(t.fuelLitres) || 0), 0);
    const idle = dTrips.reduce((s, t) => s + (Number(t.idleHours) || 0), 0);
    return { ...d, tripCount: dTrips.length, dist, fuel, idle, kmpl: fuel > 0 ? dist / fuel : 0 };
  }).sort((a, b) => b.tripCount - a.tripCount), [drivers, trips]);

  const fieldLabel = 'block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1';
  const fieldInput = `w-full px-3 py-2.5 text-sm font-semibold rounded-xl border focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 ${inputCls}`;

  return (
    <div className="space-y-3.5">
      <div>
        <h1 className={`font-display text-xl font-extrabold tracking-tight uppercase ${headingText}`}>Fleet Management</h1>
        <p className={`text-[11px] font-bold uppercase tracking-[0.14em] ${mutedText}`}>Industrial Asset &amp; Driver Registry</p>
      </div>

      {/* 4 KPI Cards with Icons */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <div className={`rounded-2xl border p-3.5 flex items-center justify-between shadow-sm ${cardCls}`}>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Trucks</div>
            <div className={`font-display font-mono-num text-xl font-extrabold mt-0.5 ${headingText}`}>{fleet.length}</div>
          </div>
          <Truck className="w-5 h-5 text-slate-400" />
        </div>
        <div className={`rounded-2xl border p-3.5 flex items-center justify-between shadow-sm ${cardCls}`}>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Active</div>
            <div className={`font-display font-mono-num text-xl font-extrabold mt-0.5 ${headingText}`}>{fleet.filter((f) => f.status === 'active').length}</div>
          </div>
          <Activity className="w-5 h-5 text-slate-400" />
        </div>
        <div className={`rounded-2xl border p-3.5 flex items-center justify-between shadow-sm ${cardCls}`}>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">On Trip</div>
            <div className="font-display font-mono-num text-xl font-extrabold text-[#059669] mt-0.5">{fleet.filter((f) => f.status === 'on-trip').length}</div>
          </div>
          <Navigation className="w-5 h-5 text-[#059669]" />
        </div>
        <div className={`rounded-2xl border p-3.5 flex items-center justify-between shadow-sm ${cardCls}`}>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Maintenance</div>
            <div className="font-display font-mono-num text-xl font-extrabold text-[#D97706] mt-0.5">{fleet.filter((f) => f.status === 'maintenance').length}</div>
          </div>
          <Wrench className="w-5 h-5 text-[#D97706]" />
        </div>
      </div>

      {/* Action Buttons Row */}
      <div className="grid grid-cols-2 gap-2.5">
        <button onClick={openAddTruck} className="py-3 rounded-xl bg-[#0B193C] hover:bg-[#060E24] text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm">
          <Plus className="w-4 h-4" /> Add New Truck
        </button>
        <button onClick={openAddMaint} className="py-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[#D97706] text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5">
          <Wrench className="w-4 h-4" /> Maintenance
        </button>
      </div>

      {/* Search Bar */}
      <div className={`flex items-center border rounded-xl px-3 h-10 ${inputCls}`}>
        <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="SEARCH BY TRUCK NO, DRIVER, ISSUE, STATUS" className="w-full bg-transparent text-xs font-medium focus:outline-none" />
      </div>

      {/* 5 Tabs */}
      <div className={`grid grid-cols-5 p-1 rounded-xl border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-slate-100 border-[#E2E8F0]'}`}>
        {['vehicles', 'maintenance', 'drivers', 'documents', 'reports'].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`py-2 rounded-lg text-[10px] font-bold uppercase tracking-wide transition ${
              tab === t ? (dark ? 'bg-[#0F172A] text-white shadow-sm' : 'bg-white text-[#0B193C] shadow-sm') : 'text-slate-500'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'vehicles' && (
        <div className="space-y-2.5">
          {fleet.filter((f) => !q || `${f.plate} ${f.model} ${f.driver} ${f.status}`.toLowerCase().includes(q)).map((f) => {
            const tripCount = trips.filter((t) => t.plate === f.plate).length;
            const idleHours = trips.filter((t) => t.plate === f.plate).reduce((s, t) => s + (Number(t.idleHours) || 0), 0);
            const isOnTrip = f.status === 'on-trip';
            const isMaint = f.status === 'maintenance';
            return (
              <div key={f.id} className={`rounded-2xl border p-4 shadow-sm ${cardCls}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-[#0B193C]'}`}>
                      <Truck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-mono-num text-base font-extrabold leading-tight">{f.plate}</div>
                      <div className={`text-[11px] font-semibold uppercase tracking-wide mt-0.5 ${mutedText}`}>{f.model}</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>Driver: {f.driver || 'Unassigned'}</span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase font-mono-num ${dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>Trips: {tripCount}</span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase font-mono-num bg-amber-500/15 text-[#D97706]">Idle: {idleHours.toFixed(1)} hrs</span>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditTruck(f)}
                          className={`px-3 py-1.5 rounded-lg border text-[10px] font-bold uppercase inline-flex items-center gap-1.5 ${dark ? 'border-slate-700 hover:bg-slate-800 text-slate-200' : 'border-slate-200 hover:bg-slate-50 text-[#0B193C]'}`}
                        >
                          <Pencil className="w-3 h-3" /> Edit
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => askPin('Delete Vehicle?', `Remove ${f.plate} from fleet?`, () => { setFleet((p) => p.filter((x) => x.id !== f.id)); showToast(`Deleted ${f.plate}`, 'danger'); })}
                            className="px-3 py-1.5 rounded-lg border border-rose-500/30 text-[#E11D48] hover:bg-rose-500/10 text-[10px] font-bold uppercase inline-flex items-center gap-1.5"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[9px] font-extrabold uppercase whitespace-nowrap border ${
                    isOnTrip
                      ? 'bg-emerald-500/10 text-[#059669] border-emerald-500/30'
                      : isMaint
                      ? 'bg-amber-500/10 text-[#D97706] border-amber-500/30'
                      : 'bg-blue-500/10 text-blue-500 border-blue-500/30'
                  }`}>
                    {f.status.replace('-', ' ')}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'maintenance' && (
        <div className="space-y-2">
          {maintLogs.filter((m) => !q || `${m.plate} ${m.type} ${m.notes}`.toLowerCase().includes(q)).map((m) => (
            <div key={m.id} className={`rounded-xl border border-l-[3px] border-l-[#D97706] p-3.5 flex items-center justify-between gap-3 ${cardCls}`}>
              <div>
                <div className="text-xs font-bold"><span className="font-mono-num">{m.plate}</span> — {m.type}</div>
                <div className={`text-[11px] ${mutedText}`}>{formatDateShort(m.date)} &bull; {m.notes || 'Synced with Ledger'}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-mono-num font-bold text-[#E11D48]">{inr(m.cost)}</span>
                <button onClick={() => openEditMaint(m)} className="p-1.5 rounded-lg border border-slate-500/20 text-slate-400 hover:text-[#0B193C]" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                {isAdmin && (
                  <button onClick={() => askPin('Delete Maintenance?', `Remove ${m.type} for ${m.plate}?`, () => { setMaintLogs((p) => p.filter((x) => x.id !== m.id)); setLedger((p) => p.filter((l) => l.id !== m.id)); showToast('Maintenance removed', 'danger'); })} className="p-1.5 text-slate-400 hover:text-[#E11D48]"><Trash2 className="w-3.5 h-3.5" /></button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'drivers' && (
        <div className="space-y-2.5">
          <div className="flex justify-end">
            <button onClick={openAddDriver} className="px-3 py-1.5 rounded-xl bg-[#0B193C] text-white text-xs font-bold uppercase">+ Add Driver</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {drivers.filter((d) => !q || `${d.name} ${d.plate} ${d.phone}`.toLowerCase().includes(q)).map((d) => (
              <div key={d.id} className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${cardCls}`}>
                <div>
                  <div className="text-sm font-bold">{d.name}</div>
                  <div className={`text-[11px] font-mono-num ${mutedText}`}>{d.plate} &bull; {d.phone} &bull; {inr(d.baseSalary || 17500)}/mo</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => openEditDriver(d)} className="p-1.5 rounded-lg border border-slate-500/20 text-slate-400 hover:text-[#0B193C]" title="Edit Driver"><Pencil className="w-3.5 h-3.5" /></button>
                  {isAdmin && (
                    <button onClick={() => askPin('Delete Driver?', `Remove driver ${d.name}?`, () => { setDrivers((p) => p.filter((x) => x.id !== d.id)); showToast(`Deleted ${d.name}`, 'danger'); })} className="p-1.5 rounded-lg border border-rose-500/30 text-[#E11D48] hover:bg-rose-500/10" title="Delete Driver"><Trash2 className="w-3.5 h-3.5" /></button>
                  )}
                  <button onClick={() => setDrivers((p) => p.map((x) => (x.id === d.id ? { ...x, status: x.status === 'on-leave' ? 'available' : 'on-leave' } : x)))} className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${d.status === 'on-trip' ? 'bg-emerald-500/15 text-[#059669]' : d.status === 'on-leave' ? 'bg-amber-500/15 text-[#D97706]' : 'bg-blue-500/15 text-blue-500'}`}>
                    {d.status}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-2.5">
          <div className="flex justify-end">
            <button onClick={openAddDoc} className="px-3 py-1.5 rounded-xl bg-[#0B193C] text-white text-xs font-bold uppercase">+ Add Document</button>
          </div>
          {docs.filter((doc) => !q || `${doc.plate} ${doc.type} ${doc.number}`.toLowerCase().includes(q)).map((doc) => {
            const days = getDaysUntil(doc.expiry);
            const expired = days < 0;
            const soon = days >= 0 && days <= 30;
            return (
              <div key={doc.id} className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${cardCls}`}>
                <div className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4 text-slate-400" />
                  <div>
                    <div className="text-xs font-bold"><span className="font-mono-num">{doc.plate}</span> — {doc.type}</div>
                    <div className={`text-[11px] font-mono-num ${mutedText}`}>No: {doc.number} &bull; Expiry: {formatDateShort(doc.expiry)}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => openEditDoc(doc)} className="p-1.5 rounded-lg border border-slate-500/20 text-slate-400 hover:text-[#0B193C]" title="Edit Document"><Pencil className="w-3.5 h-3.5" /></button>
                  {isAdmin && (
                    <button onClick={() => askPin('Delete Document?', `Remove ${doc.type} for ${doc.plate}?`, () => { setDocs((p) => p.filter((x) => x.id !== doc.id)); showToast(`Deleted ${doc.type}`, 'danger'); })} className="p-1.5 rounded-lg border border-rose-500/30 text-[#E11D48] hover:bg-rose-500/10" title="Delete Document"><Trash2 className="w-3.5 h-3.5" /></button>
                  )}
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono-num ${expired ? 'bg-rose-500/15 text-[#E11D48]' : soon ? 'bg-amber-500/15 text-[#D97706]' : 'bg-emerald-500/15 text-[#059669]'}`}>
                    {expired ? `Expired ${Math.abs(days)}d` : soon ? `Due in ${days}d` : 'Valid'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div className={`rounded-xl border border-t-[3px] border-t-[#059669] p-3.5 ${cardCls}`}>
              <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><Award className="w-3.5 h-3.5 text-[#059669]" /> Most Trips</div>
              <div className="font-display text-sm font-bold mt-1">{driverStats[0]?.name || '—'}</div>
              <div className="text-[11px] text-[#059669] font-mono-num">{driverStats[0]?.tripCount || 0} trips &bull; {driverStats[0]?.dist || 0} km</div>
            </div>
            <div className={`rounded-xl border border-t-[3px] border-t-[#0B193C] p-3.5 ${cardCls}`}>
              <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><Fuel className="w-3.5 h-3.5 text-blue-500" /> Best Mileage</div>
              <div className="font-display text-sm font-bold mt-1">{[...driverStats].sort((a, b) => b.kmpl - a.kmpl)[0]?.name || '—'}</div>
              <div className="text-[11px] text-blue-500 font-mono-num">{([...driverStats].sort((a, b) => b.kmpl - a.kmpl)[0]?.kmpl || 0).toFixed(2)} km/L</div>
            </div>
            <div className={`rounded-xl border border-t-[3px] border-t-[#D97706] p-3.5 flex items-center justify-between ${cardCls}`}>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Export Report</div>
                <div className="text-xs font-semibold mt-1">Driver &amp; Fuel CSV</div>
              </div>
              <button onClick={() => { downloadCSV('veltrix-fleet-report.csv', ['Driver', 'Plate', 'Trips', 'Distance', 'Fuel(L)', 'km/L', 'Idle(h)'], driverStats.map((d) => [d.name, d.plate, d.tripCount, d.dist, d.fuel, d.kmpl.toFixed(2), d.idle.toFixed(1)])); showToast('Fleet Report CSV exported'); }} className="px-3 py-1.5 rounded-lg bg-[#0B193C] text-white text-xs font-semibold">CSV</button>
            </div>
          </div>
          <div className={`rounded-xl border overflow-hidden ${cardCls}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[560px] text-xs">
                <thead className={`text-[10px] font-bold uppercase border-b ${dark ? 'bg-[#070D19] border-[#1E293B] text-slate-400' : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-500'}`}>
                  <tr><th className="p-2.5">Driver</th><th className="p-2.5">Truck</th><th className="p-2.5 text-right">Trips</th><th className="p-2.5 text-right">Distance</th><th className="p-2.5 text-right">Fuel (L)</th><th className="p-2.5 text-right">km / L</th><th className="p-2.5 text-right">Idle</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-500/15">
                  {driverStats.map((d) => (
                    <tr key={d.id}>
                      <td className="p-2.5 font-bold">{d.name}</td>
                      <td className="p-2.5 font-mono-num">{d.plate}</td>
                      <td className="p-2.5 text-right font-mono-num">{d.tripCount}</td>
                      <td className="p-2.5 text-right font-mono-num">{d.dist} km</td>
                      <td className="p-2.5 text-right font-mono-num">{d.fuel} L</td>
                      <td className="p-2.5 text-right font-mono-num font-bold text-[#059669]">{d.fuel > 0 ? d.kmpl.toFixed(2) : '—'}</td>
                      <td className="p-2.5 text-right font-mono-num text-[#D97706]">{d.idle.toFixed(1)}h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Truck Modal */}
      <Modal open={truckModal} onClose={() => setTruckModal(false)} title={editingTruck ? `Edit ${editingTruck.plate}` : 'Add New Truck'} dark={dark}>
        <form onSubmit={handleSaveTruck} className="space-y-3">
          <div><label className={fieldLabel}>Plate Number</label><input required value={tForm.plate} onChange={(e) => setTForm({ ...tForm, plate: e.target.value })} placeholder="CG13BC0148" className={`font-mono-num uppercase ${fieldInput}`} /></div>
          <div><label className={fieldLabel}>Model</label><input required value={tForm.model} onChange={(e) => setTForm({ ...tForm, model: e.target.value })} placeholder="ASHOK LEYLAND" className={fieldInput} /></div>
          <div><label className={fieldLabel}>Assigned Driver</label><input required value={tForm.driver} onChange={(e) => setTForm({ ...tForm, driver: e.target.value })} placeholder="Driver Name" className={fieldInput} /></div>
          <div>
            <label className={fieldLabel}>Status</label>
            <SelectDropdown
              value={tForm.status}
              onChange={(val) => setTForm({ ...tForm, status: val })}
              options={[
                { value: 'active', label: 'Active', icon: Activity },
                { value: 'on-trip', label: 'On Trip', icon: Navigation },
                { value: 'maintenance', label: 'Maintenance', icon: Wrench }
              ]}
              dark={dark}
            />
          </div>
          <button type="submit" className="w-full py-3 rounded-xl bg-[#0B193C] text-white text-xs font-bold uppercase tracking-wider">{editingTruck ? 'Update Truck' : 'Save Truck'}</button>
        </form>
      </Modal>

      {/* Add / Edit Maintenance Modal with Full Truck Service List */}
      <Modal open={maintModal} onClose={() => setMaintModal(false)} title={editingMaint ? 'Edit Maintenance Log' : 'Log Maintenance'} dark={dark}>
        <form onSubmit={handleSaveMaint} className="space-y-3">
          <div>
            <label className={fieldLabel}>Truck Plate</label>
            <SelectDropdown
              value={mForm.plate}
              onChange={(val) => setMForm({ ...mForm, plate: val })}
              options={fleetOpts}
              icon={Truck}
              dark={dark}
            />
          </div>
          <div>
            <label className={fieldLabel}>Service / Repair Type</label>
            <SelectDropdown
              value={mForm.type}
              onChange={(val) => setMForm({ ...mForm, type: val })}
              options={TRUCK_SERVICE_LIST.map((srv) => ({ value: srv, label: srv, icon: Wrench }))}
              icon={Wrench}
              dark={dark}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={fieldLabel}>Date</label><DatePickerField value={mForm.date} onChange={(d) => setMForm({ ...mForm, date: d })} dark={dark} inputCls={inputCls} /></div>
            <div><label className={fieldLabel}>Cost (₹)</label><input type="number" required value={mForm.cost} onChange={(e) => setMForm({ ...mForm, cost: e.target.value })} placeholder="Cost (₹)" className={`font-mono-num ${fieldInput}`} /></div>
          </div>
          <div><label className={fieldLabel}>Notes</label><input value={mForm.notes} onChange={(e) => setMForm({ ...mForm, notes: e.target.value })} placeholder="Workshop / mechanic notes" className={fieldInput} /></div>
          <button type="submit" className="w-full py-3 rounded-xl bg-[#D97706] text-white text-xs font-bold uppercase tracking-wider">{editingMaint ? 'Update Maintenance' : 'Save & Sync to Ledger'}</button>
        </form>
      </Modal>

      {/* Add / Edit Driver Modal */}
      <Modal open={driverModal} onClose={() => setDriverModal(false)} title={editingDriver ? `Edit Driver ${editingDriver.name}` : 'Add Driver'} dark={dark}>
        <form onSubmit={handleSaveDriver} className="space-y-3">
          <div><label className={fieldLabel}>Driver Name</label><input required value={dForm.name} onChange={(e) => setDForm({ ...dForm, name: e.target.value })} placeholder="Driver Name" className={fieldInput} /></div>
          <div><label className={fieldLabel}>Phone Number</label><input required value={dForm.phone} onChange={(e) => setDForm({ ...dForm, phone: e.target.value })} placeholder="Phone Number" className={fieldInput} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={fieldLabel}>Assigned Truck</label>
              <SelectDropdown
                value={dForm.plate}
                onChange={(val) => setDForm({ ...dForm, plate: val })}
                options={fleetOpts}
                icon={Truck}
                dark={dark}
              />
            </div>
            <div><label className={fieldLabel}>Base Salary (₹)</label><input type="number" value={dForm.baseSalary} onChange={(e) => setDForm({ ...dForm, baseSalary: e.target.value })} className={`font-mono-num ${fieldInput}`} /></div>
          </div>
          <button type="submit" className="w-full py-3 rounded-xl bg-[#0B193C] text-white text-xs font-bold uppercase tracking-wider">{editingDriver ? 'Update Driver' : 'Save Driver'}</button>
        </form>
      </Modal>

      {/* Add / Edit Document Modal */}
      <Modal open={docModal} onClose={() => setDocModal(false)} title={editingDoc ? 'Edit Document' : 'Add Document'} dark={dark}>
        <form onSubmit={handleSaveDoc} className="space-y-3">
          <div>
            <label className={fieldLabel}>Truck Plate</label>
            <SelectDropdown
              value={docForm.plate}
              onChange={(val) => setDocForm({ ...docForm, plate: val })}
              options={fleetOpts}
              icon={Truck}
              dark={dark}
            />
          </div>
          <div><label className={fieldLabel}>Document Type</label><input required value={docForm.type} onChange={(e) => setDocForm({ ...docForm, type: e.target.value })} placeholder="Insurance / PUC / Permit" className={fieldInput} /></div>
          <div><label className={fieldLabel}>Document Number</label><input required value={docForm.number} onChange={(e) => setDocForm({ ...docForm, number: e.target.value })} placeholder="Document Number" className={`font-mono-num ${fieldInput}`} /></div>
          <div><label className={fieldLabel}>Expiry Date</label><DatePickerField value={docForm.expiry} onChange={(d) => setDocForm({ ...docForm, expiry: d })} dark={dark} inputCls={inputCls} /></div>
          <button type="submit" className="w-full py-3 rounded-xl bg-[#0B193C] text-white text-xs font-bold uppercase tracking-wider">{editingDoc ? 'Update Document' : 'Save Document'}</button>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 9. LIVE GPS TRACKING
// ============================================================================
function LiveGpsView({ fleet, trips, gpsData, setGpsData, dark, cardCls, headingText, mutedText, inputCls, showToast }) {
  const [selectedPlate, setSelectedPlate] = useState(fleet[0]?.plate || 'CG13BC0148');
  const [linkModal, setLinkModal] = useState(false);
  const [linkPlate, setLinkPlate] = useState(fleet[0]?.plate || 'CG13BC0148');
  const [linkUrl, setLinkUrl] = useState('');
  const [openLogPlate, setOpenLogPlate] = useState('');
  const [watching, setWatching] = useState(false);
  const watchRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setGpsData((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((plate) => {
          const rec = next[plate];
          if (!rec) return;
          next[plate] = {
            ...rec,
            moveSec: rec.state === 'moving' ? (rec.moveSec || 0) + 1 : (rec.moveSec || 0),
            idleSec: rec.state !== 'moving' ? (rec.idleSec || 0) + 1 : (rec.idleSec || 0)
          };
        });
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [setGpsData]);

  useEffect(() => () => {
    if (watchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchRef.current);
    }
  }, []);

  const toggleLiveWatch = () => {
    if (watching) {
      if (watchRef.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
      setWatching(false);
      showToast('Live GPS Watch stopped');
      return;
    }
    if (!navigator.geolocation) return showToast('Geolocation not supported in browser', 'danger');
    setWatching(true);
    showToast(`Watching live GPS for ${selectedPlate}`);
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setGpsData((prev) => ({
          ...prev,
          [selectedPlate]: {
            ...(prev[selectedPlate] || { state: 'moving', moveSec: 0, idleSec: 0, logs: [] }),
            lat, lng, url: `https://www.google.com/maps?q=${lat},${lng}`, state: 'moving'
          }
        }));
      },
      () => {
        setWatching(false);
        showToast('GPS permission denied or unavailable', 'danger');
      },
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
  };

  const activeGps = gpsData[selectedPlate] || { lat: 22.3595, lng: 82.7501, state: 'idle', moveSec: 0, idleSec: 0, logs: [] };
  const embedSrc = `https://maps.google.com/maps?q=${activeGps.lat},${activeGps.lng}&z=14&output=embed`;

  const handleSaveLink = (e) => {
    e.preventDefault();
    const coords = extractCoordsFromUrl(linkUrl);
    setGpsData((prev) => ({
      ...prev,
      [linkPlate]: {
        ...(prev[linkPlate] || { state: 'idle', moveSec: 0, idleSec: 0, logs: [] }),
        url: linkUrl,
        lat: coords ? coords.lat : (prev[linkPlate]?.lat || 22.3595),
        lng: coords ? coords.lng : (prev[linkPlate]?.lng || 82.7501)
      }
    }));
    setSelectedPlate(linkPlate);
    setLinkModal(false);
    setLinkUrl('');
    showToast(coords ? `Coordinates extracted for ${linkPlate}` : `GPS link saved for ${linkPlate}`);
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h1 className={`font-display text-lg font-extrabold tracking-tight ${headingText}`}>Live GPS Tracking</h1><p className={`text-[11px] ${mutedText}`}>Embedded Google Maps, browser geolocation &amp; live movement/idle telemetry</p></div>
        <div className="flex flex-wrap gap-1.5">
          <button onClick={toggleLiveWatch} className={`px-3 py-1.5 rounded-lg text-white text-xs font-semibold flex items-center gap-1.5 ${watching ? 'bg-[#E11D48]' : 'bg-[#059669]'}`}>
            <Radio className="w-3.5 h-3.5" /> {watching ? 'Stop Live Watch' : 'Start Live GPS Watch'}
          </button>
          <button onClick={() => { setLinkPlate(selectedPlate); setLinkModal(true); }} className="px-3 py-1.5 rounded-lg bg-[#0B193C] text-white text-xs font-semibold flex items-center gap-1.5">
            <Locate className="w-3.5 h-3.5" /> Add GPS Link
          </button>
        </div>
      </div>

      <div className={`rounded-xl border border-t-[3px] border-t-[#0B193C] overflow-hidden ${cardCls}`}>
        <div className={`px-3.5 py-2 border-b flex items-center justify-between text-xs ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
          <span className="font-mono-num font-bold flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-[#059669]" /> {selectedPlate} ({Number(activeGps.lat).toFixed(4)}, {Number(activeGps.lng).toFixed(4)})</span>
          <a href={`https://www.google.com/maps?q=${activeGps.lat},${activeGps.lng}`} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-blue-500 flex items-center gap-1">Open Full Map <ExternalLink className="w-3 h-3" /></a>
        </div>
        <iframe title="Live GPS Map" src={embedSrc} className="w-full h-56 border-0 bg-slate-200" loading="lazy" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {fleet.map((v) => {
          const g = gpsData[v.plate] || { lat: 22.0797, lng: 82.1409, state: 'idle', moveSec: 0, idleSec: 0, logs: [] };
          const activeTrip = trips.find((t) => t.plate === v.plate && t.status === 'ongoing');
          const isMoving = g.state === 'moving';
          const logOpen = openLogPlate === v.plate;
          return (
            <div
              key={v.id}
              onClick={() => setSelectedPlate(v.plate)}
              className={`rounded-xl border p-3.5 space-y-2.5 cursor-pointer ${selectedPlate === v.plate ? 'border-[#2563EB] ring-1 ring-[#2563EB]' : ''} ${cardCls}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono-num text-sm font-bold">{v.plate}</div>
                  <div className={`text-[11px] ${mutedText}`}>{v.driver} &bull; {v.model}</div>
                  {activeTrip && <div className="text-[10px] font-bold text-[#059669] mt-0.5">Trip {activeTrip.id}: {activeTrip.origin} → {activeTrip.destination}</div>}
                </div>
                <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${isMoving ? 'bg-emerald-500/15 text-[#059669]' : 'bg-amber-500/15 text-[#D97706]'}`}>{g.state}</span>
              </div>

              <div className={`grid grid-cols-2 gap-2 p-2 rounded-lg border text-xs ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
                <div><div className="text-[9px] font-bold uppercase text-slate-400">Movement Time</div><div className="font-mono-num font-bold text-[#059669]">{formatDuration(g.moveSec)}</div></div>
                <div><div className="text-[9px] font-bold uppercase text-slate-400">Idle Time</div><div className="font-mono-num font-bold text-[#D97706]">{formatDuration(g.idleSec)}</div></div>
              </div>

              {logOpen && (
                <div className={`p-2 rounded-lg border text-[11px] space-y-1 ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-slate-50 border-[#E2E8F0]'}`}>
                  {(g.logs || []).length === 0 ? (
                    <div className="text-slate-400 text-center py-1">No state transitions logged yet.</div>
                  ) : (
                    g.logs.map((l, i) => (
                      <div key={i} className="flex justify-between font-mono-num">
                        <span className={`uppercase font-bold ${l.type === 'moving' ? 'text-[#059669]' : 'text-[#D97706]'}`}>{l.type}</span>
                        <span className="text-slate-400">{l.start} – {l.end}</span>
                        <span className="font-bold">{l.duration}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setOpenLogPlate(logOpen ? '' : v.plate); }}
                  className="text-[10px] font-semibold text-slate-400 flex items-center gap-1 hover:text-[#2563EB]"
                >
                  <Clock className="w-3 h-3" /> {logOpen ? 'Hide Log' : `Activity Log (${(g.logs || []).length})`}
                  {logOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setGpsData((p) => ({ ...p, [v.plate]: { ...g, moveSec: 0, idleSec: 0, logs: [] } }));
                      showToast(`Timers reset for ${v.plate}`);
                    }}
                    className={`p-1 rounded border text-slate-400 hover:text-[#E11D48] ${dark ? 'border-slate-700' : 'border-[#E2E8F0]'}`}
                    title="Reset Timers"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setGpsData((p) => ({ ...p, [v.plate]: { ...g, state: isMoving ? 'idle' : 'moving' } }));
                      showToast(`${v.plate} set to ${isMoving ? 'IDLE' : 'MOVING'}`);
                    }}
                    className="px-2.5 py-1 rounded bg-[#0B193C] text-white text-[10px] font-bold uppercase"
                  >
                    Toggle State
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={linkModal} onClose={() => setLinkModal(false)} title="Link GPS Tracker" dark={dark}>
        <form onSubmit={handleSaveLink} className="space-y-2.5">
          <SelectDropdown
            value={linkPlate}
            onChange={setLinkPlate}
            options={fleet.map((f) => ({ value: f.plate, label: f.plate, sublabel: f.driver, icon: Truck }))}
            icon={Truck}
            dark={dark}
          />
          <input type="url" required value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://www.google.com/maps?q=22.3595,82.7501" className={`w-full px-3 py-2 text-xs rounded-xl border ${inputCls}`} />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0B193C] text-white text-xs font-bold uppercase">Save &amp; Show on Map</button>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 10. DRIVER PAYMENTS SYSTEM
// ============================================================================
function DriverPaymentsView({ drivers, trips, banks, setBanks, driverPayouts, setDriverPayouts, setLedger, isAdmin, dark, cardCls, headingText, mutedText, inputCls, askPin, showToast }) {
  const [driverFilter, setDriverFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPayout, setEditingPayout] = useState(null);
  const [slipPayout, setSlipPayout] = useState(null);
  const [dedNote, setDedNote] = useState('');
  const [dedAmt, setDedAmt] = useState('');

  const months = useMemo(() => {
    const set = new Set(driverPayouts.map((p) => p.month || getMonthKey(p.date)));
    set.add(getTodayLocalIso().slice(0, 7));
    return Array.from(set).sort().reverse();
  }, [driverPayouts]);

  const getDriverAdvanceBalance = (driverId) => {
    const list = driverPayouts.filter((p) => p.driverId === driverId && p.status === 'Paid');
    const advances = list.filter((p) => p.type === 'Advance Paid').reduce((s, p) => s + (Number(p.netAmount) || 0), 0);
    const recovered = list.reduce((s, p) => s + (Number(p.advanceRecovery) || 0), 0);
    return Math.max(0, advances - recovered);
  };

  const [form, setForm] = useState({
    driverId: drivers[0]?.id || '',
    type: 'Monthly Salary',
    date: getTodayLocalIso(),
    time: formatTimeNow(),
    month: getTodayLocalIso().slice(0, 7),
    tripId: '',
    grossAmount: drivers[0]?.baseSalary || 18000,
    advanceRecovery: 0,
    deductions: [],
    paidBy: 'Company',
    bankId: banks[0]?.id || '',
    status: 'Paid',
    note: ''
  });

  const totalDeductions = (form.deductions || []).reduce((s, d) => s + (Number(d.amount) || 0), 0);
  const netPayable = Math.max(0, (Number(form.grossAmount) || 0) - (Number(form.advanceRecovery) || 0) - totalDeductions);

  const openNewPayout = (driver = null, presetType = 'Monthly Salary') => {
    const d = driver || drivers[0];
    setEditingPayout(null);
    setDedNote('');
    setDedAmt('');
    setForm({
      driverId: d?.id || '',
      type: presetType,
      date: getTodayLocalIso(),
      time: formatTimeNow(),
      month: monthFilter === 'all' ? getTodayLocalIso().slice(0, 7) : monthFilter,
      tripId: '',
      grossAmount: presetType === 'Monthly Salary' ? (d?.baseSalary || 18000) : '',
      advanceRecovery: 0,
      deductions: [],
      paidBy: 'Company',
      bankId: banks[0]?.id || '',
      status: 'Paid',
      note: ''
    });
    setModalOpen(true);
  };

  const openEditPayout = (p) => {
    setEditingPayout(p);
    setDedNote('');
    setDedAmt('');
    setForm({ ...p, deductions: (p.deductions || []).map((x) => ({ ...x })) });
    setModalOpen(true);
  };

  const handleSavePayout = (e) => {
    e.preventDefault();
    const d = drivers.find((x) => x.id === form.driverId);
    if (!d) return showToast('Add a driver in Fleet first', 'danger');

    const record = {
      ...form,
      id: editingPayout ? editingPayout.id : 'DP-' + Date.now(),
      driverName: d.name,
      plate: d.plate,
      grossAmount: Number(form.grossAmount) || 0,
      advanceRecovery: Number(form.advanceRecovery) || 0,
      netAmount: netPayable,
      bankId: form.paidBy === 'Company' ? (form.bankId || banks[0]?.id || '') : ''
    };

    if (editingPayout && editingPayout.status === 'Paid' && editingPayout.paidBy === 'Company' && editingPayout.bankId) {
      setBanks((prev) => prev.map((b) => (b.id === editingPayout.bankId ? { ...b, balance: b.balance + (Number(editingPayout.netAmount) || 0) } : b)));
    }

    if (editingPayout) {
      setDriverPayouts((prev) => prev.map((x) => (x.id === editingPayout.id ? record : x)));
    } else {
      setDriverPayouts((prev) => [record, ...prev]);
    }

    if (record.status === 'Paid') {
      const ledgerEntry = {
        id: record.id,
        date: record.date,
        time: record.time || formatTimeNow(),
        tripId: record.tripId || 'GENERAL',
        vehicle: record.plate,
        type: 'expense',
        category: 'DRIVER EXPENSE',
        desc: `${record.type} — ${record.driverName}${record.note ? ` (${record.note})` : ''}`,
        amount: record.netAmount,
        paidBy: record.paidBy,
        bankId: record.bankId,
        source: 'DriverPay'
      };
      setLedger((prev) => {
        const exists = prev.some((l) => l.id === record.id);
        return exists ? prev.map((l) => (l.id === record.id ? ledgerEntry : l)) : [ledgerEntry, ...prev];
      });
      if (record.paidBy === 'Company' && record.bankId) {
        setBanks((prev) => prev.map((b) => (b.id === record.bankId ? { ...b, balance: b.balance - record.netAmount } : b)));
      }
    } else {
      setLedger((prev) => prev.filter((l) => l.id !== record.id));
    }

    setModalOpen(false);
    showToast(editingPayout ? 'Driver payout updated & synced' : 'Driver payout saved & synced');
  };

  const handleDeletePayout = (p) => {
    askPin('Delete Driver Payout?', `Delete ${p.type} (${inr(p.netAmount)}) for ${p.driverName}?`, () => {
      if (p.status === 'Paid' && p.paidBy === 'Company' && p.bankId) {
        setBanks((prev) => prev.map((b) => (b.id === p.bankId ? { ...b, balance: b.balance + (Number(p.netAmount) || 0) } : b)));
      }
      setDriverPayouts((prev) => prev.filter((x) => x.id !== p.id));
      setLedger((prev) => prev.filter((l) => l.id !== p.id));
      showToast('Driver payout deleted & reversed', 'danger');
    });
  };

  const filtered = useMemo(() => driverPayouts.filter((p) => {
    if (monthFilter !== 'all' && (p.month || getMonthKey(p.date)) !== monthFilter) return false;
    if (driverFilter !== 'all' && p.driverId !== driverFilter) return false;
    if (typeFilter !== 'all' && p.type !== typeFilter) return false;
    const q = search.trim().toLowerCase();
    return !q || `${p.driverName} ${p.plate} ${p.type} ${p.tripId} ${p.note} ${p.paidBy}`.toLowerCase().includes(q);
  }), [driverPayouts, monthFilter, driverFilter, typeFilter, search]);

  const kpis = useMemo(() => {
    const paidList = filtered.filter((p) => p.status === 'Paid');
    const totalPaid = paidList.reduce((s, p) => s + (Number(p.netAmount) || 0), 0);
    const totalAdvancesOut = drivers.reduce((s, d) => s + getDriverAdvanceBalance(d.id), 0);
    const salaries = paidList.filter((p) => p.type === 'Monthly Salary').reduce((s, p) => s + (Number(p.netAmount) || 0), 0);
    const tripPay = paidList.filter((p) => p.type === 'Trip Payment').reduce((s, p) => s + (Number(p.netAmount) || 0), 0);
    return { totalPaid, totalAdvancesOut, salaries, tripPay };
  }, [filtered, drivers, driverPayouts]);

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className={`font-display text-lg font-extrabold tracking-tight ${headingText}`}>Driver Payments</h1>
          <p className={`text-[11px] ${mutedText}`}>Monthly salaries, trip bhatta, advances &amp; itemized deductions — synced with Ledger</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => {
              downloadCSV('veltrix-driver-payouts.csv', ['Date', 'Time', 'Driver', 'Plate', 'Type', 'Month', 'TripID', 'Gross', 'AdvanceRecovery', 'NetPaid', 'PaidBy', 'Status'], filtered.map((p) => [p.date, p.time || '', p.driverName, p.plate, p.type, p.month, p.tripId, p.grossAmount, p.advanceRecovery, p.netAmount, p.paidBy, p.status]));
              showToast('Driver Payouts CSV exported');
            }}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 ${cardCls}`}
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button onClick={() => openNewPayout(null, 'Monthly Salary')} className="px-3 py-1.5 rounded-lg bg-[#0B193C] text-white text-xs font-semibold flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> New Driver Payout
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <div className={`rounded-xl border p-3 ${cardCls}`}><div className="text-[10px] font-bold uppercase text-slate-400">Total Paid</div><div className="font-display font-mono-num text-lg font-extrabold text-[#059669] mt-0.5">{inr(kpis.totalPaid)}</div></div>
        <div className={`rounded-xl border border-l-[3px] border-l-[#D97706] p-3 ${cardCls}`}><div className="text-[10px] font-bold uppercase text-[#D97706]">Advances Outstanding</div><div className="font-display font-mono-num text-lg font-extrabold text-[#D97706] mt-0.5">{inr(kpis.totalAdvancesOut)}</div></div>
        <div className={`rounded-xl border p-3 ${cardCls}`}><div className="text-[10px] font-bold uppercase text-slate-400">Monthly Salaries</div><div className={`font-display font-mono-num text-lg font-extrabold mt-0.5 ${headingText}`}>{inr(kpis.salaries)}</div></div>
        <div className={`rounded-xl border p-3 ${cardCls}`}><div className="text-[10px] font-bold uppercase text-slate-400">Trip Payments / Bhatta</div><div className="font-display font-mono-num text-lg font-extrabold text-blue-500 mt-0.5">{inr(kpis.tripPay)}</div></div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {drivers.map((d) => {
          const advBal = getDriverAdvanceBalance(d.id);
          const tripCount = trips.filter((t) => t.plate === d.plate && (monthFilter === 'all' || getMonthKey(t.date) === monthFilter)).length;
          return (
            <div key={d.id} className={`rounded-xl border border-t-[3px] border-t-[#0B193C] p-3 space-y-2 ${cardCls}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold">{d.name}</div>
                  <div className="text-[10px] font-mono-num text-slate-400">{d.plate} &bull; {tripCount} trips</div>
                </div>
                <span className="text-[10px] font-mono-num font-bold text-slate-500">{inr(d.baseSalary || 17500)}/mo</span>
              </div>
              <div className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[11px] ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
                <span className="text-slate-400 font-semibold">Adv. Balance</span>
                <span className={`font-mono-num font-bold ${advBal > 0 ? 'text-[#D97706]' : 'text-[#059669]'}`}>{inr(advBal)}</span>
              </div>
              <button onClick={() => openNewPayout(d, 'Advance Paid')} className="w-full py-1.5 rounded-lg border border-[#2563EB]/40 text-[#2563EB] hover:bg-[#EFF6FF] dark:hover:bg-[#2563EB]/15 text-[10px] font-bold uppercase">
                + Pay / Advance
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`flex items-center border rounded-xl px-2.5 h-8 flex-1 min-w-[160px] ${inputCls}`}>
          <Search className="w-3.5 h-3.5 text-slate-400 mr-2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search driver, plate, trip, note..." className="w-full bg-transparent text-xs focus:outline-none" />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <SelectDropdown
            compact
            value={driverFilter}
            onChange={setDriverFilter}
            options={[{ value: 'all', label: 'All Drivers' }, ...drivers.map((d) => ({ value: d.id, label: d.name, sublabel: d.plate, icon: User }))]}
            dark={dark}
            className="w-36"
          />
          <SelectDropdown
            compact
            value={monthFilter}
            onChange={setMonthFilter}
            options={[{ value: 'all', label: 'All Months' }, ...months.map((m) => ({ value: m, label: getMonthLabel(m) }))]}
            dark={dark}
            className="w-36"
          />
          <div className={`inline-flex p-0.5 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-slate-100 border-[#E2E8F0]'}`}>
            {['all', 'Monthly Salary', 'Trip Payment', 'Advance Paid'].map((t) => (
              <button key={t} onClick={() => setTypeFilter(t)} className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase ${typeFilter === t ? 'bg-[#0B193C] text-white' : 'text-slate-500'}`}>
                {t === 'all' ? 'All' : t.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Payout History Table */}
      <div className={`rounded-xl border overflow-hidden ${cardCls}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[780px] text-xs">
            <thead className={`text-[10px] font-bold uppercase border-b ${dark ? 'bg-[#070D19] border-[#1E293B] text-slate-400' : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-500'}`}>
              <tr><th className="p-2">Date &amp; Time</th><th className="p-2">Driver &amp; Truck</th><th className="p-2">Type</th><th className="p-2">Trip / Month</th><th className="p-2 text-right">Gross</th><th className="p-2 text-right">Rec. &amp; Ded.</th><th className="p-2 text-right">Net Paid</th><th className="p-2">Paid By</th><th className="p-2 text-center">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-500/15">
              {filtered.map((p) => {
                const dedSum = (p.deductions || []).reduce((s, x) => s + (Number(x.amount) || 0), 0);
                const totalCut = (Number(p.advanceRecovery) || 0) + dedSum;
                return (
                  <tr key={p.id} className={dark ? 'hover:bg-slate-900' : 'hover:bg-slate-50/70'}>
                    <td className="p-2 font-mono-num text-slate-500 whitespace-nowrap">
                      <div className="font-semibold">{formatDateShort(p.date)}</div>
                      <div className="text-[10px] text-slate-400">{p.time || '—'}</div>
                    </td>
                    <td className="p-2"><div className="font-bold">{p.driverName}</div><div className="text-[10px] font-mono-num text-slate-400">{p.plate}</div></td>
                    <td className="p-2">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                        p.type === 'Monthly Salary' ? 'bg-emerald-500/15 text-[#059669]' :
                        p.type === 'Advance Paid' ? 'bg-amber-500/15 text-[#D97706]' :
                        'bg-blue-500/15 text-blue-500'
                      }`}>{p.type}</span>
                    </td>
                    <td className="p-2 font-mono-num text-[11px]">{p.tripId || getMonthLabel(p.month || getMonthKey(p.date))}</td>
                    <td className="p-2 text-right font-mono-num">{inr(p.grossAmount)}</td>
                    <td className="p-2 text-right font-mono-num text-[#E11D48]">{totalCut > 0 ? `-${inr(totalCut)}` : '—'}</td>
                    <td className="p-2 text-right font-mono-num font-bold text-[#059669]">
                      {inr(p.netAmount)}
                      {p.status === 'Pending' && <span className="block text-[9px] uppercase text-[#D97706]">Pending</span>}
                    </td>
                    <td className="p-2 text-[11px] font-semibold">{p.paidBy}</td>
                    <td className="p-2 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button onClick={() => setSlipPayout(p)} title="Print Slip" className="p-1 text-slate-400 hover:text-[#0B193C]"><Printer className="w-3.5 h-3.5" /></button>
                        <button onClick={() => openEditPayout(p)} title="Edit" className="p-1 text-slate-400 hover:text-[#0B193C]"><Pencil className="w-3.5 h-3.5" /></button>
                        {isAdmin && <button onClick={() => handleDeletePayout(p)} title="Delete" className="p-1 text-slate-400 hover:text-[#E11D48]"><Trash2 className="w-3.5 h-3.5" /></button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payout Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingPayout ? 'Edit Driver Payout' : 'New Driver Payout'} dark={dark}>
        <form onSubmit={handleSavePayout} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Driver</label>
              <SelectDropdown
                compact
                value={form.driverId}
                onChange={(val) => setForm({ ...form, driverId: val })}
                options={drivers.map((d) => ({ value: d.id, label: d.name, sublabel: d.plate, icon: User }))}
                icon={User}
                dark={dark}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Type</label>
              <SelectDropdown
                compact
                value={form.type}
                onChange={(val) => setForm({ ...form, type: val })}
                options={['Monthly Salary', 'Trip Payment', 'Advance Paid']}
                dark={dark}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Date</label>
              <DatePickerField value={form.date} onChange={(d) => setForm({ ...form, date: d })} dark={dark} inputCls={inputCls} />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Gross Amount (₹)</label>
              <input type="number" required value={form.grossAmount} onChange={(e) => setForm({ ...form, grossAmount: e.target.value })} className={`w-full px-3 py-2 text-xs font-mono-num rounded-xl border ${inputCls}`} />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Advance Recovery (₹)</label>
              <input type="number" value={form.advanceRecovery} onChange={(e) => setForm({ ...form, advanceRecovery: e.target.value })} className={`w-full px-3 py-2 text-xs font-mono-num rounded-xl border ${inputCls}`} />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Paid By</label>
              <SelectDropdown
                compact
                value={form.paidBy}
                onChange={(val) => setForm({ ...form, paidBy: val })}
                options={['Company', 'Anand', 'Gautam']}
                icon={User}
                dark={dark}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold uppercase text-slate-400">Deductions</label>
            <div className="grid grid-cols-3 gap-1.5">
              <input value={dedNote} onChange={(e) => setDedNote(e.target.value)} placeholder="Reason" className={`px-2.5 py-1.5 text-xs rounded-lg border ${inputCls}`} />
              <input type="number" value={dedAmt} onChange={(e) => setDedAmt(e.target.value)} placeholder="₹ Amt" className={`px-2.5 py-1.5 text-xs font-mono-num rounded-lg border ${inputCls}`} />
              <button type="button" onClick={() => { if (!dedAmt) return; setForm({ ...form, deductions: [...(form.deductions || []), { note: dedNote || 'Deduction', amount: Number(dedAmt) }] }); setDedNote(''); setDedAmt(''); }} className="rounded-lg bg-[#059669] text-white text-xs font-semibold">+ Add</button>
            </div>
          </div>

          <div className={`flex justify-between items-center px-3.5 py-2.5 rounded-xl border text-xs font-bold ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
            <span>Net Payable</span>
            <span className="font-mono-num text-base text-[#059669]">{inr(netPayable)}</span>
          </div>

          <button type="submit" className="w-full py-3 rounded-xl bg-[#0B193C] text-white text-xs font-bold uppercase tracking-wider">Save &amp; Sync Payout</button>
        </form>
      </Modal>

      <Modal open={Boolean(slipPayout)} onClose={() => setSlipPayout(null)} title="Driver Payment Slip" dark={dark}>
        {slipPayout && (
          <div className="space-y-3 text-xs">
            <div className={`p-4 rounded-xl border border-dashed space-y-2 ${dark ? 'bg-[#070D19] border-slate-700' : 'bg-[#F8FAFC] border-slate-300'}`}>
              <div className="flex justify-between font-bold"><span>{slipPayout.driverName}</span><span className="font-mono-num">{slipPayout.plate}</span></div>
              <div className="flex justify-between text-slate-400"><span>{slipPayout.type}</span><span className="font-mono-num">{formatDateShort(slipPayout.date)}</span></div>
              <div className="flex justify-between pt-2 border-t border-slate-500/20 text-sm font-extrabold"><span>Net Paid</span><span className="font-mono-num text-[#059669]">{inr(slipPayout.netAmount)}</span></div>
            </div>
            <button onClick={() => window.print()} className="w-full py-2.5 rounded-xl bg-[#0B193C] text-white text-xs font-bold uppercase">Print Slip</button>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ============================================================================
// 11. PROFILE SETTINGS (WITH DELETE PIN & PASSWORD) & MANAGE USERS MODAL
// ============================================================================
function ProfileSettingsModal({ open, onClose, initialTab, activeUser, users, setUsers, securityPin, setSecurityPin, isAdmin, dark, inputCls, showToast }) {
  const [tab, setTab] = useState(initialTab || 'profile');
  const [form, setForm] = useState({ ...activeUser, newPin: securityPin, newPassword: activeUser.password || '' });
  const [showPwd, setShowPwd] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', email: '', phone: '', role: 'staff', designation: 'Field Munshi', password: 'staff' });

  useEffect(() => {
    if (open) {
      setTab(initialTab || 'profile');
      setForm({ ...activeUser, newPin: securityPin, newPassword: activeUser.password || '' });
      setShowPwd(false);
    }
  }, [open, initialTab, activeUser, securityPin]);

  const handleSaveProfile = (e) => {
    e.preventDefault();
    const initials = (form.name || 'VT').trim().split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    const updatedPassword = (form.newPassword || '').trim() || activeUser.password || 'admin';
    setUsers((prev) =>
      prev.map((u) =>
        u.id === activeUser.id
          ? {
              ...u,
              name: form.name,
              email: form.email,
              phone: form.phone,
              designation: form.designation,
              password: updatedPassword,
              avatarInitials: initials
            }
          : u
      )
    );
    if (form.newPin && /^\d{4}$/.test(form.newPin)) {
      setSecurityPin(form.newPin);
    }
    showToast('Profile, Delete PIN & Password updated');
    onClose();
  };

  const handleAddUser = (e) => {
    e.preventDefault();
    if (!newUser.name.trim() || !newUser.email.trim()) return;
    const initials = newUser.name.trim().split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    setUsers((prev) => [...prev, { ...newUser, id: 'U-' + Date.now(), avatarInitials: initials, active: true }]);
    setNewUser({ name: '', email: '', phone: '', role: 'staff', designation: 'Field Munshi', password: 'staff' });
    showToast(`Added ${newUser.role.toUpperCase()} account`);
  };

  return (
    <Modal open={open} onClose={onClose} title="Profile & Access Control" subtitle={`${activeUser.name} • ${activeUser.role.toUpperCase()}`} dark={dark} maxWidth="max-w-lg">
      <div className="space-y-3.5">
        <div className={`grid ${isAdmin ? 'grid-cols-2' : 'grid-cols-1'} gap-1 p-1 rounded-lg border ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-slate-100 border-[#E2E8F0]'}`}>
          <button onClick={() => setTab('profile')} className={`py-1.5 rounded-md text-xs font-bold uppercase ${tab === 'profile' ? 'bg-[#0B193C] text-white' : 'text-slate-500'}`}>My Profile</button>
          {isAdmin && <button onClick={() => setTab('users')} className={`py-1.5 rounded-md text-xs font-bold uppercase ${tab === 'users' ? 'bg-[#0B193C] text-white' : 'text-slate-500'}`}>Manage Users ({users.length})</button>}
        </div>

        {tab === 'profile' ? (
          <form onSubmit={handleSaveProfile} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><label className="text-[10px] font-bold uppercase text-slate-400">Full Name</label><input required value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} className={`w-full mt-0.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border ${inputCls}`} /></div>
              <div><label className="text-[10px] font-bold uppercase text-slate-400">Email</label><input type="email" required value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} className={`w-full mt-0.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border ${inputCls}`} /></div>
              <div><label className="text-[10px] font-bold uppercase text-slate-400">Phone</label><input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={`w-full mt-0.5 px-2.5 py-1.5 text-xs font-mono-num font-semibold rounded-lg border ${inputCls}`} /></div>
              <div><label className="text-[10px] font-bold uppercase text-slate-400">Designation</label><input value={form.designation || ''} onChange={(e) => setForm({ ...form, designation: e.target.value })} className={`w-full mt-0.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border ${inputCls}`} /></div>

              <div className="sm:col-span-2 pt-2 border-t border-slate-500/15 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold uppercase text-[#059669]">Delete Security PIN (4 digits)</label>
                  <input
                    maxLength={4}
                    inputMode="numeric"
                    value={form.newPin || ''}
                    onChange={(e) => setForm({ ...form, newPin: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                    placeholder="e.g. 9973"
                    className={`w-full mt-0.5 px-2.5 py-1.5 text-xs font-mono-num font-bold tracking-widest rounded-lg border ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-[#2563EB]">Account / Delete Password</label>
                  <div className="relative mt-0.5">
                    <input
                      type={showPwd ? 'text' : 'password'}
                      value={form.newPassword || ''}
                      onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                      placeholder="Set login & delete password"
                      className={`w-full pl-2.5 pr-8 py-1.5 text-xs font-semibold rounded-lg border ${inputCls}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((s) => !s)}
                      className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-600"
                    >
                      {showPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <p className="text-[10px] text-slate-400">You can use either your 4-digit Delete PIN or your Account Password to confirm deleting any record across the site.</p>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0B193C] text-white text-xs font-bold uppercase">Save Profile &amp; Security</button>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5 max-h-48 overflow-y-auto vt-scroll">
              {users.map((u) => (
                <div key={u.id} className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${dark ? 'bg-[#070D19] border-[#1E293B]' : 'bg-slate-50 border-[#E2E8F0]'}`}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2"><span className="text-xs font-bold truncate">{u.name}</span><span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${u.role === 'admin' ? 'bg-emerald-500/15 text-[#059669]' : 'bg-amber-500/15 text-[#D97706]'}`}>{u.role}</span></div>
                    <div className="text-[11px] text-slate-400 truncate">{u.email}</div>
                  </div>
                  {u.id !== activeUser.id && (
                    <button onClick={() => { setUsers((p) => p.filter((x) => x.id !== u.id)); showToast(`Removed ${u.name}`, 'danger'); }} className="p-1.5 rounded-lg text-[#E11D48] hover:bg-rose-500/10"><Trash2 className="w-3.5 h-3.5" /></button>
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={handleAddUser} className="pt-2.5 border-t border-slate-500/15 space-y-2">
              <div className="text-[10px] font-bold uppercase text-slate-400">Add New Account</div>
              <div className="grid grid-cols-2 gap-2">
                <input required value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} placeholder="Full Name" className={`px-2.5 py-1.5 text-xs rounded-lg border ${inputCls}`} />
                <input type="email" required value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} placeholder="Email" className={`px-2.5 py-1.5 text-xs rounded-lg border ${inputCls}`} />
                <input value={newUser.phone} onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} placeholder="Phone" className={`px-2.5 py-1.5 text-xs rounded-lg border ${inputCls}`} />
                <SelectDropdown
                  compact
                  value={newUser.role}
                  onChange={(val) => setNewUser({ ...newUser, role: val })}
                  options={[
                    { value: 'staff', label: 'Staff / Munshi' },
                    { value: 'admin', label: 'Admin' }
                  ]}
                  dark={dark}
                />
              </div>
              <button type="submit" className="w-full py-2 rounded-lg bg-[#059669] text-white text-xs font-bold uppercase">+ Add User Account</button>
            </form>
          </div>
        )}
      </div>
    </Modal>
  );
}
