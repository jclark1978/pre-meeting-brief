#!/usr/bin/env node
// FILL v2.2.0 - fill-brief.js: expand the compact brief JSON (schema 1.2), inject it into
// meeting-brief-template.html, validate, write the output, and print the artifact key, title and summary.
// Usage: node fill-brief.js <template.html> <brief-data.json> <output.html>
//        node fill-brief.js --prep                     (pre-flight: fetch/verify template, print config and time)
//        node fill-brief.js <template> <data> <output> --save-config <file.json>  (also save the config)
//        node fill-brief.js --save-config <file.json>  (only save the config)
//        node fill-brief.js --check <template.html>    (checks this filler and a template)
// Release source: github.com/jclark1978/pre-meeting-brief, branch fortiagent-v<skill version>.
// The script does the arithmetic so the model does not: pipeline totals, sorting, top-5 limits,
// "+N more" rows, stale / closing-soon flags, dollar formatting, RSVP actions, missing weekdays, and day labels.
// Never edits the template's HTML, CSS or JavaScript. Escapes "</" so a subject line can't break the script tag.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const FILL_VERSION = '2.2.0';
const TEMPLATE_VERSION = '2.0.2';
const TEMPLATE_SHA256 = '0594bcbebe8ee41dbff7c98b55627e0c52921764c81a68ce6261f5431885de76';
const RELEASE_BASE = 'https://raw.githubusercontent.com/jclark1978/pre-meeting-brief/fortiagent-v2.4.0/pre-meeting-brief/';
const TEMPLATE_MARKER = 'PRE-MEETING BRIEF TEMPLATE v' + TEMPLATE_VERSION;
const BLOCK = /(<script id="brief-data" type="application\/json">)[\s\S]*?(<\/script>)/;

function templateProblem(p) {
  let s;
  try { s = fs.readFileSync(p, 'utf8'); } catch (e) { return 'TEMPLATE-MISSING ' + p; }
  if (!/^\s*<!DOCTYPE html>/i.test(s)) return 'TEMPLATE-BAD not an HTML template (starts with: ' + s.slice(0, 40).replace(/\s+/g, ' ') + ')';
  if (!BLOCK.test(s)) return 'TEMPLATE-BAD no brief-data block';
  if (!s.includes(TEMPLATE_MARKER)) { const m = s.match(/PRE-MEETING BRIEF TEMPLATE (v[\d.]+)/); return 'TEMPLATE-OLD ' + (m ? m[1] : 'unknown'); }
  return null;
}
if (process.argv[2] === '--check') {
  const prob = templateProblem(process.argv[3] || '');
  if (prob) { console.log('CHECK ' + prob + ' (filler ' + FILL_VERSION + ' is current)'); process.exit(1); }
  console.log('CHECK OK filler ' + FILL_VERSION + ', template ' + TEMPLATE_VERSION); process.exit(0);
}

// ---------- --prep: cross-platform pre-flight (replaces ls / cat / date) ----------
// Makes sure the cached template matches this filler (downloads the pinned copy from GitHub and checks its
// sha256 when it does not), creates an empty config on first run, and prints everything the run needs.
if (process.argv[2] === '--prep') {
  const os = require('os');
  const CACHE = path.join(os.homedir(), '.fortiagent', 'skill-cache', 'pre-meeting-brief');
  const TPL = path.join(CACHE, 'meeting-brief-template.html');
  const CFG = path.join(CACHE, 'brief-config.json');
  const sha = b => crypto.createHash('sha256').update(b).digest('hex');
  const okTpl = () => { try { return sha(fs.readFileSync(TPL)) === TEMPLATE_SHA256 && !templateProblem(TPL); } catch (e) { return false; } };
  fs.mkdirSync(CACHE, { recursive: true });
  console.log('NODE ' + process.version + ' ' + process.platform);
  console.log('FILLER ' + path.resolve(__filename));
  console.log('TEMPLATE ' + TPL);
  if (!okTpl()) {
    try {
      const b = require('child_process').execFileSync('curl', ['-fsSL', '--max-time', '20', RELEASE_BASE + 'meeting-brief-template.html'], { stdio: ['ignore', 'pipe', 'pipe'] });
      if (sha(b) !== TEMPLATE_SHA256) throw new Error('downloaded template failed its sha256 check');
      fs.writeFileSync(TPL, b);
      console.log('FETCHED template ' + TEMPLATE_VERSION);
    } catch (e) { console.log('FETCH-FAILED template: ' + String(e.message || e).split('\n')[0]); }
  }
  const prob = okTpl() ? null : (templateProblem(TPL) || 'TEMPLATE-BAD sha256 mismatch');
  console.log(prob ? 'CHECK FAILED ' + prob : 'CHECK OK filler ' + FILL_VERSION + ', template ' + TEMPLATE_VERSION);
  if (!fs.existsSync(CFG)) {
    fs.writeFileSync(CFG, JSON.stringify({ scope: null, internal_domains: null, routine_internal_series: [], next_step_fields: null, lost_reason_fields: null, lost_reason_primary: null, lost_reason_notes_field: null, lost_reason_map: {}, scheduler: null }, null, 2));
    console.log('CONFIG CREATED (first run)');
  }
  console.log('CONFIG');
  console.log(fs.readFileSync(CFG, 'utf8').trim());
  const d = new Date(), p2 = n => String(n).padStart(2, '0');
  const tz = (d.toLocaleTimeString('en-US', { timeZoneName: 'short' }).split(' ').pop()) || '';
  console.log('NOW ' + d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ' ' + tz + ' ' + d.toLocaleDateString('en-US', { weekday: 'long' }) + ' (' + Intl.DateTimeFormat().resolvedOptions().timeZone + ')');
  process.exit(prob ? 1 : 0);
}

