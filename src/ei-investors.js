import { outreachRecords, sourceLink } from './ei-outreach.js';

function roundsLabel(rounds) {
  return rounds.split('|').filter(Boolean).join(' · ') || 'Undisclosed';
}

const investors = {
  tab: 'investors',
  table: 'ei_outreach_investor',
  sentProduct: 'ei-investors',
  defaultSort: 'rank',
  singular: 'investor',
  plural: 'investors',
  unavailable: 'Investor connections are unavailable.',
  placeholder: 'Name, firm, focus, or introduction',
  columns: [
    ['rank', 'Priority'],
    ['name', 'Investor'],
    ['connection_distance', 'Distance', 'connection', true],
    ['firm', 'Firm or group'],
    ['check_min', 'Typical check', 'check_size', true],
    ['rounds', 'Rounds'],
    ['area', 'Austin area'],
  ],
  filters: [
    ['connection', 'Connection'], ['investor_type', 'Investor type'],
    ['rounds', 'Round', true], ['area', 'Area'],
  ],
  searchFields: [
    'name', 'firm', 'investor_type', 'area', 'area_note', 'connection',
    'connection_note', 'check_size', 'rounds', 'thesis',
  ],
  display: (key, value) => key === 'rounds' ? roundsLabel(value) : value,
  fields: (investor) => [
    ['Connection', investor.connection, investor.connection_note],
    ['Contact books', investor.contact_note],
    ['Firm or group', investor.firm, investor.investor_type],
    ['Investment focus', investor.thesis],
    ['Typical check', investor.check_size, investor.check_note],
    ['Rounds', roundsLabel(investor.rounds)],
    ['Austin area', investor.area, investor.area_note],
  ],
  links: (investor) => {
    const links = JSON.parse(investor.sources).map(({ url, label }) => sourceLink(url, label));
    return [sourceLink(investor.linkedin_url, 'LinkedIn'), ...links].join('');
  },
};

export function investorsView(url, db, accountId, prospects) {
  return outreachRecords(url, db, accountId, investors, prospects);
}
