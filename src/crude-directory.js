/**
 * Admin-only, unlisted 2014 Crude Oil Directory backend for Cloudflare Workers + D1.
 *
 * - Historical 2014 tables (directory_metadata, companies, offices, contacts,
 *   table_of_contents, name_index, v_directory_full) are strictly read-only.
 * - Mutable user edits, outreach tracking, email drafts, geocodes, and saved trips
 *   are stored in the separate overlay/map tables in env.CRUDE_DIR.
 * - Static UI files live under public/_crude-directory/ and are served ONLY after
 *   admin authentication via this handler (never publicly accessible).
 */

export const DIRECTORY_BASE = '/admin/crude-directory';

const VALID_STATUSES = ['unverified', 'up_to_date', 'updated', 'outdated', 'inactive'];
const VALID_STATUS_SET = new Set(VALID_STATUSES);
const VALID_OUTCOMES = new Set(['', 'positive', 'neutral', 'unable', 'rejected']);
const VALID_OUTDATED_FIELDS = ['phone', 'cell', 'fax', 'email', 'yahoo_id', 'linkedin_url'];
const VALID_OUTDATED_SET = new Set(VALID_OUTDATED_FIELDS);

const AUSTIN = [30.2672, -97.7431];
const LOC_PREFIX = '@place: ';
const GEOCODE_UA = 'crude-oil-directory/1.0 (emergentinstruments.com admin; cached lookups)';

const BASE_PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
};

const PAGE_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://tile.openstreetmap.org https://*.tile.openstreetmap.org",
  "font-src 'self'",
  "connect-src 'self' https://router.project-osrm.org",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
].join('; ');

const DEFAULT_CONTACT_UPDATE = Object.freeze({
  info_status: 'unverified',
  contacted: false,
  contacted_at: '',
  contacted_outcome: '',
  outreach_notes: '',
  email_subject: '',
  email_draft: '',
  social_message: '',
  outdated_fields: [],
  updated_company: '',
  updated_title: '',
  updated_region: '',
  updated_phone: '',
  updated_cell: '',
  updated_fax: '',
  updated_email: '',
  updated_yahoo_id: '',
  updated_address: '',
  linkedin_url: '',
  location: '',
  priority: 0,
  business_summary: '',
  notes: '',
  updated_at: null,
  has_user_edits: false,
});

const DEFAULT_COMPANY_UPDATE = Object.freeze({
  info_status: 'unverified',
  updated_name: '',
  updated_website: '',
  updated_info: '',
  business_summary: '',
  notes: '',
  updated_at: null,
  has_user_edits: false,
});

const DEFAULT_OFFICE_UPDATE = Object.freeze({
  info_status: 'unverified',
  updated_address: '',
  notes: '',
  updated_at: null,
  has_user_edits: false,
});

const PROVINCES = {
  alberta: 'AB',
  'british columbia': 'BC',
  saskatchewan: 'SK',
  manitoba: 'MB',
  ontario: 'ON',
  quebec: 'QC',
  texas: 'TX',
  oklahoma: 'OK',
  colorado: 'CO',
};

function utcNowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function cleanStr(val) {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function parseOutdatedFields(raw) {
  const items = Array.isArray(raw)
    ? raw.map(cleanStr)
    : cleanStr(raw).split(',').map(cleanStr);
  const seen = [];
  for (const item of items) {
    if (VALID_OUTDATED_SET.has(item) && !seen.includes(item)) seen.push(item);
  }
  return seen;
}

function defaultContactUpdate() {
  return { ...DEFAULT_CONTACT_UPDATE, outdated_fields: [] };
}

function defaultCompanyUpdate() {
  return { ...DEFAULT_COMPANY_UPDATE };
}

function defaultOfficeUpdate() {
  return { ...DEFAULT_OFFICE_UPDATE };
}

function formatContactUpdate(row) {
  if (!row) return defaultContactUpdate();
  return {
    contact_id: row.contact_id,
    info_status: row.info_status || 'unverified',
    contacted: Boolean(row.contacted),
    contacted_at: row.contacted_at || '',
    contacted_outcome: row.contacted_outcome || '',
    outreach_notes: row.outreach_notes || '',
    email_subject: row.email_subject || '',
    email_draft: row.email_draft || '',
    social_message: row.social_message || '',
    outdated_fields: parseOutdatedFields(row.outdated_fields),
    updated_company: row.updated_company || '',
    updated_title: row.updated_title || '',
    updated_region: row.updated_region || '',
    updated_phone: row.updated_phone || '',
    updated_cell: row.updated_cell || '',
    updated_fax: row.updated_fax || '',
    updated_email: row.updated_email || '',
    updated_yahoo_id: row.updated_yahoo_id || '',
    updated_address: row.updated_address || '',
    linkedin_url: row.linkedin_url || '',
    location: row.location || '',
    priority: Number(row.priority) || 0,
    business_summary: row.business_summary || '',
    notes: row.notes || '',
    updated_at: row.updated_at || null,
    has_user_edits: true,
  };
}

function formatJoinedContactUpdate(r) {
  if (!r.u_has_user_edits) return defaultContactUpdate();
  return {
    contact_id: r.contact_id,
    info_status: r.u_info_status || 'unverified',
    contacted: Boolean(r.u_contacted),
    contacted_at: r.u_contacted_at || '',
    contacted_outcome: r.u_contacted_outcome || '',
    outreach_notes: r.u_outreach_notes || '',
    email_subject: r.u_email_subject || '',
    email_draft: r.u_email_draft || '',
    social_message: r.u_social_message || '',
    outdated_fields: parseOutdatedFields(r.u_outdated_fields),
    updated_company: r.u_updated_company || '',
    updated_title: r.u_updated_title || '',
    updated_region: r.u_updated_region || '',
    updated_phone: r.u_updated_phone || '',
    updated_cell: r.u_updated_cell || '',
    updated_fax: r.u_updated_fax || '',
    updated_email: r.u_updated_email || '',
    updated_yahoo_id: r.u_updated_yahoo_id || '',
    updated_address: r.u_updated_address || '',
    linkedin_url: r.u_linkedin_url || '',
    location: r.u_location || '',
    priority: Number(r.u_priority) || 0,
    business_summary: r.u_business_summary || '',
    notes: r.u_notes || '',
    updated_at: r.u_updated_at || null,
    has_user_edits: true,
  };
}

function formatCompanyUpdate(row) {
  if (!row) return defaultCompanyUpdate();
  return {
    company_id: row.company_id,
    info_status: row.info_status || 'unverified',
    updated_name: row.updated_name || '',
    updated_website: row.updated_website || '',
    updated_info: row.updated_info || '',
    business_summary: row.business_summary || '',
    notes: row.notes || '',
    updated_at: row.updated_at || null,
    has_user_edits: true,
  };
}

function formatOfficeUpdate(row) {
  if (!row) return defaultOfficeUpdate();
  return {
    office_id: row.office_id,
    info_status: row.info_status || 'unverified',
    updated_address: row.updated_address || '',
    notes: row.notes || '',
    updated_at: row.updated_at || null,
    has_user_edits: true,
  };
}

function hasUpdatedContactFields(u) {
  return Boolean(
    u.updated_company ||
      u.updated_title ||
      u.updated_region ||
      u.updated_phone ||
      u.updated_cell ||
      u.updated_fax ||
      u.updated_email ||
      u.updated_yahoo_id ||
      u.updated_address ||
      u.linkedin_url,
  );
}

function attachContactUpdate(row, u, hasNotesOverride, hasOutreachNotesOverride) {
  row.user_update = u;
  row.info_status = u.info_status;
  row.contacted = Boolean(u.contacted);
  row.contacted_outcome = u.contacted_outcome || '';
  row.has_notes =
    hasNotesOverride !== undefined
      ? Boolean(hasNotesOverride)
      : Boolean(u.notes || u.outreach_notes);
  row.has_outreach_notes =
    hasOutreachNotesOverride !== undefined
      ? Boolean(hasOutreachNotesOverride)
      : Boolean(u.outreach_notes);
  row.has_updated_info = hasUpdatedContactFields(u);
  return row;
}

// ---------------- Geocoding & Distance ----------------

const UNIT_RX = /,?\s*\b(suite|ste|unit|apt|floor|fl|bldg|building|room|rm|level)\b\.?\s*#?\s*[\w-]*\.?/gi;
const HASH_RX = /,?\s*#\s*[\w-]+/g;
const FLOOR_RX = /,?\s*\b\d+(st|nd|rd|th)\s+floor\b/gi;
const POBOX_RX = /\bP\.?\s*O\.?\s*Box\b|\bStation\s+[A-Z]\b/i;
const BOX_PART_RX = /,?\s*\bP\.?\s*O\.?\s*Box\s*\d*\b(,?\s*Station\s+[A-Z]\b)?/gi;
const PAREN_RX = /,?\s*\([^)]*\)/g;
const COUNTRY_RX = /,?\s*\b(USA|U\.S\.A\.|United States|Canada|UK|United Kingdom|Singapore)\s*$/i;
const CITY_RX = /([A-Za-z .'-]+),\s*([A-Za-z]{2}|[A-Za-z ]{4,20})\s+([A-Z]\d[A-Z]\s?\d[A-Z]\d|\d{5}(?:-\d{4})?)?\s*$/;
const CA_UNIT_PREFIX_RX = /^\s*(?:suite\s*)?\d{2,5}\s*,\s*(?=\d)/i;

function normalizeAddress(address) {
  return String(address || '')
    .replace(/\n/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/^[ ,]+|[ ,]+$/g, '');
}

function countryOf(address) {
  const m = COUNTRY_RX.exec(normalizeAddress(address));
  if (!m) return 'USA';
  const c = m[1].toLowerCase();
  if (c.startsWith('can')) return 'Canada';
  if (c === 'uk' || c === 'united kingdom') return 'UK';
  if (c.startsWith('sing')) return 'Singapore';
  return 'USA';
}

function streetForm(address) {
  let s = normalizeAddress(address).replace(PAREN_RX, '').replace(/^[ ,]+|[ ,]+$/g, '');
  s = s.replace(COUNTRY_RX, '');
  s = s.replace(FLOOR_RX, '');
  s = s.replace(UNIT_RX, '');
  s = s.replace(HASH_RX, '');
  s = s.replace(CA_UNIT_PREFIX_RX, '');
  s = s.replace(BOX_PART_RX, '');
  s = s.replace(/\b([NS])\.\s?([EW])\.?(?=[\s,]|$)/g, '$1$2');
  s = s.replace(/\s*,\s*(,\s*)+/g, ', ');
  return s.replace(/\s+/g, ' ').replace(/^[ ,]+|[ ,]+$/g, '');
}

function cityForm(address) {
  const s = normalizeAddress(address)
    .replace(PAREN_RX, '')
    .replace(/^[ ,]+|[ ,]+$/g, '')
    .replace(COUNTRY_RX, '')
    .replace(/^[ ,]+|[ ,]+$/g, '');
  const m = CITY_RX.exec(s);
  if (!m) {
    const parts = s.split(',').map((x) => x.trim()).filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      const name = parts[i]
        .replace(/\b[A-Z]{1,2}\s?\d[A-Z\d]?\s?\d?[A-Z]{0,2}\b|\d+/g, '')
        .trim();
      if (/^[A-Za-z .'-]{3,}$/.test(name)) return name;
    }
    return null;
  }
  const city = m[1].split(',').pop().trim().split('  ').pop().trim();
  return `${city}, ${m[2].trim()}`;
}

function streetVariants(street) {
  const out = [street];
  const v = street
    .replace(/\s+([A-Z]\d[A-Z]\s?\d[A-Z]\d|\d{5}(?:-\d{4})?)\s*$/, '')
    .replace(/(\d)\s*-\s*(\d)/g, '$1 $2');
  const v2 = v.replace(/\b(\d+)(st|nd|rd|th)\b/gi, '$1');
  for (const x of [v, v2]) {
    if (x && !out.includes(x)) out.push(x);
  }
  return out;
}

function stateCode(state) {
  const s = cleanStr(state);
  return PROVINCES[s.toLowerCase()] || s;
}

function cityState(address) {
  const cs = cityForm(address);
  if (!cs) return ['', ''];
  const idx = cs.lastIndexOf(', ');
  if (idx < 0) return [cs.trim(), ''];
  return [cs.slice(0, idx).trim(), cs.slice(idx + 2).trim()];
}

function haversineMiles(lat, lon, origin = AUSTIN) {
  const r = 3958.8;
  const toRad = (d) => (d * Math.PI) / 180;
  const p1 = toRad(origin[0]);
  const p2 = toRad(lat);
  const dp = p2 - p1;
  const dl = toRad(lon - origin[1]);
  const a =
    Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

function hasLeft(u, companyName = '', companyUpdatedName = '') {
  const s = u?.info_status;
  if (s === 'outdated' || s === 'inactive') return true;
  const updCo = cleanStr(u?.updated_company).toLowerCase().replace(/\s+/g, ' ');
  if (!updCo) return false;
  const oldCo = cleanStr(companyName).toLowerCase().replace(/\s+/g, ' ');
  const renamedCo = cleanStr(companyUpdatedName).toLowerCase().replace(/\s+/g, ' ');
  if (updCo === oldCo || (renamedCo && updCo === renamedCo)) return false;
  return true;
}

function distanceForContact(officeId, u, companyName, companyUpdatedName, geoMap, officeAddrMap) {
  const candidates = [];
  if (u.updated_address) candidates.push([u.updated_address, 'address']);
  if (u.location) candidates.push([LOC_PREFIX + u.location, 'city']);
  if (!hasLeft(u, companyName, companyUpdatedName) && officeId) {
    const addr = officeAddrMap.get(officeId) || '';
    if (addr) candidates.push([addr, 'office']);
  }
  for (const [key, basis] of candidates) {
    const g = geoMap.get(normalizeAddress(key));
    if (g && g.lat !== null && g.lat !== undefined && g.precision !== 'failed') {
      const exact = g.precision === 'street' && basis !== 'city';
      const place = basis === 'city' ? u.location || '' : '';
      return {
        miles: Math.round(haversineMiles(Number(g.lat), Number(g.lon))),
        basis,
        approx: !exact,
        place,
      };
    }
  }
  return null;
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': GEOCODE_UA, Accept: 'application/json' },
  });
  if (!res.ok) return null;
  return res.json();
}

async function censusGeocode(oneLine) {
  const qs = new URLSearchParams({
    address: oneLine,
    benchmark: 'Public_AR_Current',
    format: 'json',
  });
  const data = await fetchJson(
    `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?${qs}`,
  );
  const matches = data?.result?.addressMatches;
  if (!matches || !matches.length) return null;
  const c = matches[0].coordinates;
  return [Number(c.y), Number(c.x)];
}

async function nominatimGeocode(query, country = '') {
  const codes = { USA: 'us', Canada: 'ca', UK: 'gb', Singapore: 'sg' };
  const qs = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    limit: '1',
    addressdetails: '0',
  });
  if (codes[country]) qs.set('countrycodes', codes[country]);
  const data = await fetchJson(`https://nominatim.openstreetmap.org/search?${qs}`);
  if (!Array.isArray(data) || !data.length) return null;
  return [Number(data[0].lat), Number(data[0].lon)];
}