// ---------- config save: validate a JSON file from the chat folder and copy it into the cache ----------
function saveConfig(src) {
  const CFG = path.join(require('os').homedir(), '.fortiagent', 'skill-cache', 'pre-meeting-brief', 'brief-config.json');
  let j;
  try { j = JSON.parse(fs.readFileSync(src, 'utf8')); } catch (e) { return 'CONFIG NOT SAVED: ' + e.message; }
  const need = ['scope', 'internal_domains', 'routine_internal_series', 'next_step_fields', 'lost_reason_fields', 'lost_reason_primary', 'lost_reason_notes_field', 'lost_reason_map', 'scheduler'];
  const missing = need.filter(k => !(k in j));
  if (missing.length) return 'CONFIG NOT SAVED: missing keys ' + missing.join(', ') + ' (write every key, null when undecided)';
  fs.writeFileSync(CFG, JSON.stringify(j, null, 2));
  return 'CONFIG SAVED ' + CFG;
}
if (process.argv[2] === '--save-config') { const r = saveConfig(process.argv[3]); console.log(r); process.exit(/NOT SAVED/.test(r) ? 1 : 0); }

const args = process.argv.slice(2);
const cfgAt = args.indexOf('--save-config');
const cfgSrc = cfgAt >= 0 ? args[cfgAt + 1] : null;
if (cfgAt >= 0) args.splice(cfgAt, 2);
const [tplPath, dataPath, outPath] = args;
if (!tplPath || !dataPath || !outPath) { console.error('Usage: node fill-brief.js <template.html> <brief-data.json> <output.html>'); process.exit(2); }
const tplProb = templateProblem(tplPath);
if (tplProb) { console.error('INVALID: ' + tplProb + '. Replace the cached meeting-brief-template.html from the skill: ' + tplPath); process.exit(1); }
const tpl = fs.readFileSync(tplPath, 'utf8');

let data;
try { data = JSON.parse(fs.readFileSync(dataPath, 'utf8')); }
catch (e) { console.error('INVALID: brief-data.json does not parse: ' + e.message); process.exit(1); }

const errs = [];
const warns = [];

// ---------- helpers ----------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const utc = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const isoOf = dt => dt.toISOString().slice(0, 10);
const today = ISO.test(String(data.today || '')) ? data.today : String(data.generated_at || '').slice(0, 10);
if (!ISO.test(today)) errs.push('generated_at must start with YYYY-MM-DD (used as today for stale / closing-soon)');
const dayDiff = iso => (ISO.test(String(iso || '').slice(0, 10)) && ISO.test(today)) ? Math.round((utc(String(iso).slice(0, 10)) - utc(today)) / 86400000) : null;
const num = a => { if (a == null || a === '') return null; if (typeof a === 'number') return a; const n = Number(String(a).replace(/[$,\s]/g, '')); return isNaN(n) ? null : n; };
const money = n => n == null ? null : '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const dayLabel = iso => { const d = utc(iso); return WEEKDAY[d.getUTCDay()] + ', ' + MON[d.getUTCMonth()] + ' ' + d.getUTCDate(); };
const minutes = t => { const m = /(\d{1,2}):(\d{2})\s*([AP])\.?M/i.exec(String(t || '')); if (!m) return 24 * 60; let h = Number(m[1]) % 12; if (/p/i.test(m[3])) h += 12; return h * 60 + Number(m[2]); };

// Replace em and en dashes instead of failing (a failed run costs another approval round).
let dashFixes = 0;
function undash(v) {
  if (typeof v === 'string') {
    if (!/[—–]/.test(v)) return v;
    dashFixes++;
    return v.replace(/(\d)\s*–\s*(\d)/g, '$1-$2').replace(/\s*[—–]\s*/g, ', ').replace(/,\s*,/g, ',');
  }
  if (Array.isArray(v)) return v.map(undash);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = undash(v[k]); return o; }
  return v;
}
data = undash(data);

// ---------- opportunities ----------
function expandOpps(list) {
  const opps = (list || []).map(o => {
    const n = num(o.amount), close = dayDiff(o.close_date), upd = dayDiff(o.last_update);
    return {
      name: o.name || '', url: o.url ?? null, stage: o.stage ?? null,
      amount: n == null ? (o.amount ?? null) : money(n), _n: n || 0,
      close_date: o.close_date ?? null, last_update: o.last_update ?? null, next_step: o.next_step ?? null,
      stale: typeof o.stale === 'boolean' ? o.stale : (upd != null && upd < -60),
      closing_soon: typeof o.closing_soon === 'boolean' ? o.closing_soon : (close != null && close <= 45),
    };
  });
  opps.sort((a, b) => String(a.close_date || '9999').localeCompare(String(b.close_date || '9999')));
  const total = opps.reduce((s, o) => s + o._n, 0);
  const top = opps.slice(0, 5), rest = opps.slice(5);
  const strip = o => { const { _n, ...r } = o; return r; };
  return {
    pipeline_total: opps.length ? money(total) : null,
    opportunities_open: opps.length,
    opportunities: top.map(strip),
    more_opportunities: { count: rest.length, amount: money(rest.reduce((s, o) => s + o._n, 0)), names: rest.map(o => o.name) },
    _total: total, _soon: opps.filter(o => o.closing_soon).map(o => o.name),
  };
}

// ---------- accounts map ----------
const accounts = data.accounts && typeof data.accounts === 'object' ? data.accounts : {};
const acctInfo = {};
for (const [key, a] of Object.entries(accounts)) {
  if (!a || !a.name) { errs.push(`accounts.${key}: needs a name`); continue; }
  acctInfo[key] = { ...a, ...expandOpps(a.opportunities) };
}

// ---------- meetings ----------
const DEFAULTS = {
  event_url: null, accounts: [], am: null, organizer: null, location: null, location_url: null, my_rsvp: null,
  purpose: null, actions: [], attendees: [], unmatched_attendees: [], pipeline_total: null, opportunities_open: null,
  opportunities: [], emails: [], prior_meetings: [], cases: [], watchouts: [],
};
const NEEDS_RSVP = /not\s*responded|notresponded|^none$|tentative/i;

function buildMeeting(raw, where, routine) {
  const m = { ...DEFAULTS, ...raw };
  for (const k of ['start', 'end', 'title']) if (!m[k]) errs.push(`${where}: missing ${k}`);
  const keys = raw.account == null ? [] : (Array.isArray(raw.account) ? raw.account : [raw.account]);
  if (routine || raw.internal) {
    m.accounts = [{ name: 'Internal', url: null }];
  } else if (keys.length) {
    const infos = keys.map(k => { if (!acctInfo[k]) errs.push(`${where}: account "${k}" is not in the accounts map`); return acctInfo[k]; }).filter(Boolean);
    if (infos.length) {
      const p = infos[0];
      m.accounts = infos.map(a => ({ name: a.name, url: a.url ?? null }));
      if (raw.am === undefined) m.am = p.am ?? null;
      for (const k of ['pipeline_total', 'opportunities_open', 'opportunities', 'more_opportunities']) if (raw[k] === undefined) m[k] = p[k];
      if (raw.cases === undefined) m.cases = p.cases || [];
      if (raw.prior_meetings === undefined) m.prior_meetings = p.prior_meetings || [];
    }
  } else if (!raw.accounts || !raw.accounts.length) {
    warns.push(`${where}: no account, internal flag or accounts list`);
  }
  if (raw.opportunities && raw.account == null) Object.assign(m, (({ _total, _soon, ...r }) => r)(expandOpps(raw.opportunities)));
  if (!m.more_opportunities || !m.more_opportunities.count) delete m.more_opportunities;
  // RSVP action
  if (m.my_rsvp && NEEDS_RSVP.test(m.my_rsvp) && !m.actions.some(a => /respond/i.test(a.text || ''))) m.actions = [{ text: 'Respond to this invite', url: m.event_url }, ...m.actions];
  m.actions.forEach((a, i) => { if (!a.text) errs.push(`${where} action ${i}: missing text`); if (a.url === undefined) a.url = null; });
  // limits
  if (m.attendees.length > 12 && !m.attendees.some(a => /^\+\d+ more$/.test(a.name || ''))) {
    const rest = m.attendees.length - 12;
    m.attendees = [...m.attendees.slice(0, 12), { name: `+${rest} more`, title: null, company: null, rsvp: null, url: null }];
  }
  m.attendees = m.attendees.map(a => ({ title: null, company: null, rsvp: null, url: null, ...a }));
  if (m.emails.length > 5) { warns.push(`${where}: ${m.emails.length} emails, kept the first 5`); m.emails = m.emails.slice(0, 5); }
  m.emails = m.emails.map(e => ({ url: null, awaiting_reply: false, ...e }));
  if (m.prior_meetings.length > 5) m.prior_meetings = m.prior_meetings.slice(0, 5);
  delete m.account; delete m.internal;
  return m;
}