async function lookupGeocode(address) {
  const country = countryOf(address);
  const street = streetForm(address);
  const isBox = POBOX_RX.test(address) && !/^\s*\d+\s+\S+/.test(street);
  if (street && !isBox) {
    if (country === 'USA') {
      try {
        const hit = await censusGeocode(street);
        if (hit) return { lat: hit[0], lon: hit[1], precision: 'street', source: 'census' };
      } catch {
        // fall through to Nominatim
      }
    }
    for (const q of streetVariants(street)) {
      try {
        const hit = await nominatimGeocode(q, country);
        if (hit) return { lat: hit[0], lon: hit[1], precision: 'street', source: 'nominatim' };
      } catch {
        // continue
      }
    }
  }
  const city = cityForm(address);
  if (city) {
    try {
      const hit = await nominatimGeocode(`${city}, ${country}`, country);
      if (hit) return { lat: hit[0], lon: hit[1], precision: 'city', source: 'nominatim' };
    } catch {
      // fall through
    }
  }
  return { lat: null, lon: null, precision: 'failed', source: '' };
}

async function geocodeCached(db, address) {
  const key = normalizeAddress(address);
  const existing = await db
    .prepare('SELECT * FROM geocodes WHERE address = ?')
    .bind(key)
    .first();
  if (existing) return existing;
  const hit = await lookupGeocode(key);
  const now = utcNowIso();
  await db
    .prepare(
      'INSERT OR REPLACE INTO geocodes (address, lat, lon, precision, source, geocoded_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(key, hit.lat, hit.lon, hit.precision, hit.source, now)
    .run();
  return { address: key, ...hit, geocoded_at: now };
}

async function ensureContactGeocode(db, saved) {
  try {
    if (saved.updated_address) {
      await geocodeCached(db, saved.updated_address);
    }
    if (saved.location) {
      const key = normalizeAddress(LOC_PREFIX + saved.location);
      const existing = await db
        .prepare('SELECT address FROM geocodes WHERE address = ?')
        .bind(key)
        .first();
      if (!existing) {
        try {
          const hit = await nominatimGeocode(saved.location);
          const now = utcNowIso();
          if (hit) {
            await db
              .prepare(
                'INSERT OR REPLACE INTO geocodes (address, lat, lon, precision, source, geocoded_at) VALUES (?, ?, ?, ?, ?, ?)',
              )
              .bind(key, hit[0], hit[1], 'city', 'nominatim', now)
              .run();
          } else {
            await db
              .prepare(
                'INSERT OR REPLACE INTO geocodes (address, lat, lon, precision, source, geocoded_at) VALUES (?, ?, ?, ?, ?, ?)',
              )
              .bind(key, null, null, 'failed', '', now)
              .run();
          }
        } catch {
          // leave uncached on network error
        }
      }
    }
  } catch {
    // non-fatal background enrichment
  }
}

// ---------------- Response helpers ----------------

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...BASE_PRIVATE_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

async function readJsonBody(request) {
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > 256_000) throw new HttpError(400, 'Invalid request body size');
  const raw = await request.text();
  if (!raw || raw.length > 256_000) throw new HttpError(400, 'Invalid request body size');
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new HttpError(400, 'JSON body must be an object');
  }
  return data;
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function csvCell(val) {
  const s =
    val === null || val === undefined
      ? ''
      : typeof val === 'string'
        ? val.replace(/\r?\n/g, ', ')
        : String(val);
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function buildContactsCsv(rows) {
  const cols = [
    'page_number', 'company_name', 'full_name', 'title', 'region',
    'phone', 'fax', 'cell', 'email', 'yahoo_id',
    'office_address', 'city', 'state_province', 'postal_code', 'country',
    'info_status', 'contacted', 'contacted_at', 'contacted_outcome', 'outreach_notes', 'email_subject', 'email_draft', 'social_message', 'outdated_fields',
    'updated_company', 'updated_title', 'updated_region',
    'updated_phone', 'updated_cell', 'updated_fax',
    'updated_email', 'updated_yahoo_id', 'updated_address', 'location', 'distance_from_austin_mi', 'distance_basis',
    'linkedin_url', 'priority', 'business_summary',
    'notes', 'updated_at',
  ];
  const lines = [cols.join(',')];
  for (const r of rows) {
    const u = r.user_update || DEFAULT_CONTACT_UPDATE;
    const merged = {
      ...r,
      info_status: u.info_status || 'unverified',
      contacted: u.contacted ? 'Yes' : 'No',
      contacted_at: u.contacted_at || '',
      contacted_outcome: u.contacted_outcome || '',
      outreach_notes: u.outreach_notes || '',
      email_subject: u.email_subject || '',
      email_draft: u.email_draft || '',
      social_message: u.social_message || '',
      outdated_fields: (u.outdated_fields || []).join(','),
      updated_company: u.updated_company || '',
      updated_title: u.updated_title || '',
      updated_region: u.updated_region || '',
      updated_phone: u.updated_phone || '',
      updated_cell: u.updated_cell || '',
      updated_fax: u.updated_fax || '',
      updated_email: u.updated_email || '',
      updated_yahoo_id: u.updated_yahoo_id || '',
      updated_address: u.updated_address || '',
      linkedin_url: u.linkedin_url || '',
      location: u.location || '',
      distance_from_austin_mi: r.distance ? r.distance.miles : '',
      distance_basis: r.distance ? r.distance.basis : '',
      priority: u.priority || '',
      business_summary: u.business_summary || '',
      notes: u.notes || '',
      updated_at: u.updated_at || '',
    };
    lines.push(cols.map((k) => csvCell(merged[k])).join(','));
  }
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

function cmpStr(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// ---------------- SQL Helpers ----------------

const CONTACT_UPDATE_COLS_COMPACT = `
  CASE WHEN u.contact_id IS NOT NULL THEN 1 ELSE 0 END AS u_has_user_edits,
  u.info_status AS u_info_status,
  u.contacted AS u_contacted,
  u.contacted_at AS u_contacted_at,
  u.contacted_outcome AS u_contacted_outcome,
  SUBSTR(u.outreach_notes, 1, 240) AS u_outreach_notes,
  '' AS u_email_subject,
  '' AS u_email_draft,
  '' AS u_social_message,
  u.outdated_fields AS u_outdated_fields,
  u.updated_company AS u_updated_company,
  u.updated_title AS u_updated_title,
  u.updated_region AS u_updated_region,
  u.updated_phone AS u_updated_phone,
  u.updated_cell AS u_updated_cell,
  u.updated_fax AS u_updated_fax,
  u.updated_email AS u_updated_email,
  u.updated_yahoo_id AS u_updated_yahoo_id,
  u.updated_address AS u_updated_address,
  u.linkedin_url AS u_linkedin_url,
  u.location AS u_location,
  u.priority AS u_priority,
  '' AS u_business_summary,
  SUBSTR(u.notes, 1, 240) AS u_notes,
  u.updated_at AS u_updated_at,
  CASE WHEN COALESCE(u.notes, '') != '' OR COALESCE(u.outreach_notes, '') != '' THEN 1 ELSE 0 END AS u_any_notes,
  CASE WHEN COALESCE(u.outreach_notes, '') != '' THEN 1 ELSE 0 END AS u_any_outreach_notes
`;

const CONTACT_UPDATE_COLS_FULL = `
  CASE WHEN u.contact_id IS NOT NULL THEN 1 ELSE 0 END AS u_has_user_edits,
  u.info_status AS u_info_status,
  u.contacted AS u_contacted,
  u.contacted_at AS u_contacted_at,
  u.contacted_outcome AS u_contacted_outcome,
  u.outreach_notes AS u_outreach_notes,
  u.email_subject AS u_email_subject,
  u.email_draft AS u_email_draft,
  u.social_message AS u_social_message,
  u.outdated_fields AS u_outdated_fields,
  u.updated_company AS u_updated_company,
  u.updated_title AS u_updated_title,
  u.updated_region AS u_updated_region,
  u.updated_phone AS u_updated_phone,
  u.updated_cell AS u_updated_cell,
  u.updated_fax AS u_updated_fax,
  u.updated_email AS u_updated_email,
  u.updated_yahoo_id AS u_updated_yahoo_id,
  u.updated_address AS u_updated_address,
  u.linkedin_url AS u_linkedin_url,
  u.location AS u_location,
  u.priority AS u_priority,
  u.business_summary AS u_business_summary,
  u.notes AS u_notes,
  u.updated_at AS u_updated_at,
  CASE WHEN COALESCE(u.notes, '') != '' OR COALESCE(u.outreach_notes, '') != '' THEN 1 ELSE 0 END AS u_any_notes,
  CASE WHEN COALESCE(u.outreach_notes, '') != '' THEN 1 ELSE 0 END AS u_any_outreach_notes
`;

const CONTACT_HAYSTACK_SQL = `LOWER(
  COALESCE(v.company_name,'') || ' ' || COALESCE(v.full_name,'') || ' ' ||
  COALESCE(v.title,'') || ' ' || COALESCE(v.region,'') || ' ' ||
  COALESCE(v.office_address,'') || ' ' || COALESCE(v.email,'') || ' ' ||
  COALESCE(v.phone,'') || ' ' || COALESCE(v.cell,'') || ' ' ||
  COALESCE(v.fax,'') || ' ' || COALESCE(v.yahoo_id,'') || ' ' ||
  COALESCE(u.updated_company,'') || ' ' || COALESCE(u.updated_title,'') || ' ' ||
  COALESCE(u.updated_region,'') || ' ' || COALESCE(u.updated_phone,'') || ' ' ||
  COALESCE(u.updated_cell,'') || ' ' || COALESCE(u.updated_fax,'') || ' ' ||
  COALESCE(u.updated_email,'') || ' ' || COALESCE(u.updated_yahoo_id,'') || ' ' ||
  COALESCE(u.updated_address,'') || ' ' || COALESCE(u.outreach_notes,'') || ' ' ||
  COALESCE(u.business_summary,'') || ' ' || COALESCE(u.notes,'')
)`;

function stripJoinedUpdateCols(r) {
  const row = { ...r };
  for (const k of Object.keys(row)) {
    if (k.startsWith('u_')) delete row[k];
  }
  return row;
}

function buildGeoAndOfficeMaps(officeRows, geoRows) {
  const officeAddrMap = new Map();
  for (const o of officeRows) {
    officeAddrMap.set(o.id, (o.updated_address || o.full_address || '').trim());
  }
  const geoMap = new Map();
  for (const g of geoRows) {
    geoMap.set(g.address, g);
  }
  return { officeAddrMap, geoMap };
}

function tokenize(q) {
  return cleanStr(q)
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

// ---------------- Data Handlers ----------------

async function getOverview(db) {
  const [
    metaRes,
    countsRes,
    topCoRes,
    topStRes,
    topCityRes,
    countriesRes,
    cStatsRes,
    outcomeRes,
    coEditsRes,
    offEditsRes,
  ] = await db.batch([
    db.prepare('SELECT key, value FROM directory_metadata ORDER BY key'),
    db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM companies) AS companies,
        (SELECT COUNT(*) FROM offices) AS offices,
        (SELECT COUNT(*) FROM contacts) AS contacts,
        (SELECT COUNT(*) FROM table_of_contents) AS toc_entries,
        (SELECT COUNT(*) FROM name_index) AS index_entries,
        (SELECT COUNT(DISTINCT CASE WHEN page_number >= 10 THEN page_number END) FROM contacts) AS directory_pages,
        (SELECT MIN(CASE WHEN page_number >= 10 THEN page_number END) FROM contacts) AS min_page,
        (SELECT MAX(page_number) FROM contacts) AS max_page,
        (SELECT COUNT(DISTINCT country) FROM offices WHERE country IS NOT NULL) AS countries,
        (SELECT COUNT(DISTINCT state_province) FROM offices WHERE state_province IS NOT NULL) AS states_provinces,
        (SELECT COUNT(*) FROM contacts WHERE email IS NOT NULL) AS with_email,
        (SELECT COUNT(*) FROM contacts WHERE cell IS NOT NULL) AS with_cell,
        (SELECT COUNT(*) FROM contacts WHERE yahoo_id IS NOT NULL) AS with_yahoo_id
    `),
    db.prepare(`
      SELECT id, name, start_page, end_page, office_count, contact_count
      FROM companies
      ORDER BY contact_count DESC, name ASC
      LIMIT 15
    `),
    db.prepare(`
      SELECT
        COALESCE(o.state_province, o.country) AS label,
        o.state_province,
        o.country,
        COUNT(DISTINCT o.id) AS office_count,
        COUNT(c.id) AS contact_count
      FROM offices o
      LEFT JOIN contacts c ON c.office_id = o.id
      GROUP BY o.country, o.state_province
      ORDER BY contact_count DESC, office_count DESC
      LIMIT 15
    `),
    db.prepare(`
      SELECT
        o.city,
        o.state_province,
        o.country,
        COUNT(DISTINCT o.id) AS office_count,
        COUNT(c.id) AS contact_count
      FROM offices o
      LEFT JOIN contacts c ON c.office_id = o.id
      WHERE o.city IS NOT NULL
      GROUP BY o.city, o.state_province, o.country
      ORDER BY contact_count DESC, office_count DESC
      LIMIT 15
    `),
    db.prepare(`
      SELECT
        o.country,
        COUNT(DISTINCT o.id) AS office_count,
        COUNT(c.id) AS contact_count
      FROM offices o
      LEFT JOIN contacts c ON c.office_id = o.id
      WHERE o.country IS NOT NULL
      GROUP BY o.country
      ORDER BY contact_count DESC
    `),
    db.prepare(`
      SELECT info_status, COUNT(*) AS cnt,
             SUM(contacted) AS contacted_cnt,
             SUM(CASE WHEN notes != '' OR outreach_notes != '' THEN 1 ELSE 0 END) AS notes_cnt,
             SUM(CASE WHEN updated_company != '' OR updated_title != '' OR updated_region != ''
                        OR updated_phone != '' OR updated_cell != '' OR updated_fax != ''
                        OR updated_email != '' OR updated_yahoo_id != '' OR updated_address != '' OR linkedin_url != ''
                      THEN 1 ELSE 0 END) AS updated_fields_cnt
      FROM contact_updates
      GROUP BY info_status
    `),
    db.prepare(`
      SELECT contacted_outcome, COUNT(*) AS cnt
      FROM contact_updates
      WHERE contacted = 1
      GROUP BY contacted_outcome
    `),
    db.prepare('SELECT COUNT(*) AS cnt FROM company_updates'),
    db.prepare('SELECT COUNT(*) AS cnt FROM office_updates'),
  ]);

  const meta = {};
  for (const r of metaRes.results) meta[r.key] = r.value;
  const counts = countsRes.results[0];

  const statusCounts = Object.fromEntries(VALID_STATUSES.map((s) => [s, 0]));
  let contactedTotal = 0;
  let notesTotal = 0;
  let updatedFieldsTotal = 0;
  let editedContacts = 0;
  for (const r of cStatsRes.results) {
    statusCounts[r.info_status] = Number(r.cnt) || 0;
    editedContacts += Number(r.cnt) || 0;
    contactedTotal += Number(r.contacted_cnt) || 0;
    notesTotal += Number(r.notes_cnt) || 0;
    updatedFieldsTotal += Number(r.updated_fields_cnt) || 0;
  }
  statusCounts.unverified += Number(counts.contacts) - editedContacts;

  const outcomeCounts = { positive: 0, neutral: 0, unable: 0, rejected: 0, unset: 0 };
  for (const r of outcomeRes.results) {
    const k = r.contacted_outcome || 'unset';
    if (k in outcomeCounts) outcomeCounts[k] = Number(r.cnt) || 0;
  }

  return {
    read_only: true,
    database_file: 'Cloudflare D1 (2014 tables read-only)',
    updates_database_file: 'Cloudflare D1 (CRUDE_DIR)',
    metadata: meta,
    counts,
    tracking: {
      contacts_by_status: statusCounts,
      contacts_by_outcome: outcomeCounts,
      contacts_contacted: contactedTotal,
      contacts_with_notes: notesTotal,
      contacts_with_updated_info: updatedFieldsTotal,
      contacts_with_any_edits: editedContacts,
      companies_with_edits: Number(coEditsRes.results[0]?.cnt) || 0,
      offices_with_edits: Number(offEditsRes.results[0]?.cnt) || 0,
      total_contacts: Number(counts.contacts),
      total_companies: Number(counts.companies),
      total_offices: Number(counts.offices),
    },
    top_companies: topCoRes.results,
    top_states: topStRes.results,
    top_cities: topCityRes.results,
    countries: countriesRes.results,
  };
}

async function getFacets(db) {
  const [countries, states, cities, companyLetters, contactLetters, companies] =
    await db.batch([
      db.prepare(`
        SELECT o.country AS value, COUNT(DISTINCT o.id) AS offices, COUNT(c.id) AS contacts
        FROM offices o LEFT JOIN contacts c ON c.office_id = o.id
        WHERE o.country IS NOT NULL
        GROUP BY o.country ORDER BY contacts DESC, value ASC
      `),
      db.prepare(`
        SELECT o.state_province AS value, o.country, COUNT(DISTINCT o.id) AS offices, COUNT(c.id) AS contacts
        FROM offices o LEFT JOIN contacts c ON c.office_id = o.id
        WHERE o.state_province IS NOT NULL
        GROUP BY o.state_province, o.country
        ORDER BY contacts DESC, value ASC
      `),
      db.prepare(`
        SELECT o.city AS value, o.state_province, o.country, COUNT(DISTINCT o.id) AS offices, COUNT(c.id) AS contacts
        FROM offices o LEFT JOIN contacts c ON c.office_id = o.id
        WHERE o.city IS NOT NULL
        GROUP BY o.city, o.state_province, o.country
        ORDER BY contacts DESC, value ASC
      `),
      db.prepare(`
        SELECT UPPER(SUBSTR(name, 1, 1)) AS letter, COUNT(*) AS count
        FROM companies
        GROUP BY letter ORDER BY letter ASC
      `),
      db.prepare(`
        SELECT UPPER(SUBSTR(COALESCE(last_name, full_name), 1, 1)) AS letter, COUNT(*) AS count
        FROM contacts
        GROUP BY letter ORDER BY letter ASC
      `),
      db.prepare(`
        SELECT id, name, start_page, end_page, contact_count, office_count
        FROM companies ORDER BY name COLLATE NOCASE ASC
      `),
    ]);

  return {
    countries: countries.results,
    states: states.results,
    cities: cities.results,
    company_letters: companyLetters.results,
    contact_letters: contactLetters.results,
    companies: companies.results,
  };
}

async function quickSearch(db, q, limit = 6) {
  const trimmed = cleanStr(q);
  if (!trimmed) return { query: '', companies: [], offices: [], contacts: [] };
  const lim = Math.max(1, Math.min(Number(limit) || 6, 20));
  const ql = trimmed.toLowerCase();
  const tokens = tokenize(trimmed);

  const coWhere = tokens
    .map(
      () =>
        `LOWER(COALESCE(co.name,'') || ' ' || COALESCE(cu.updated_name,'') || ' ' || COALESCE(cu.updated_website,'') || ' ' || COALESCE(cu.updated_info,'') || ' ' || COALESCE(cu.business_summary,'') || ' ' || COALESCE(cu.notes,'')) LIKE ?`,
    )
    .join(' AND ');
  const offWhere = tokens
    .map(
      () =>
        `LOWER(COALESCE(co.name,'') || ' ' || COALESCE(cu.updated_name,'') || ' ' || COALESCE(o.full_address,'') || ' ' || COALESCE(o.city,'') || ' ' || COALESCE(o.state_province,'') || ' ' || COALESCE(o.postal_code,'') || ' ' || COALESCE(o.country,'') || ' ' || COALESCE(ou.updated_address,'') || ' ' || COALESCE(ou.notes,'')) LIKE ?`,
    )
    .join(' AND ');
  const ctWhere = tokens.map(() => `${CONTACT_HAYSTACK_SQL} LIKE ?`).join(' AND ');
  const likeParams = tokens.map((t) => `%${t}%`);

  const [coRes, offRes, ctRes] = await db.batch([
    db
      .prepare(`
        SELECT co.*, COALESCE(cu.info_status, 'unverified') AS info_status,
               COALESCE(cu.updated_name, '') AS updated_name,
               COALESCE(cu.business_summary, '') AS business_summary
        FROM companies co
        LEFT JOIN company_updates cu ON cu.company_id = co.id
        WHERE ${coWhere}
        ORDER BY co.contact_count DESC, co.name ASC
      `)
      .bind(...likeParams),
    db
      .prepare(`
        SELECT o.*, co.name AS company_name, COUNT(c.id) AS contact_count,
               COALESCE(ou.info_status, 'unverified') AS info_status,
               COALESCE(ou.updated_address, '') AS updated_address,
               COALESCE(cu.updated_name, '') AS company_updated_name
        FROM offices o
        JOIN companies co ON co.id = o.company_id
        LEFT JOIN contacts c ON c.office_id = o.id
        LEFT JOIN office_updates ou ON ou.office_id = o.id
        LEFT JOIN company_updates cu ON cu.company_id = o.company_id
        WHERE ${offWhere}
        GROUP BY o.id
        ORDER BY contact_count DESC, co.name ASC
        LIMIT ?
      `)
      .bind(...likeParams, lim),
    db
      .prepare(`
        SELECT v.*, c.office_id, COALESCE(cu.updated_name, '') AS company_updated_name,
               ${CONTACT_UPDATE_COLS_COMPACT}
        FROM v_directory_full v
        JOIN contacts c ON c.id = v.contact_id
        LEFT JOIN contact_updates u ON u.contact_id = v.contact_id
        LEFT JOIN company_updates cu ON cu.company_id = v.company_id
        WHERE ${ctWhere}
        ORDER BY v.page_number ASC, v.entry_order ASC
      `)
      .bind(...likeParams),
  ]);

  const companies = coRes.results.sort((a, b) => {
    const aStarts =
      (a.updated_name || a.name).toLowerCase().startsWith(ql) ||
      a.name.toLowerCase().startsWith(ql)
        ? 0
        : 1;
    const bStarts =
      (b.updated_name || b.name).toLowerCase().startsWith(ql) ||
      b.name.toLowerCase().startsWith(ql)
        ? 0
        : 1;
    if (aStarts !== bStarts) return aStarts - bStarts;
    if (a.contact_count !== b.contact_count) return b.contact_count - a.contact_count;
    return cmpStr(a.name.toLowerCase(), b.name.toLowerCase());
  });

  const contacts = ctRes.results
    .map((r) => {
      const u = formatJoinedContactUpdate(r);
      const row = stripJoinedUpdateCols(r);
      return attachContactUpdate(row, u, r.u_any_notes, r.u_any_outreach_notes);
    })
    .sort((a, b) => {
      const aRank = a.full_name.toLowerCase().startsWith(ql)
        ? 0
        : a.company_name.toLowerCase().startsWith(ql)
          ? 1
          : 2;
      const bRank = b.full_name.toLowerCase().startsWith(ql)
        ? 0
        : b.company_name.toLowerCase().startsWith(ql)
          ? 1
          : 2;
      if (aRank !== bRank) return aRank - bRank;
      if (a.page_number !== b.page_number) return a.page_number - b.page_number;
      return a.entry_order - b.entry_order;
    });

  return {
    query: trimmed,
    companies: companies.slice(0, lim),
    offices: offRes.results.slice(0, lim),
    contacts: contacts.slice(0, lim),
  };
}

async function listContacts(db, filters, { fullText = false } = {}) {
  const where = [];
  const params = [];

  if (filters.company_id) {
    where.push('v.company_id = ?');
    params.push(parseInt(filters.company_id, 10));
  }
  if (filters.office_id) {
    where.push('c.office_id = ?');
    params.push(parseInt(filters.office_id, 10));
  }
  if (filters.country) {
    where.push('v.country = ?');
    params.push(filters.country);
  }
  if (filters.state) {
    where.push('v.state_province = ?');
    params.push(filters.state);
  }
  if (filters.city) {
    where.push('v.city = ?');
    params.push(filters.city);
  }
  if (filters.letter) {
    where.push('UPPER(SUBSTR(COALESCE(v.last_name, v.full_name), 1, 1)) = UPPER(?)');
    params.push(filters.letter[0]);
  }
  if (filters.page_min) {
    where.push('v.page_number >= ?');
    params.push(parseInt(filters.page_min, 10));
  }
  if (filters.page_max) {
    where.push('v.page_number <= ?');
    params.push(parseInt(filters.page_max, 10));
  }
  if (filters.has_cell === '1') where.push('v.cell IS NOT NULL');
  if (filters.has_yahoo === '1') where.push('v.yahoo_id IS NOT NULL');
  if (filters.has_fax === '1') where.push('v.fax IS NOT NULL');
  if (filters.has_email === '1') where.push('v.email IS NOT NULL');

  const tokens = tokenize(filters.q);
  for (const tok of tokens) {
    where.push(`${CONTACT_HAYSTACK_SQL} LIKE ?`);
    params.push(`%${tok}%`);
  }

  const infoStatus = cleanStr(filters.info_status);
  if (infoStatus) {
    if (infoStatus === 'any_edits') {
      where.push('u.contact_id IS NOT NULL');
    } else if (infoStatus === 'unverified') {
      where.push("(u.contact_id IS NULL OR u.info_status = 'unverified')");
    } else {
      where.push('u.info_status = ?');
      params.push(infoStatus);
    }
  }

  const contactedFilter = cleanStr(filters.contacted);
  if (contactedFilter === '1') {
    where.push('u.contacted = 1');
  } else if (contactedFilter === '0') {
    where.push('(u.contact_id IS NULL OR u.contacted = 0)');
  } else if (['positive', 'neutral', 'unable', 'rejected'].includes(contactedFilter)) {
    where.push('u.contacted = 1 AND u.contacted_outcome = ?');
    params.push(contactedFilter);
  }

  if (filters.has_contacted === '1') {
    where.push("u.contacted = 1 AND COALESCE(u.contacted_outcome, '') != ''");
  }

  if (filters.has_notes === '1') {
    where.push("(COALESCE(u.notes, '') != '' OR COALESCE(u.outreach_notes, '') != '')");
  }

  const priorityFilter = cleanStr(filters.priority);
  if (priorityFilter) {
    const wanted = priorityFilter.split(',').map((s) => s.trim()).filter(Boolean);
    if (wanted.includes('any')) {
      where.push('COALESCE(u.priority, 0) > 0');
    } else {
      const nums = wanted.map((x) => parseInt(x, 10)).filter((n) => n >= 1 && n <= 4);
      if (nums.length) {
        where.push(`u.priority IN (${nums.map(() => '?').join(',')})`);
        params.push(...nums);
      } else {
        where.push('1 = 0');
      }
    }
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const direction = cleanStr(filters.dir).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  const sortMap = {
    page: `v.page_number ${direction}, v.entry_order ${direction}`,
    name: `v.full_name COLLATE NOCASE ${direction}, v.page_number ASC`,
    company: `v.company_name COLLATE NOCASE ${direction}, v.full_name COLLATE NOCASE ASC`,
    city: `COALESCE(v.city, 'zzz') COLLATE NOCASE ${direction}, v.company_name COLLATE NOCASE ASC`,
    title: `COALESCE(v.title, 'zzz') COLLATE NOCASE ${direction}, v.full_name COLLATE NOCASE ASC`,
  };
  const sortKey = filters.sort in sortMap ? filters.sort : 'page';
  const orderSql = sortMap[sortKey];
  const updateCols = fullText ? CONTACT_UPDATE_COLS_FULL : CONTACT_UPDATE_COLS_COMPACT;

  const [rowsRes, officeAddrRes, geoRes] = await db.batch([
    db
      .prepare(`
        SELECT v.*, c.office_id, c.is_continuation,
               COALESCE(cu.updated_name, '') AS company_updated_name,
               ${updateCols}
        FROM v_directory_full v
        JOIN contacts c ON c.id = v.contact_id
        LEFT JOIN contact_updates u ON u.contact_id = v.contact_id
        LEFT JOIN company_updates cu ON cu.company_id = v.company_id
        ${whereSql}
        ORDER BY ${orderSql}
      `)
      .bind(...params),
    db.prepare(`
      SELECT o.id, o.full_address, COALESCE(ou.updated_address, '') AS updated_address
      FROM offices o
      LEFT JOIN office_updates ou ON ou.office_id = o.id
    `),
    db.prepare('SELECT address, lat, lon, precision FROM geocodes'),
  ]);

  const { officeAddrMap, geoMap } = buildGeoAndOfficeMaps(
    officeAddrRes.results,
    geoRes.results,
  );

  let filtered = rowsRes.results.map((r) => {
    const u = formatJoinedContactUpdate(r);
    const row = stripJoinedUpdateCols(r);
    attachContactUpdate(row, u, r.u_any_notes, r.u_any_outreach_notes);
    row.distance = distanceForContact(
      row.office_id,
      u,
      row.company_name || '',
      row.company_updated_name || '',
      geoMap,
      officeAddrMap,
    );
    return row;
  });

  if (filters.sort === 'status') {
    const rank = Object.fromEntries(VALID_STATUSES.map((s, i) => [s, i]));
    const mult = direction === 'DESC' ? -1 : 1;
    filtered.sort((a, b) => {
      const ra = rank[a.info_status] ?? 99;
      const rb = rank[b.info_status] ?? 99;
      if (ra !== rb) return (ra - rb) * mult;
      return (a.page_number - b.page_number) * mult;
    });
  } else if (filters.sort === 'priority') {
    const mult = direction === 'DESC' ? -1 : 1;
    filtered.sort((a, b) => {
      const pa = a.user_update?.priority || 9;
      const pb = b.user_update?.priority || 9;
      if (pa !== pb) return (pa - pb) * mult;
      return (a.page_number - b.page_number) * mult;
    });
  } else if (filters.sort === 'distance' || filters.sort === 'city') {
    const effLoc = (r) => {
      const u = r.user_update || {};
      const left = hasLeft(u, r.company_name || '', r.company_updated_name || '');
      let loc = cleanStr(u.location);
      if (!loc && u.updated_address) loc = u.updated_address.split(/\r?\n/)[0].trim();
      if (!loc && !left) {
        loc =
          [r.city, r.state_province].filter(Boolean).join(', ') ||
          r.country ||
          '';
      }
      return loc.toLowerCase();
    };
    const isDesc = direction === 'DESC';
    filtered.sort((a, b) => {
      const aNone = a.distance === null ? 1 : 0;
      const bNone = b.distance === null ? 1 : 0;
      if (aNone !== bNone) return aNone - bNone;
      const aMi = a.distance ? a.distance.miles : 0;
      const bMi = b.distance ? b.distance.miles : 0;
      if (aMi !== bMi) return isDesc ? bMi - aMi : aMi - bMi;
      const la = effLoc(a);
      const lb = effLoc(b);
      const aEmpty = la === '' ? 1 : 0;
      const bEmpty = lb === '' ? 1 : 0;
      if (aEmpty !== bEmpty) return aEmpty - bEmpty;
      const lc = cmpStr(la, lb);
      if (lc !== 0) return lc;
      return cmpStr((a.full_name || '').toLowerCase(), (b.full_name || '').toLowerCase());
    });
  }

  const maxMiles = Number(filters.max_miles || 0);
  if (Number.isFinite(maxMiles) && maxMiles > 0) {
    filtered = filtered.filter((r) => r.distance && r.distance.miles <= maxMiles);
  }

  const total = filtered.length;
  const page = Math.max(1, parseInt(filters.page || '1', 10) || 1);
  const perPage = Math.max(1, Math.min(parseInt(filters.per_page || '50', 10) || 50, 2000));
  const offset = (page - 1) * perPage;
  const items = filtered.slice(offset, offset + perPage);
  const totalPages = Math.max(1, Math.ceil(total / perPage));

  return { total, page, per_page: perPage, total_pages: totalPages, items };
}

async function getContactDetail(db, contactId) {
  const contactRow = await db
    .prepare(`
      SELECT v.*, c.office_id, c.is_continuation, c.other_contact_info
      FROM v_directory_full v
      JOIN contacts c ON c.id = v.contact_id
      WHERE v.contact_id = ?
    `)
    .bind(contactId)
    .first();
  if (!contactRow) return null;

  const batchStmts = [
    db.prepare('SELECT * FROM companies WHERE id = ?').bind(contactRow.company_id),
    db.prepare('SELECT * FROM contact_updates WHERE contact_id = ?').bind(contactId),
    db.prepare('SELECT * FROM company_updates WHERE company_id = ?').bind(contactRow.company_id),
    db
      .prepare(`
        SELECT index_sheet, printed_index_page, entry_order, name, page_number
        FROM name_index
        WHERE matched_contact_id = ?
        ORDER BY entry_order ASC
      `)
      .bind(contactId),
    db.prepare('SELECT address, lat, lon, precision FROM geocodes'),
  ];
  if (contactRow.office_id) {
    batchStmts.push(
      db.prepare('SELECT * FROM offices WHERE id = ?').bind(contactRow.office_id),
      db.prepare('SELECT * FROM office_updates WHERE office_id = ?').bind(contactRow.office_id),
      db
        .prepare(`
          SELECT c.id AS contact_id, c.full_name, c.title, c.region, c.phone, c.cell, c.email, c.page_number,
                 ${CONTACT_UPDATE_COLS_COMPACT}
          FROM contacts c
          LEFT JOIN contact_updates u ON u.contact_id = c.id
          WHERE c.office_id = ? AND c.id != ?
          ORDER BY c.page_number ASC, c.entry_order ASC
          LIMIT 30
        `)
        .bind(contactRow.office_id, contactId),
    );
  }

  const results = await db.batch(batchStmts);
  const company = results[0].results[0];
  const u = formatContactUpdate(results[1].results[0] || null);
  const coU = formatCompanyUpdate(results[2].results[0] || null);
  const indexRefs = results[3].results;
  const geoRows = results[4].results;
  const office = contactRow.office_id ? results[5].results[0] || null : null;
  const officeUpdate = office ? formatOfficeUpdate(results[6].results[0] || null) : null;
  const rawColleagues = contactRow.office_id ? results[7].results : [];

  attachContactUpdate(contactRow, u);
  contactRow.company_updated_name = coU.updated_name;

  const colleagues = rawColleagues.map((r) => {
    const cu = formatJoinedContactUpdate(r);
    const col = stripJoinedUpdateCols(r);
    attachContactUpdate(col, cu, r.u_any_notes, r.u_any_outreach_notes);
    col.company_name = company.name;
    col.company_updated_name = coU.updated_name;
    return col;
  });

  const officeAddrMap = new Map();
  if (office) {
    officeAddrMap.set(office.id, (officeUpdate?.updated_address || office.full_address || '').trim());
  }
  const geoMap = new Map(geoRows.map((g) => [g.address, g]));

  return {
    contact: contactRow,
    user_update: u,
    distance: distanceForContact(
      contactRow.office_id,
      u,
      company.name,
      coU.updated_name,
      geoMap,
      officeAddrMap,
    ),
    company,
    company_update: coU,
    office,
    office_update: officeUpdate,
    colleagues,
    index_refs: indexRefs,
  };
}

async function listCompanies(db, filters) {
  const where = [];
  const params = [];

  if (filters.letter) {
    where.push('UPPER(SUBSTR(co.name, 1, 1)) = UPPER(?)');
    params.push(filters.letter[0]);
  }
  if (filters.country) {
    where.push('EXISTS (SELECT 1 FROM offices o WHERE o.company_id = co.id AND o.country = ?)');
    params.push(filters.country);
  }
  if (filters.state) {
    where.push('EXISTS (SELECT 1 FROM offices o WHERE o.company_id = co.id AND o.state_province = ?)');
    params.push(filters.state);
  }
  if (filters.city) {
    where.push('EXISTS (SELECT 1 FROM offices o WHERE o.company_id = co.id AND o.city = ?)');
    params.push(filters.city);
  }

  const infoStatus = cleanStr(filters.info_status);
  if (infoStatus) {
    if (infoStatus === 'any_edits') {
      where.push('cu.company_id IS NOT NULL');
    } else if (infoStatus === 'unverified') {
      where.push("(cu.company_id IS NULL OR cu.info_status = 'unverified')");
    } else {
      where.push('cu.info_status = ?');
      params.push(infoStatus);
    }
  }

  const tokens = tokenize(filters.q);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const direction = cleanStr(filters.dir).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  const sortMap = {
    name: `co.name COLLATE NOCASE ${direction}`,
    contacts: `co.contact_count ${direction}, co.name COLLATE NOCASE ASC`,
    offices: `co.office_count ${direction}, co.contact_count DESC`,
    page: `co.start_page ${direction}, co.name COLLATE NOCASE ASC`,
  };
  const sortKey = filters.sort in sortMap ? filters.sort : 'name';
  const orderSql = sortMap[sortKey];

  const [rowsRes, statsRes] = await db.batch([
    db
      .prepare(`
        SELECT
          co.*,
          (SELECT GROUP_CONCAT(loc, ' · ') FROM (
            SELECT DISTINCT
              CASE WHEN o.state_province IS NOT NULL
                   THEN o.city || ', ' || o.state_province
                   ELSE COALESCE(o.city, o.country)
              END AS loc
            FROM offices o
            WHERE o.company_id = co.id
            ORDER BY o.first_page ASC, o.id ASC
          )) AS locations_summary,
          ${tokens.length ? `(SELECT GROUP_CONCAT(c.full_name || ' ' || COALESCE(c.email,'') || ' ' || COALESCE(c.region,''), ' ') FROM contacts c WHERE c.company_id = co.id) AS contacts_blob,` : "'' AS contacts_blob,"}
          CASE WHEN cu.company_id IS NOT NULL THEN 1 ELSE 0 END AS cu_has,
          cu.info_status AS cu_info_status,
          cu.updated_name AS cu_updated_name,
          cu.updated_website AS cu_updated_website,
          cu.updated_info AS cu_updated_info,
          cu.business_summary AS cu_business_summary,
          ${tokens.length ? 'cu.notes AS cu_notes,' : "SUBSTR(cu.notes, 1, 240) AS cu_notes,"}
          CASE WHEN COALESCE(cu.notes, '') != '' THEN 1 ELSE 0 END AS cu_has_notes,
          cu.updated_at AS cu_updated_at
        FROM companies co
        LEFT JOIN company_updates cu ON cu.company_id = co.id
        ${whereSql}
        ORDER BY ${orderSql}
      `)
      .bind(...params),
    db.prepare(`
      SELECT c.company_id,
             SUM(CASE WHEN u.contacted = 1 THEN 1 ELSE 0 END) AS contacted_contacts,
             SUM(CASE WHEN u.info_status IN ('up_to_date', 'updated') THEN 1 ELSE 0 END) AS reviewed_contacts
      FROM contacts c
      JOIN contact_updates u ON u.contact_id = c.id
      GROUP BY c.company_id
    `),
  ]);

  const byCo = new Map(statsRes.results.map((r) => [r.company_id, r]));
  const filtered = [];
  for (const r of rowsRes.results) {
    const u = r.cu_has
      ? {
          company_id: r.id,
          info_status: r.cu_info_status || 'unverified',
          updated_name: r.cu_updated_name || '',
          updated_website: r.cu_updated_website || '',
          updated_info: r.cu_updated_info || '',
          business_summary: r.cu_business_summary || '',
          notes: (r.cu_notes || '').slice(0, 240),
          updated_at: r.cu_updated_at || null,
          has_user_edits: true,
        }
      : defaultCompanyUpdate();
    if (tokens.length) {
      const hay = [
        r.name,
        r.locations_summary,
        r.contacts_blob,
        r.cu_updated_name,
        r.cu_updated_website,
        r.cu_updated_info,
        r.cu_business_summary,
        r.cu_notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!tokens.every((t) => hay.includes(t))) continue;
    }
    const st = byCo.get(r.id);
    filtered.push({
      id: r.id,
      name: r.name,
      start_page: r.start_page,
      end_page: r.end_page,
      office_count: r.office_count,
      contact_count: r.contact_count,
      locations_summary: r.locations_summary,
      user_update: u,
      info_status: u.info_status,
      has_notes: Boolean(r.cu_has_notes),
      contacted_contacts: Number(st?.contacted_contacts) || 0,
      reviewed_contacts: Number(st?.reviewed_contacts) || 0,
    });
  }

  const total = filtered.length;
  const page = Math.max(1, parseInt(filters.page || '1', 10) || 1);
  const perPage = Math.max(1, Math.min(parseInt(filters.per_page || '48', 10) || 48, 300));
  const offset = (page - 1) * perPage;
  const items = filtered.slice(offset, offset + perPage);
  const totalPages = Math.max(1, Math.ceil(total / perPage));

  return { total, page, per_page: perPage, total_pages: totalPages, items };
}

async function getCompanyDetail(db, companyId) {
  const company = await db
    .prepare('SELECT * FROM companies WHERE id = ?')
    .bind(companyId)
    .first();
  if (!company) return null;

  const [coURes, tocRes, officesRes, contactsRes] = await db.batch([
    db.prepare('SELECT * FROM company_updates WHERE company_id = ?').bind(companyId),
    db
      .prepare('SELECT toc_page, entry_order, company_name, start_page FROM table_of_contents WHERE company_id = ?')
      .bind(companyId),
    db
      .prepare(`
        SELECT o.*, COUNT(c.id) AS contact_count,
               CASE WHEN ou.office_id IS NOT NULL THEN 1 ELSE 0 END AS ou_has,
               ou.info_status AS ou_info_status,
               ou.updated_address AS ou_updated_address,
               SUBSTR(ou.notes, 1, 240) AS ou_notes,
               ou.updated_at AS ou_updated_at
        FROM offices o
        LEFT JOIN contacts c ON c.office_id = o.id
        LEFT JOIN office_updates ou ON ou.office_id = o.id
        WHERE o.company_id = ?
        GROUP BY o.id
        ORDER BY o.first_page ASC, o.id ASC
      `)
      .bind(companyId),
    db
      .prepare(`
        SELECT v.*, c.office_id, c.is_continuation,
               ${CONTACT_UPDATE_COLS_COMPACT}
        FROM v_directory_full v
        JOIN contacts c ON c.id = v.contact_id
        LEFT JOIN contact_updates u ON u.contact_id = v.contact_id
        WHERE v.company_id = ?
        ORDER BY v.page_number ASC, v.entry_order ASC
      `)
      .bind(companyId),
  ]);

  const coU = formatCompanyUpdate(coURes.results[0] || null);
  const offices = officesRes.results.map((r) => {
    const ou = r.ou_has
      ? {
          office_id: r.id,
          info_status: r.ou_info_status || 'unverified',
          updated_address: r.ou_updated_address || '',
          notes: r.ou_notes || '',
          updated_at: r.ou_updated_at || null,
          has_user_edits: true,
        }
      : defaultOfficeUpdate();
    const o = { ...r };
    for (const k of Object.keys(o)) if (k.startsWith('ou_')) delete o[k];
    o.user_update = ou;
    o.info_status = ou.info_status;
    return o;
  });

  const contacts = contactsRes.results.map((r) => {
    const cu = formatJoinedContactUpdate(r);
    const c = stripJoinedUpdateCols(r);
    attachContactUpdate(c, cu, r.u_any_notes, r.u_any_outreach_notes);
    c.company_updated_name = coU.updated_name;
    return c;
  });

  return {
    company,
    user_update: coU,
    toc: tocRes.results,
    offices,
    contacts,
  };
}

async function listOffices(db, filters) {
  const where = [];
  const params = [];

  if (filters.company_id) {
    where.push('o.company_id = ?');
    params.push(parseInt(filters.company_id, 10));
  }
  if (filters.country) {
    where.push('o.country = ?');
    params.push(filters.country);
  }
  if (filters.state) {
    where.push('o.state_province = ?');
    params.push(filters.state);
  }
  if (filters.city) {
    where.push('o.city = ?');
    params.push(filters.city);
  }

  const infoStatus = cleanStr(filters.info_status);
  if (infoStatus) {
    if (infoStatus === 'any_edits') {
      where.push('ou.office_id IS NOT NULL');
    } else if (infoStatus === 'unverified') {
      where.push("(ou.office_id IS NULL OR ou.info_status = 'unverified')");
    } else {
      where.push('ou.info_status = ?');
      params.push(infoStatus);
    }
  }

  const tokens = tokenize(filters.q);
  for (const tok of tokens) {
    where.push(
      `LOWER(COALESCE(co.name,'') || ' ' || COALESCE(cu.updated_name,'') || ' ' || COALESCE(o.full_address,'') || ' ' || COALESCE(o.street_address,'') || ' ' || COALESCE(o.city,'') || ' ' || COALESCE(o.state_province,'') || ' ' || COALESCE(o.postal_code,'') || ' ' || COALESCE(o.country,'') || ' ' || COALESCE(ou.updated_address,'') || ' ' || COALESCE(ou.notes,'')) LIKE ?`,
    );
    params.push(`%${tok}%`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const sortKey = ['contacts', 'company', 'city', 'state', 'page'].includes(filters.sort)
    ? filters.sort
    : 'contacts';
  const defaultDir = sortKey === 'contacts' ? 'desc' : 'asc';
  const direction =
    (cleanStr(filters.dir) || defaultDir).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  const sortMap = {
    contacts: `contact_count ${direction}, co.name COLLATE NOCASE ASC`,
    company: `co.name COLLATE NOCASE ${direction}, o.first_page ASC`,
    city: `COALESCE(o.city, 'zzz') COLLATE NOCASE ${direction}, co.name COLLATE NOCASE ASC`,
    state: `COALESCE(o.state_province, o.country, 'zzz') COLLATE NOCASE ${direction}, o.city COLLATE NOCASE ASC`,
    page: `o.first_page ${direction}, o.id ASC`,
  };
  const orderSql = sortMap[sortKey];

  const rowsRes = await db
    .prepare(`
      SELECT
        o.*,
        co.name AS company_name,
        COUNT(c.id) AS contact_count,
        CASE WHEN ou.office_id IS NOT NULL THEN 1 ELSE 0 END AS ou_has,
        ou.info_status AS ou_info_status,
        ou.updated_address AS ou_updated_address,
        SUBSTR(ou.notes, 1, 240) AS ou_notes,
        CASE WHEN COALESCE(ou.notes, '') != '' THEN 1 ELSE 0 END AS ou_has_notes,
        ou.updated_at AS ou_updated_at,
        COALESCE(cu.updated_name, '') AS company_updated_name,
        COALESCE(cu.info_status, 'unverified') AS company_info_status
      FROM offices o
      JOIN companies co ON co.id = o.company_id
      LEFT JOIN contacts c ON c.office_id = o.id
      LEFT JOIN office_updates ou ON ou.office_id = o.id
      LEFT JOIN company_updates cu ON cu.company_id = o.company_id
      ${whereSql}
      GROUP BY o.id
      ORDER BY ${orderSql}
    `)
    .bind(...params)
    .all();

  const filtered = rowsRes.results.map((r) => {
    const ou = r.ou_has
      ? {
          office_id: r.id,
          info_status: r.ou_info_status || 'unverified',
          updated_address: r.ou_updated_address || '',
          notes: r.ou_notes || '',
          updated_at: r.ou_updated_at || null,
          has_user_edits: true,
        }
      : defaultOfficeUpdate();
    const row = { ...r };
    for (const k of Object.keys(row)) if (k.startsWith('ou_')) delete row[k];
    row.user_update = ou;
    row.info_status = ou.info_status;
    row.has_notes = Boolean(r.ou_has_notes);
    return row;
  });

  const total = filtered.length;
  const page = Math.max(1, parseInt(filters.page || '1', 10) || 1);
  const perPage = Math.max(1, Math.min(parseInt(filters.per_page || '50', 10) || 50, 400));
  const offset = (page - 1) * perPage;
  const items = filtered.slice(offset, offset + perPage);
  const totalPages = Math.max(1, Math.ceil(total / perPage));

  return { total, page, per_page: perPage, total_pages: totalPages, items };
}

async function getOfficeDetail(db, officeId) {
  const office = await db
    .prepare(`
      SELECT o.*, co.name AS company_name, co.start_page, co.end_page,
             co.office_count AS company_office_count, co.contact_count AS company_contact_count
      FROM offices o
      JOIN companies co ON co.id = o.company_id
      WHERE o.id = ?
    `)
    .bind(officeId)
    .first();
  if (!office) return null;

  const [offURes, coURes, contactsRes, otherRes] = await db.batch([
    db.prepare('SELECT * FROM office_updates WHERE office_id = ?').bind(officeId),
    db.prepare('SELECT * FROM company_updates WHERE company_id = ?').bind(office.company_id),
    db
      .prepare(`
        SELECT v.*, c.office_id, c.is_continuation,
               ${CONTACT_UPDATE_COLS_COMPACT}
        FROM v_directory_full v
        JOIN contacts c ON c.id = v.contact_id
        LEFT JOIN contact_updates u ON u.contact_id = v.contact_id
        WHERE c.office_id = ?
        ORDER BY v.page_number ASC, v.entry_order ASC
      `)
      .bind(officeId),
    db
      .prepare(`
        SELECT o.id, o.city, o.state_province, o.country, o.full_address, COUNT(c.id) AS contact_count
        FROM offices o
        LEFT JOIN contacts c ON c.office_id = o.id
        WHERE o.company_id = ? AND o.id != ?
        GROUP BY o.id
        ORDER BY o.first_page ASC
      `)
      .bind(office.company_id, officeId),
  ]);

  const coU = formatCompanyUpdate(coURes.results[0] || null);
  const contacts = contactsRes.results.map((r) => {
    const cu = formatJoinedContactUpdate(r);
    const c = stripJoinedUpdateCols(r);
    attachContactUpdate(c, cu, r.u_any_notes, r.u_any_outreach_notes);
    c.company_updated_name = coU.updated_name;
    return c;
  });

  return {
    office,
    user_update: formatOfficeUpdate(offURes.results[0] || null),
    company_update: coU,
    contacts,
    other_offices: otherRes.results,
  };
}

async function getBookPage(db, pageNumber) {
  if (!Number.isInteger(pageNumber) || pageNumber < 10 || pageNumber > 153) return null;
  const rowsRes = await db
    .prepare(`
      SELECT v.*, c.office_id, c.is_continuation,
             COALESCE(cu.updated_name, '') AS company_updated_name,
             ${CONTACT_UPDATE_COLS_COMPACT}
      FROM v_directory_full v
      JOIN contacts c ON c.id = v.contact_id
      LEFT JOIN contact_updates u ON u.contact_id = v.contact_id
      LEFT JOIN company_updates cu ON cu.company_id = v.company_id
      WHERE v.page_number = ?
      ORDER BY v.entry_order ASC
    `)
    .bind(pageNumber)
    .all();

  const entries = rowsRes.results.map((r) => {
    const u = formatJoinedContactUpdate(r);
    const e = stripJoinedUpdateCols(r);
    return attachContactUpdate(e, u, r.u_any_notes, r.u_any_outreach_notes);
  });

  return { page_number: pageNumber, min_page: 10, max_page: 153, entries };
}

async function getToc(db, q = '') {
  const trimmed = cleanStr(q);
  if (trimmed) {
    const res = await db
      .prepare(`
        SELECT t.*, co.contact_count, co.office_count
        FROM table_of_contents t
        LEFT JOIN companies co ON co.id = t.company_id
        WHERE t.company_name LIKE ?
        ORDER BY t.toc_page ASC, t.entry_order ASC
      `)
      .bind(`%${trimmed}%`)
      .all();
    return res.results;
  }
  const res = await db
    .prepare(`
      SELECT t.*, co.contact_count, co.office_count
      FROM table_of_contents t
      LEFT JOIN companies co ON co.id = t.company_id
      ORDER BY t.toc_page ASC, t.entry_order ASC
    `)
    .all();
  return res.results;
}

async function getNameIndex(db, q = '', letter = '') {
  const where = [];
  const params = [];
  if (cleanStr(q)) {
    where.push('ni.name LIKE ?');
    params.push(`%${cleanStr(q)}%`);
  }
  if (cleanStr(letter)) {
    where.push('UPPER(SUBSTR(ni.name, 1, 1)) = UPPER(?)');
    params.push(cleanStr(letter)[0]);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const stmt = db.prepare(`
    SELECT ni.*, co.name AS company_name, c.title
    FROM name_index ni
    LEFT JOIN contacts c ON c.id = ni.matched_contact_id
    LEFT JOIN companies co ON co.id = c.company_id
    ${whereSql}
    ORDER BY ni.entry_order ASC
  `);
  const res = params.length ? await stmt.bind(...params).all() : await stmt.all();
  return res.results;
}

// ---------------- Mutation Handlers ----------------

async function saveContactUpdate(db, contactId, payload) {
  const exists = await db
    .prepare('SELECT 1 FROM contacts WHERE id = ?')
    .bind(contactId)
    .first();
  if (!exists) throw new HttpError(404, 'Contact not found');

  const status = cleanStr(payload.info_status || 'unverified');
  if (!VALID_STATUS_SET.has(status)) {
    throw new HttpError(400, `Invalid info_status: ${status}`);
  }
  let contacted = payload.contacted ? 1 : 0;
  const contactedAt = cleanStr(payload.contacted_at);
  let contactedOutcome = cleanStr(payload.contacted_outcome);
  if (!VALID_OUTCOMES.has(contactedOutcome)) {
    throw new HttpError(400, `Invalid contacted_outcome: ${contactedOutcome}`);
  }
  if (contactedOutcome && !contacted) contacted = 1;
  if (!contacted) contactedOutcome = '';
  const outdatedCsv = parseOutdatedFields(payload.outdated_fields).join(',');

  const fields = {
    outreach_notes: cleanStr(payload.outreach_notes),
    email_subject: cleanStr(payload.email_subject),
    email_draft: cleanStr(payload.email_draft),
    social_message: cleanStr(payload.social_message),
    updated_company: cleanStr(payload.updated_company),
    updated_title: cleanStr(payload.updated_title),
    updated_region: cleanStr(payload.updated_region),
    updated_phone: cleanStr(payload.updated_phone),
    updated_cell: cleanStr(payload.updated_cell),
    updated_fax: cleanStr(payload.updated_fax),
    updated_email: cleanStr(payload.updated_email),
    updated_yahoo_id: cleanStr(payload.updated_yahoo_id),
    updated_address: cleanStr(payload.updated_address),
    linkedin_url: cleanStr(payload.linkedin_url),
    location: cleanStr(payload.location),
    business_summary: cleanStr(payload.business_summary),
    notes: cleanStr(payload.notes),
  };

  let priority = parseInt(payload.priority ?? 0, 10);
  if (![0, 1, 2, 3, 4].includes(priority)) priority = 0;

  const hasAnyField = Object.values(fields).some(Boolean);
  if (
    status === 'unverified' &&
    contacted === 0 &&
    !contactedAt &&
    !contactedOutcome &&
    !outdatedCsv &&
    !priority &&
    !hasAnyField
  ) {
    await db.prepare('DELETE FROM contact_updates WHERE contact_id = ?').bind(contactId).run();
    return defaultContactUpdate();
  }

  const now = utcNowIso();
  await db
    .prepare(`
      INSERT INTO contact_updates (
        contact_id, info_status, contacted, contacted_at, contacted_outcome, outreach_notes, email_subject, email_draft, social_message, outdated_fields,
        updated_company, updated_title, updated_region,
        updated_phone, updated_cell, updated_fax,
        updated_email, updated_yahoo_id, updated_address,
        linkedin_url, location, priority, business_summary, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(contact_id) DO UPDATE SET
        info_status = excluded.info_status,
        contacted = excluded.contacted,
        contacted_at = excluded.contacted_at,
        contacted_outcome = excluded.contacted_outcome,
        outreach_notes = excluded.outreach_notes,
        email_subject = excluded.email_subject,
        email_draft = excluded.email_draft,
        social_message = excluded.social_message,
        outdated_fields = excluded.outdated_fields,
        updated_company = excluded.updated_company,
        updated_title = excluded.updated_title,
        updated_region = excluded.updated_region,
        updated_phone = excluded.updated_phone,
        updated_cell = excluded.updated_cell,
        updated_fax = excluded.updated_fax,
        updated_email = excluded.updated_email,
        updated_yahoo_id = excluded.updated_yahoo_id,
        updated_address = excluded.updated_address,
        linkedin_url = excluded.linkedin_url,
        location = excluded.location,
        priority = excluded.priority,
        business_summary = excluded.business_summary,
        notes = excluded.notes,
        updated_at = excluded.updated_at
    `)
    .bind(
      contactId,
      status,
      contacted,
      contactedAt,
      contactedOutcome,
      fields.outreach_notes,
      fields.email_subject,
      fields.email_draft,
      fields.social_message,
      outdatedCsv,
      fields.updated_company,
      fields.updated_title,
      fields.updated_region,
      fields.updated_phone,
      fields.updated_cell,
      fields.updated_fax,
      fields.updated_email,
      fields.updated_yahoo_id,
      fields.updated_address,
      fields.linkedin_url,
      fields.location,
      priority,
      fields.business_summary,
      fields.notes,
      now,
    )
    .run();

  const row = await db
    .prepare('SELECT * FROM contact_updates WHERE contact_id = ?')
    .bind(contactId)
    .first();
  return formatContactUpdate(row);
}

async function saveCompanyUpdate(db, companyId, payload) {
  const exists = await db
    .prepare('SELECT 1 FROM companies WHERE id = ?')
    .bind(companyId)
    .first();
  if (!exists) throw new HttpError(404, 'Company not found');

  const status = cleanStr(payload.info_status || 'unverified');
  if (!VALID_STATUS_SET.has(status)) {
    throw new HttpError(400, `Invalid info_status: ${status}`);
  }
  const updatedName = cleanStr(payload.updated_name);
  const updatedWebsite = cleanStr(payload.updated_website);
  const updatedInfo = cleanStr(payload.updated_info);
  const businessSummary = cleanStr(payload.business_summary);
  const notes = cleanStr(payload.notes);

  if (
    status === 'unverified' &&
    !updatedName &&
    !updatedWebsite &&
    !updatedInfo &&
    !businessSummary &&
    !notes
  ) {
    await db.prepare('DELETE FROM company_updates WHERE company_id = ?').bind(companyId).run();
    return defaultCompanyUpdate();
  }

  const now = utcNowIso();
  await db
    .prepare(`
      INSERT INTO company_updates (
        company_id, info_status, updated_name, updated_website, updated_info, business_summary, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(company_id) DO UPDATE SET
        info_status = excluded.info_status,
        updated_name = excluded.updated_name,
        updated_website = excluded.updated_website,
        updated_info = excluded.updated_info,
        business_summary = excluded.business_summary,
        notes = excluded.notes,
        updated_at = excluded.updated_at
    `)
    .bind(companyId, status, updatedName, updatedWebsite, updatedInfo, businessSummary, notes, now)
    .run();

  const row = await db
    .prepare('SELECT * FROM company_updates WHERE company_id = ?')
    .bind(companyId)
    .first();
  return formatCompanyUpdate(row);
}

async function saveOfficeUpdate(db, officeId, payload) {
  const exists = await db
    .prepare('SELECT 1 FROM offices WHERE id = ?')
    .bind(officeId)
    .first();
  if (!exists) throw new HttpError(404, 'Office not found');

  const status = cleanStr(payload.info_status || 'unverified');
  if (!VALID_STATUS_SET.has(status)) {
    throw new HttpError(400, `Invalid info_status: ${status}`);
  }
  const updatedAddress = cleanStr(payload.updated_address);
  const notes = cleanStr(payload.notes);

  if (status === 'unverified' && !updatedAddress && !notes) {
    await db.prepare('DELETE FROM office_updates WHERE office_id = ?').bind(officeId).run();
    return defaultOfficeUpdate();
  }

  const now = utcNowIso();
  await db
    .prepare(`
      INSERT INTO office_updates (
        office_id, info_status, updated_address, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(office_id) DO UPDATE SET
        info_status = excluded.info_status,
        updated_address = excluded.updated_address,
        notes = excluded.notes,
        updated_at = excluded.updated_at
    `)
    .bind(officeId, status, updatedAddress, notes, now)
    .run();

  const row = await db
    .prepare('SELECT * FROM office_updates WHERE office_id = ?')
    .bind(officeId)
    .first();
  return formatOfficeUpdate(row);
}

// ---------------- Map & Trips Handlers ----------------

async function officesForMap(db) {
  const [officesRes, contactsRes, geoRes] = await db.batch([
    db.prepare(`
      SELECT o.id, o.company_id, o.full_address, o.city, o.state_province, o.country,
             co.name AS company_name,
             COALESCE(ou.info_status, 'unverified') AS office_status,
             COALESCE(ou.updated_address, '') AS office_updated_address,
             COALESCE(cu.updated_name, '') AS company_now,
             COALESCE(cu.info_status, 'unverified') AS company_status
      FROM offices o
      JOIN companies co ON co.id = o.company_id
      LEFT JOIN office_updates ou ON ou.office_id = o.id
      LEFT JOIN company_updates cu ON cu.company_id = o.company_id
      ORDER BY co.name COLLATE NOCASE, o.id
    `),
    db.prepare(`
      SELECT c.id, c.office_id, c.full_name, c.title, c.phone, c.cell, c.email,
             COALESCE(u.info_status, 'unverified') AS status,
             COALESCE(u.contacted, 0) AS contacted,
             COALESCE(u.updated_company, '') AS now_company,
             COALESCE(u.updated_title, '') AS now_title,
             COALESCE(u.updated_region, '') AS now_region,
             COALESCE(NULLIF(u.updated_phone, ''), COALESCE(u.updated_cell, '')) AS now_phone,
             COALESCE(u.updated_email, '') AS now_email
      FROM contacts c
      LEFT JOIN contact_updates u ON u.contact_id = c.id
      WHERE c.office_id IS NOT NULL
      ORDER BY c.page_number, c.entry_order
    `),
    db.prepare('SELECT address, lat, lon, precision FROM geocodes'),
  ]);

  const geoMap = new Map(geoRes.results.map((g) => [g.address, g]));
  const byOffice = new Map();
  for (const c of contactsRes.results) {
    let list = byOffice.get(c.office_id);
    if (!list) {
      list = [];
      byOffice.set(c.office_id, list);
    }
    list.push({
      id: c.id,
      name: c.full_name,
      title: c.title || '',
      status: c.status,
      contacted: Boolean(c.contacted),
      phone: c.phone || '',
      cell: c.cell || '',
      email: c.email || '',
      now_company: c.now_company,
      now_title: c.now_title,
      now_region: c.now_region,
      now_phone: c.now_phone,
      now_email: c.now_email,
    });
  }

  let pending = 0;
  const offices = officesRes.results.map((o) => {
    const current = cleanStr(o.office_updated_address);
    const shown = current || o.full_address;
    const normShown = normalizeAddress(shown);
    const g = geoMap.get(normShown);
    if (!g) pending += 1;
    let city, state, country;
    if (current) {
      [city, state] = cityState(current);
      country = countryOf(current);
    } else {
      city = o.city || '';
      state = o.state_province || '';
      country = o.country || '';
    }
    const people = byOffice.get(o.id) || [];
    let here = 0;
    let unchecked = 0;
    for (const p of people) {
      if (p.status === 'up_to_date') here += 1;
      else if (p.status === 'unverified') unchecked += 1;
    }
    return {
      id: o.id,
      company_id: o.company_id,
      company_name: o.company_name,
      company_now: o.company_now,
      company_status: o.company_status,
      status: o.office_status,
      address: normShown,
      address_2014: normalizeAddress(o.full_address),
      moved: Boolean(current),
      city,
      state: stateCode(state),
      country,
      lat: g ? g.lat : null,
      lon: g ? g.lon : null,
      precision: g ? g.precision : 'pending',
      contacts: people,
      here,
      unchecked,
    };
  });

  return { offices, pending };
}

async function locateMissingOffices(db, limit = 5) {
  const [officesRes, geoRes] = await db.batch([
    db.prepare(`
      SELECT o.full_address, COALESCE(ou.updated_address, '') AS updated_address
      FROM offices o
      LEFT JOIN office_updates ou ON ou.office_id = o.id
    `),
    db.prepare('SELECT address FROM geocodes'),
  ]);
  const cached = new Set(geoRes.results.map((g) => g.address));
  const missing = [];
  for (const o of officesRes.results) {
    const key = normalizeAddress(cleanStr(o.updated_address) || o.full_address);
    if (key && !cached.has(key) && !missing.includes(key)) missing.push(key);
  }
  const cap = Math.max(1, Math.min(Number(limit) || 5, 10));
  let done = 0;
  for (const key of missing.slice(0, cap)) {
    await geocodeCached(db, key);
    done += 1;
  }
  return { located: done, remaining: missing.length - done };
}

function formatTripRow(r) {
  return {
    id: r.id,
    name: r.name,
    data: JSON.parse(r.data),
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

function cleanTrip(body) {
  const name = cleanStr(body?.name).slice(0, 120) || 'Untitled trip';
  const data = body?.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new HttpError(400, 'Trip data must be an object');
  }
  return [name, JSON.stringify(data)];
}

// ---------------- Static Asset Proxy (Authenticated Only) ----------------

async function serveDirectoryAsset(request, env, internalRelPath, isHtml = false) {
  if (!env.ASSETS || typeof env.ASSETS.fetch !== 'function') {
    return new Response('Assets unavailable', { status: 503, headers: BASE_PRIVATE_HEADERS });
  }
  // Reject path traversal
  if (internalRelPath.includes('..') || internalRelPath.includes('\\')) {
    return new Response('Not found', { status: 404, headers: BASE_PRIVATE_HEADERS });
  }
  const assetUrl = new URL(request.url);
  assetUrl.pathname = `/_crude-directory/${internalRelPath}`;
  assetUrl.search = '';
  const assetReq = new Request(assetUrl.toString(), { method: request.method });
  const res = await env.ASSETS.fetch(assetReq);
  if (!res.ok) {
    return new Response('Not found', { status: 404, headers: BASE_PRIVATE_HEADERS });
  }
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(BASE_PRIVATE_HEADERS)) headers.set(k, v);
  if (isHtml) {
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Content-Security-Policy', PAGE_CSP);
  }
  return new Response(request.method === 'HEAD' ? null : res.body, {
    status: res.status,
    headers,
  });
}

// ---------------- Main Authenticated Entry Point ----------------

export async function crudeDirectory(request, env, ctx) {
  const url = new URL(request.url);
  const method = request.method;
  const sub = url.pathname.slice(DIRECTORY_BASE.length) || '/';

  // CSRF / Origin check for all mutating requests
  if (method !== 'GET' && method !== 'HEAD') {
    if (request.headers.get('Origin') !== url.origin) {
      return jsonResponse({ error: 'Cross-origin request rejected' }, 403);
    }
  }

  // Static UI routes
  if (sub === '/' || sub === '/index.html') {
    if (method !== 'GET' && method !== 'HEAD') {
      return new Response('Method not allowed', {
        status: 405,
        headers: { ...BASE_PRIVATE_HEADERS, Allow: 'GET, HEAD' },
      });
    }
    return serveDirectoryAsset(request, env, 'index.html', true);
  }

  if (sub.startsWith('/static/')) {
    if (method !== 'GET' && method !== 'HEAD') {
      return new Response('Method not allowed', {
        status: 405,
        headers: { ...BASE_PRIVATE_HEADERS, Allow: 'GET, HEAD' },
      });
    }
    const rel = sub.slice('/static/'.length);
    if (!rel) return new Response('Not found', { status: 404, headers: BASE_PRIVATE_HEADERS });
    return serveDirectoryAsset(request, env, rel, false);
  }

  // API routes require CRUDE_DIR D1 binding
  if (!sub.startsWith('/api/')) {
    return new Response('Not found', { status: 404, headers: BASE_PRIVATE_HEADERS });
  }
  const db = env.CRUDE_DIR;
  if (!db) {
    return jsonResponse({ error: 'Directory database not configured' }, 503);
  }

  const qs = Object.fromEntries(url.searchParams.entries());

  try {
    if (method === 'GET') {
      if (sub === '/api/overview') return jsonResponse(await getOverview(db));
      if (sub === '/api/facets') return jsonResponse(await getFacets(db));
      if (sub === '/api/search') {
        return jsonResponse(await quickSearch(db, qs.q || '', parseInt(qs.limit || '6', 10)));
      }
      if (sub === '/api/contacts') return jsonResponse(await listContacts(db, qs));
      if (sub === '/api/export/contacts.csv') {
        const res = await listContacts(
          db,
          { ...qs, page: '1', per_page: '2000' },
          { fullText: true },
        );
        const csv = buildContactsCsv(res.items);
        return new Response(csv, {
          status: 200,
          headers: {
            ...BASE_PRIVATE_HEADERS,
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="crude_oil_directory_2014_contacts.csv"',
          },
        });
      }

      let m = sub.match(/^\/api\/contacts\/(\d+)$/);
      if (m) {
        const data = await getContactDetail(db, parseInt(m[1], 10));
        return data ? jsonResponse(data) : jsonResponse({ error: 'Contact not found' }, 404);
      }

      if (sub === '/api/companies') return jsonResponse(await listCompanies(db, qs));
      m = sub.match(/^\/api\/companies\/(\d+)$/);
      if (m) {
        const data = await getCompanyDetail(db, parseInt(m[1], 10));
        return data ? jsonResponse(data) : jsonResponse({ error: 'Company not found' }, 404);
      }

      if (sub === '/api/offices') return jsonResponse(await listOffices(db, qs));
      m = sub.match(/^\/api\/offices\/(\d+)$/);
      if (m) {
        const data = await getOfficeDetail(db, parseInt(m[1], 10));
        return data ? jsonResponse(data) : jsonResponse({ error: 'Office not found' }, 404);
      }

      m = sub.match(/^\/api\/pages\/(\d+)$/);
      if (m) {
        const data = await getBookPage(db, parseInt(m[1], 10));
        return data
          ? jsonResponse(data)
          : jsonResponse({ error: 'Page out of range (10-153)' }, 404);
      }

      if (sub === '/api/toc') return jsonResponse({ items: await getToc(db, qs.q || '') });
      if (sub === '/api/index') {
        return jsonResponse({ items: await getNameIndex(db, qs.q || '', qs.letter || '') });
      }

      if (sub === '/api/map/offices') return jsonResponse(await officesForMap(db));
      if (sub === '/api/map/geocode') {
        const q = cleanStr(qs.q);
        if (q.length < 3) throw new HttpError(400, 'Type an address or place name');
        const g = await geocodeCached(db, q);
        if (g.precision === 'failed') {
          return jsonResponse({ error: 'Could not find that address' }, 404);
        }
        return jsonResponse({
          address: g.address,
          lat: g.lat,
          lon: g.lon,
          precision: g.precision,
        });
      }
      if (sub === '/api/trips') {
        const res = await db
          .prepare('SELECT * FROM trips ORDER BY updated_at DESC, id DESC')
          .all();
        return jsonResponse({ items: res.results.map(formatTripRow) });
      }
      return jsonResponse({ error: 'Not found' }, 404);
    }

    if (method === 'PUT') {
      const body = await readJsonBody(request);
      let m = sub.match(/^\/api\/contacts\/(\d+)\/updates$/);
      if (m) {
        const cid = parseInt(m[1], 10);
        const saved = await saveContactUpdate(db, cid, body);
        if (ctx && typeof ctx.waitUntil === 'function') {
          ctx.waitUntil(ensureContactGeocode(db, saved));
        }
        return jsonResponse({ contact_id: cid, user_update: saved });
      }
      m = sub.match(/^\/api\/companies\/(\d+)\/updates$/);
      if (m) {
        const cid = parseInt(m[1], 10);
        const saved = await saveCompanyUpdate(db, cid, body);
        return jsonResponse({ company_id: cid, user_update: saved });
      }
      m = sub.match(/^\/api\/offices\/(\d+)\/updates$/);
      if (m) {
        const oid = parseInt(m[1], 10);
        const saved = await saveOfficeUpdate(db, oid, body);
        return jsonResponse({ office_id: oid, user_update: saved });
      }
      m = sub.match(/^\/api\/trips\/(\d+)$/);
      if (m) {
        const tid = parseInt(m[1], 10);
        const [name, dataJson] = cleanTrip(body);
        const res = await db
          .prepare('UPDATE trips SET name = ?, data = ?, updated_at = ? WHERE id = ?')
          .bind(name, dataJson, utcNowIso(), tid)
          .run();
        if (!res.meta?.changes) return jsonResponse({ error: 'Trip not found' }, 404);
        const row = await db.prepare('SELECT * FROM trips WHERE id = ?').bind(tid).first();
        return jsonResponse(formatTripRow(row));
      }
      return jsonResponse({ error: 'Unknown update endpoint' }, 404);
    }

    if (method === 'POST') {
      const body = await readJsonBody(request);
      if (sub === '/api/map/locate-missing') {
        return jsonResponse(await locateMissingOffices(db, body.limit ?? 5));
      }
      if (sub === '/api/trips') {
        const [name, dataJson] = cleanTrip(body);
        const now = utcNowIso();
        const res = await db
          .prepare('INSERT INTO trips (name, data, created_at, updated_at) VALUES (?, ?, ?, ?)')
          .bind(name, dataJson, now, now)
          .run();
        const tid = Number(res.meta?.last_row_id ?? res.meta?.lastInsertRowid);
        const row = await db.prepare('SELECT * FROM trips WHERE id = ?').bind(tid).first();
        return jsonResponse(formatTripRow(row));
      }
      return jsonResponse({ error: 'Unknown endpoint' }, 404);
    }

    if (method === 'DELETE') {
      let m = sub.match(/^\/api\/contacts\/(\d+)\/updates$/);
      if (m) {
        const cid = parseInt(m[1], 10);
        await db.prepare('DELETE FROM contact_updates WHERE contact_id = ?').bind(cid).run();
        return jsonResponse({ contact_id: cid, user_update: defaultContactUpdate() });
      }
      m = sub.match(/^\/api\/companies\/(\d+)\/updates$/);
      if (m) {
        const cid = parseInt(m[1], 10);
        await db.prepare('DELETE FROM company_updates WHERE company_id = ?').bind(cid).run();
        return jsonResponse({ company_id: cid, user_update: defaultCompanyUpdate() });
      }
      m = sub.match(/^\/api\/offices\/(\d+)\/updates$/);
      if (m) {
        const oid = parseInt(m[1], 10);
        await db.prepare('DELETE FROM office_updates WHERE office_id = ?').bind(oid).run();
        return jsonResponse({ office_id: oid, user_update: defaultOfficeUpdate() });
      }
      m = sub.match(/^\/api\/trips\/(\d+)$/);
      if (m) {
        const tid = parseInt(m[1], 10);
        await db.prepare('DELETE FROM trips WHERE id = ?').bind(tid).run();
        return jsonResponse({ deleted: tid });
      }
      return jsonResponse({ error: 'Unknown delete endpoint' }, 404);
    }

    return jsonResponse({ error: 'Method not allowed' }, 405);
  } catch (err) {
    if (err instanceof HttpError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    console.error(
      JSON.stringify({
        service: 'crude-directory',
        method,
        path: sub,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return jsonResponse({ error: 'Internal server error' }, 500);
  }
}