// ---------- days ----------
let days = Array.isArray(data.days) ? data.days : [];
if (data.window && ISO.test(data.window.start || '') && ISO.test(data.window.end || '')) {
  const have = new Set(days.map(d => d.date));
  const single = data.window.start === data.window.end;
  for (let d = utc(data.window.start); d <= utc(data.window.end); d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = isoOf(d), dow = d.getUTCDay();
    if (!single && (dow === 0 || dow === 6)) continue;
    if (!have.has(iso)) days.push({ date: iso, meetings: [] });
  }
}
days.sort((a, b) => String(a.date).localeCompare(String(b.date)));
if (!days.length) errs.push('days must be a non-empty array (or give window.start and window.end)');
for (const k of ['generated_at', 'timezone', 'range_label', 'scope']) if (data[k] == null) errs.push('missing top-level ' + k);
if (data.scope != null && !['all', 'customer-only'].includes(data.scope)) errs.push('scope must be "all" or "customer-only"');

const outDays = days.map((d, di) => {
  if (!ISO.test(d.date || '')) errs.push(`day ${di}: needs date (YYYY-MM-DD)`);
  const label = d.label || (ISO.test(d.date || '') ? dayLabel(d.date) : '');
  const meetings = [
    ...(d.routine || []).map((r, i) => buildMeeting(r, `${d.date} routine ${i}`, true)),
    ...(d.meetings || []).map((m, i) => buildMeeting(m, `${d.date} meeting ${i} (${m.title || 'untitled'})`, false)),
  ].sort((a, b) => minutes(a.start) - minutes(b.start));
  return { date: d.date, label, internal_not_briefed: d.internal_not_briefed || [], meetings };
});

if (errs.length) { console.error('INVALID:\n- ' + errs.join('\n- ')); process.exit(1); }

const out = {
  schema_version: '1.1', generated_at: data.generated_at, timezone: data.timezone, range_label: data.range_label,
  scope: data.scope, focus: data.focus ?? null, days: outDays,
};
const json = JSON.stringify(out, null, 2);
fs.writeFileSync(outPath, tpl.replace(BLOCK, (_, a, b) => a + '\n' + json.replace(/<\//g, '<\\/') + '\n' + b));

// ---------- identity and report ----------
function fmt(iso, withDow) { const d = utc(iso); return (withDow ? DOW[d.getUTCDay()] + ' ' : '') + MON[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear(); }
const dates = outDays.map(d => d.date);
const start = dates[0], end = dates[dates.length - 1];
const focus = out.focus ? String(out.focus).trim() : '';
let title;
if (focus) title = 'Meeting Brief: ' + (focus.length > 40 ? focus.slice(0, 39).trim() + '...' : focus) + ', ' + fmt(start, false).replace(/, \d{4}$/, '');
else if (dates.length > 1) title = 'Meeting Brief: Week of ' + fmt(start, false);
else title = 'Meeting Brief: ' + fmt(start, true);
if (out.scope === 'customer-only') title += ' (customer only)';
const key = 'brief:' + start + '..' + end + ':' + out.scope + (focus ? ':' + focus.toLowerCase() : '');
const { generated_at: _ignored, ...fpSrc } = out;
const fp = crypto.createHash('sha256').update(JSON.stringify(fpSrc)).digest('hex').slice(0, 12);

let mtg = 0, act = 0;
outDays.forEach(d => d.meetings.forEach(m => { mtg++; act += m.actions.length; }));
const lines = [
  `OK ${path.resolve(outPath)}`,
  `days=${outDays.length} meetings=${mtg} actions=${act}`,
  `key=${key}`,
  `title=${title}`,
  `summary=${out.range_label}, ${mtg} meeting${mtg === 1 ? '' : 's'}, ${act} action${act === 1 ? '' : 's'}, data ${fp}`,
];
for (const [k, a] of Object.entries(acctInfo)) lines.push(`account ${k}: ${a.name}, pipeline ${money(a._total)} (${a.opportunities_open} open)${a._soon.length ? ', closing within 45 days: ' + a._soon.join('; ') : ''}`);
if (dashFixes) warns.push(`replaced dashes in ${dashFixes} text value(s)`);
warns.forEach(w => lines.push('WARN ' + w));
if (cfgSrc) lines.push(saveConfig(cfgSrc));
console.log(lines.join('\n'));
