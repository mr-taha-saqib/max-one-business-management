import type {
  Activity, Company, Dataset, DocumentRow, Notification, Priority, Profile, Project, ProjectEntry,
  ProjectStatus, Report, Section, Task, TaskStatus, Transaction,
} from './types';

/** Fictional demo data. Dates are relative to the reference day, so the workspace always looks current. */

const uid = (group: number, n: number) =>
  `00000000-0000-4000-8000-${String(group * 100_000 + n).padStart(12, '0')}`;

function random(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export const SECTION_SEED: Omit<Section, 'updated_at' | 'lead_id'>[] = [
  ['construction', 'Construction', 'Budownictwo', 'Building sites, fit-outs and civil works', 'Budowy, wykończenia i roboty inżynieryjne'],
  ['real-estate', 'Real estate', 'Nieruchomości', 'Acquisition, leasing and property management', 'Zakup, najem i zarządzanie nieruchomościami'],
  ['logistics', 'Logistics', 'Logistyka', 'Fleet, warehousing and freight', 'Flota, magazyny i spedycja'],
  ['retail', 'Retail', 'Handel', 'Stores, e-commerce and purchasing', 'Sklepy, e-commerce i zakupy'],
  ['hospitality', 'Hospitality', 'Hotelarstwo', 'Hotels, restaurants and events', 'Hotele, restauracje i wydarzenia'],
  ['technology', 'Technology', 'Technologia', 'Software, data and internal systems', 'Oprogramowanie, dane i systemy wewnętrzne'],
  ['energy', 'Energy', 'Energetyka', 'Solar farms, storage and grid work', 'Farmy słoneczne, magazyny energii i sieci'],
  ['consulting', 'Consulting', 'Doradztwo', 'Advisory work for outside clients', 'Usługi doradcze dla klientów zewnętrznych'],
].map(([slug, name_en, name_pl, description_en, description_pl], i) => ({
  id: `00000000-0000-4000-8000-0000000001${String(i + 1).padStart(2, '0')}`,
  slug: slug!, position: i + 1, name_en: name_en!, name_pl: name_pl!,
  description_en: description_en!, description_pl: description_pl!,
}));

const COMPANY = (n: number) => uid(2, n);
const PERSON = (n: number) => uid(3, n);
const PROJECT = (n: number) => uid(4, n);

export const DEMO_USERS = { admin: PERSON(1), manager: PERSON(2), employee: PERSON(6) } as const;

export function createSeed(referenceDay: string): Dataset {
  const rnd = random(2026);
  const [ry = 2026, rm = 1, rd = 1] = referenceDay.split('-').map(Number);
  const day = (offset: number) => {
    const d = new Date(Date.UTC(ry, rm - 1, rd + offset));
    return d.toISOString().slice(0, 10);
  };
  const at = (offset: number, hour = 9) => `${day(offset)}T${String(hour).padStart(2, '0')}:15:00.000Z`;
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]!;
  const base = (id: string, offset: number) => ({ id, created_at: at(offset), updated_at: at(offset) });

  const companies: Company[] = [
    ['Norda Build', 'Norda Build Sp. z o.o.', '583-000-10-01', 'Construction and property', 'ul. Wzorcowa 14', 'Gdańsk', 'office@norda.example', '+48 58 555 01 10'],
    ['Baltic Route', 'Baltic Route Logistics Sp. z o.o.', '586-000-10-02', 'Transport and warehousing', 'ul. Przykładowa 3', 'Gdynia', 'dispatch@balticroute.example', '+48 58 555 01 20'],
    ['Lumen Energia', 'Lumen Energia S.A.', '778-000-10-03', 'Renewable energy', 'ul. Wzorcowa 88', 'Poznań', 'kontakt@lumen.example', '+48 61 555 01 30'],
    ['Stary Młyn', 'Stary Młyn Hospitality Sp. z o.o.', '675-000-10-04', 'Hotels and retail', 'ul. Przykładowa 21', 'Kraków', 'recepcja@starymlyn.example', '+48 12 555 01 40'],
    ['Holdwise Group', 'Holdwise Group S.A.', '525-000-10-05', 'Group services and advisory', 'ul. Wzorcowa 1', 'Warszawa', 'office@holdwise.example', '+48 22 555 01 50'],
  ].map((c, i) => ({
    ...base(COMPANY(i + 1), -900 + i * 40),
    name: c[0]!, legal_name: c[1]!, tax_id: c[2]!, industry: c[3]!, address: c[4]!, city: c[5]!, email: c[6]!, phone: c[7]!,
  }));

  const people: [string, string, Profile['role'], number[]][] = [
    ['Maksymilian Nowak', 'President', 'admin', [1, 2, 3, 4, 5]],
    ['Katarzyna Wójcik', 'Director of construction', 'manager', [1, 5]],
    ['Tomasz Lewandowski', 'Head of logistics', 'manager', [2]],
    ['Agnieszka Kamińska', 'Energy programme lead', 'manager', [3, 5]],
    ['Paweł Zieliński', 'General manager, hotels', 'manager', [4]],
    ['Zofia Dąbrowska', 'Site engineer', 'employee', [1]],
    ['Jakub Mazur', 'Cost estimator', 'employee', [1]],
    ['Oliwia Krawczyk', 'Fleet coordinator', 'employee', [2]],
    ['Michał Piotrowski', 'Warehouse supervisor', 'employee', [2]],
    ['Natalia Grabowska', 'Electrical engineer', 'employee', [3]],
    ['Filip Pawlak', 'Software developer', 'employee', [3, 5]],
    ['Hanna Michalska', 'Marketing specialist', 'employee', [4]],
    ['Szymon Król', 'Business analyst', 'employee', [5]],
  ];
  const profiles: Profile[] = people.map(([full_name, title, role, cs], i) => ({
    ...base(PERSON(i + 1), -800 + i * 30),
    user_id: null, full_name, title, role, active: true,
    email: `${full_name.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(' ', '.')}@holdwise.example`,
    phone: `+48 600 555 1${String(i + 1).padStart(2, '0')}`,
    company_ids: cs.map(COMPANY),
  }));

  const sections: Section[] = SECTION_SEED.map((s, i) => ({
    ...s, updated_at: at(-400), lead_id: PERSON([2, 2, 3, 5, 5, 4, 4, 1][i]!),
  }));

  // name, description, company, section, manager, members, status, priority, start, due, budget (k), monthly income (k), monthly cost (k)
  type P = [string, string, number, number, number, number[], ProjectStatus, Priority, number, number, number, number, number];
  const projectRows: P[] = [
    ['Harbour Offices, phase 2', 'Six-storey office building on the Gdańsk waterfront. Shell complete, installations under way.', 1, 1, 2, [6, 7], 'active', 'critical', -240, 74, 8400, 742, 588],
    ['Primary school in Pruszcz', 'Public tender: 14 classrooms, gym and car park for the municipality.', 1, 1, 2, [6], 'active', 'high', -120, 190, 5200, 418, 352],
    ['Oliwa apartments sale', 'Sale of the last 18 of 64 apartments, including fit-out options for buyers.', 1, 2, 2, [7], 'active', 'medium', -300, 38, 900, 365, 121],
    ['Tenant portfolio review', 'Renegotiate leases that expire next year and set new index clauses.', 1, 2, 2, [7], 'planned', 'low', 12, 130, 140, 0, 0],
    ['Fleet renewal, 24 trucks', 'Replace Euro 5 tractors with leased Euro 6 units and sell the old ones.', 2, 3, 3, [8], 'active', 'high', -90, 21, 3100, 96, 178],
    ['Gdynia cross-dock', 'New 4,200 m² cross-dock next to the container terminal.', 2, 3, 3, [8, 9], 'active', 'critical', -200, 58, 4600, 531, 402],
    ['Online store relaunch', 'New shop platform with same-day pickup from both Kraków stores.', 4, 4, 5, [12], 'active', 'high', -75, 16, 420, 156, 94],
    ['Regional supplier programme', 'Direct contracts with 30 local food producers.', 4, 4, 5, [12], 'on_hold', 'low', -160, 95, 180, 41, 29],
    ['Mill hotel renovation', 'Renovation of 46 rooms and the restaurant. The hotel stays partly open.', 4, 5, 5, [12], 'active', 'critical', -150, 44, 3800, 148, 331],
    ['Conference season', 'Packages and sales plan for corporate events in spring.', 4, 5, 5, [12], 'planned', 'medium', 6, 110, 210, 0, 0],
    ['Group data platform', 'One reporting database for all companies, fed nightly from accounting.', 5, 6, 4, [11, 13], 'active', 'high', -110, 62, 760, 118, 82],
    ['Driver mobile app', 'Delivery confirmations, photos and routes on the driver’s phone.', 5, 6, 4, [11], 'completed', 'medium', -280, -24, 340, 64, 38],
    ['Solar farm Września', '12 MWp ground-mounted farm. Panels delivered, grid connection pending.', 3, 7, 4, [10], 'active', 'critical', -210, 87, 9800, 684, 517],
    ['Battery storage pilot', 'A 2 MWh container unit to test evening peak trading.', 3, 7, 4, [10, 11], 'active', 'medium', -60, 140, 2400, 92, 137],
    ['Cost audit, food producer', 'Eight-week operational audit for an outside client.', 5, 8, 1, [13], 'active', 'medium', -35, 19, 160, 88, 24],
    ['Succession plan, family firm', 'Governance and ownership transfer plan for a second-generation business.', 5, 8, 1, [13], 'completed', 'low', -220, -48, 120, 47, 19],
  ];
  const doneShare = [0.7, 0.4, 0.8, 0, 0.6, 0.6, 0.75, 0.3, 0.5, 0, 0.45, 1, 0.6, 0.25, 0.6, 1];

  const taskTitles: string[][] = [
    ['Approve façade samples', 'Sign off sprinkler installation', 'Close level 4 inspection notes', 'Order lift control units', 'Update the site safety plan'],
    ['Pour gym foundation', 'Submit monthly progress to the municipality', 'Select window supplier', 'Confirm crane schedule', 'Soil report addendum'],
    ['Prepare show apartment 5B', 'Send price list to agents', 'Finalise parking allocation', 'Sign two reservation agreements', 'Photograph penthouse units'],
    ['List leases expiring next year', 'Benchmark office rents in Gdańsk', 'Draft index clause'],
    ['Compare three leasing offers', 'Sell first eight tractors', 'Book driver training', 'Update fleet insurance', 'Install toll units'],
    ['Finish dock levellers 1 to 6', 'Fire safety acceptance', 'Hire night shift team', 'Connect the warehouse system', 'Lay yard asphalt'],
    ['Import product catalogue', 'Test payment flows', 'Write delivery terms', 'Launch campaign brief'],
    ['Shortlist producers', 'Agree quality standard', 'Plan tasting day'],
    ['Finish rooms on floor 2', 'Replace kitchen ventilation', 'Choose restaurant furniture', 'Update the booking calendar', 'Conservation officer visit'],
    ['Set package prices', 'Photograph conference rooms', 'Contact last year’s clients'],
    ['Map ledger accounts', 'Build nightly import', 'Design management report', 'Access rights review', 'Load two years of history'],
    ['Release to all drivers', 'Collect first-week feedback', 'Hand over support guide'],
    ['Submit grid connection papers', 'Mount rows 40 to 62', 'Test inverter station 2', 'Fence the northern plot', 'Agree the maintenance contract'],
    ['Choose container supplier', 'Model peak trading income', 'Permit application', 'Prepare the concrete pad'],
    ['Interview production managers', 'Collect energy invoices', 'Draft savings list', 'Present first findings'],
    ['Deliver final report', 'Workshop with the family', 'Close invoice'],
  ];

  const projects: Project[] = projectRows.map((p, i) => ({
    ...base(PROJECT(i + 1), p[8]),
    updated_at: at(-(i % 7)),
    name: p[0], description: p[1], company_id: COMPANY(p[2]), section_id: sections[p[3] - 1]!.id,
    manager_id: PERSON(p[4]), member_ids: p[5].map(PERSON), status: p[6], priority: p[7],
    start_date: day(p[8]), due_date: day(p[9]), budget: p[10] * 1000,
    auto_progress: i % 3 !== 0, progress: Math.round(doneShare[i]! * 100),
  }));

  let n = 0;
  const tasks: Task[] = projectRows.flatMap((p, i) => {
    const titles = taskTitles[i]!;
    const done = Math.round(titles.length * doneShare[i]!);
    return titles.map((title, k): Task => {
      const status: TaskStatus = k < done ? 'done' : k === done && p[6] === 'active' ? 'in_progress' : 'todo';
      const due = status === 'done' ? -(done - k) * 6 - (i % 5) : (k - done) * 6 + (i % 6) - 1;
      const people_ = [...p[5], p[4]];
      return {
        ...base(uid(5, ++n), Math.max(p[8], -60) - 5),
        project_id: PROJECT(i + 1), title, status,
        assignee_id: PERSON(people_[k % people_.length]!),
        priority: k === done ? p[7] : pick(['low', 'medium', 'high'] as const),
        due_date: p[6] === 'planned' ? day(p[8] + 10 + k * 9) : day(due),
        completed_at: status === 'done' ? at(Math.min(due + 1, -1), 14) : null,
      };
    });
  });

  // project, kind, title, body, author, days ago, status, decided by
  type E = [number, ProjectEntry['kind'], string, string, number, number, ProjectEntry['status']?, number?];
  const entryRows: E[] = [
    [1, 'approval', 'Change order: triple glazing, floors 4 to 6', 'Adds PLN 186,000. The tenant covers 60 percent. The supplier holds the price until Friday.', 6, 1, 'pending'],
    [1, 'decision', 'Keep the original lift supplier', 'A switch saves 4 percent but delays handover by five weeks.', 2, 9],
    [1, 'note', 'Level 3 passed inspection', 'Two minor remarks on cable trays, fixed the same day.', 6, 4],
    [2, 'approval', 'Extra soil stabilisation', 'The survey found a soft layer under the gym. Cost PLN 74,500.', 6, 3, 'approved', 2],
    [2, 'note', 'Municipality visit went well', 'They asked for a photo report every two weeks.', 6, 6],
    [3, 'decision', 'Include parking in the price of 3-room units', 'Agents report this is the main objection from buyers.', 2, 14],
    [5, 'approval', 'Sign the leasing contract with option B', 'Lowest total cost over 48 months, service included.', 8, 2, 'pending'],
    [6, 'note', 'Asphalt delivery moved by two days', 'Rain forecast. No effect on the opening date.', 9, 2],
    [6, 'decision', 'Open with one shift, add the second in week 4', 'Volumes in the first month do not justify two shifts.', 3, 11],
    [7, 'approval', 'Launch campaign budget, PLN 48,000', 'Search, social and local radio for three weeks.', 12, 1, 'pending'],
    [9, 'note', 'Beams in rooms 21 to 24 need replacing', 'Conservation officer agreed to oak replacements.', 12, 5],
    [9, 'approval', 'Close the restaurant for ten days', 'Shortens the ventilation work by three weeks.', 12, 8, 'rejected', 5],
    [11, 'decision', 'Load two years of history, not five', 'Older data has inconsistent account codes.', 4, 13],
    [13, 'approval', 'Second crew for panel mounting', 'Brings the schedule back by 12 days. Cost PLN 96,000.', 10, 2, 'pending'],
    [13, 'note', 'Grid operator confirmed the document list', 'One attachment is missing, due next week.', 10, 3],
    [15, 'note', 'Client shared 12 months of energy invoices', 'First look: night-time use is 30 percent above plan.', 13, 2],
  ];
  const project_entries: ProjectEntry[] = entryRows.map(([p, kind, title, body, author, ago, status, by], i) => ({
    ...base(uid(6, i + 1), -ago),
    project_id: PROJECT(p), kind, title, body, author_id: PERSON(author),
    status: status ?? null, decided_by: by ? PERSON(by) : null, decided_at: by ? at(-ago + 1, 8) : null,
  }));

  const clients = ['Portowa Invest', 'Gmina Przykład', 'Hurtownia Delta', 'Grupa Orion', 'Kawiarnie Północ', 'Fundacja Most', 'Agro Wzorzec', 'Klient detaliczny'];
  const suppliers = ['Beton Serwis', 'Elektro Plus', 'Hydro Montaż', 'Stal Hurt', 'Flota Leasing', 'Biuro Media', 'Chmura IT', 'Paliwa Trasa'];
  const incomeCategory = ['services', 'rent', 'services', 'sales', 'sales', 'services', 'sales', 'services'];
  const costCategories = [
    ['materials', 'subcontractors'], ['marketing', 'subcontractors'], ['transport', 'materials'], ['materials', 'marketing'],
    ['subcontractors', 'materials'], ['software', 'subcontractors'], ['materials', 'subcontractors'], ['office', 'transport'],
  ];
  let tx = 0;
  const transactions: Transaction[] = [];
  const addTx = (offset: number, row: Omit<Transaction, 'id' | 'created_at' | 'updated_at' | 'occurred_on'>) => {
    if (offset > 0) return;
    transactions.push({ ...base(uid(7, ++tx), offset), occurred_on: day(offset), ...row });
  };
  for (let m = 12; m >= 0; m--) {
    const start = -30 * m - 4;
    const season = 1 + 0.16 * Math.sin((12 - m) / 1.9) + (12 - m) * 0.012;
    projectRows.forEach((p, i) => {
      const [, , c, s, , , , , begin, due, , income, cost] = p;
      if (start < begin || start > due) return;
      const jitter = () => 0.82 + rnd() * 0.36;
      if (income) {
        addTx(start + Math.floor(rnd() * 26), {
          company_id: COMPANY(c), project_id: PROJECT(i + 1), kind: 'income', category: incomeCategory[s - 1]!,
          amount: Math.round(income * 10 * season * jitter()) * 100, counterparty: pick(clients), description: `Invoice, ${p[0]}`,
        });
      }
      costCategories[s - 1]!.forEach((category, k) => {
        if (!cost) return;
        addTx(start + Math.floor(rnd() * 26), {
          company_id: COMPANY(c), project_id: PROJECT(i + 1), kind: 'expense', category,
          amount: Math.round(cost * 10 * (k ? 0.38 : 0.62) * season * jitter()) * 100, counterparty: pick(suppliers), description: `${p[0]}`,
        });
      });
    });
    ([[1, 168, 260], [2, 142, 330], [3, 96, 210], [4, 118, 285], [5, 84, 205]] as const).forEach(([c, payroll, core]) => {
      addTx(start + 2, { company_id: COMPANY(c), project_id: null, kind: 'expense', category: 'payroll', amount: Math.round(payroll * 10 * (0.97 + rnd() * 0.08)) * 100, counterparty: 'Payroll', description: 'Monthly salaries' });
      addTx(start + 5, { company_id: COMPANY(c), project_id: null, kind: 'expense', category: pick(['office', 'software', 'marketing']), amount: Math.round(payroll * (0.9 + rnd() * 0.9)) * 100, counterparty: pick(suppliers), description: 'Running costs' });
      addTx(start + 12, { company_id: COMPANY(c), project_id: null, kind: 'income', category: 'services', amount: Math.round(core * 10 * season * (0.85 + rnd() * 0.3)) * 100, counterparty: pick(clients), description: 'Core business' });
      if (m % 3 === 0) addTx(start + 18, { company_id: COMPANY(c), project_id: null, kind: 'expense', category: 'taxes', amount: Math.round(payroll * 3.2) * 100, counterparty: 'Tax office', description: 'Quarterly tax' });
    });
  }

  type R = [number, number, Report['type'], number, string, string, string, string, Report['status'], number?];
  const reportRows: R[] = [
    [1, 6, 'daily', -1, 'Installation work on level 4 is on plan. 31 people on site.', 'Sprinkler main connected.\nCable trays closed on the east side.', 'Lift control units still have no delivery date.', 'Pressure test in the morning, façade samples at noon.', 'submitted'],
    [1, 2, 'weekly', -7, 'Both sites are on schedule. Cash position is stable.', 'Level 3 accepted.\nTwo apartments reserved.', 'Glazing change order waits for approval.', 'Close level 4 and start the gym foundation.', 'reviewed', 1],
    [2, 8, 'weekly', -7, 'Fleet renewal is entering the contract stage.', 'Three offers compared.\nEight buyers interested in old tractors.', 'Insurance quotes are late.', 'Sign the lease and book driver training.', 'submitted'],
    [2, 9, 'daily', -1, 'Dock levellers 1 to 4 installed.', 'Four units tested.', 'Rain delays the asphalt.', 'Levellers 5 and 6.', 'reviewed', 3],
    [3, 10, 'weekly', -7, 'Panel mounting reached row 39 of 62.', 'Inverter station 1 passed tests.', 'One mounting crew is not enough for the current date.', 'Submit grid papers, continue mounting.', 'submitted'],
    [4, 12, 'weekly', -14, 'Floor 1 rooms are ready. Online store tests started.', 'Rooms 11 to 18 back on sale.', 'Ventilation parts delayed.', 'Continue floor 2.', 'reviewed', 5],
    [5, 13, 'weekly', -7, 'Audit interviews are half done.', 'Six of eleven managers interviewed.', '', 'Draft the first savings list.', 'reviewed', 1],
  ];
  const reports: Report[] = reportRows.map(([c, a, type, start, summary, achievements, blockers, plan, status, by], i) => ({
    ...base(uid(8, i + 1), type === 'daily' ? start : start + 5),
    company_id: COMPANY(c), author_id: PERSON(a), type,
    period_start: day(start), period_end: type === 'daily' ? day(start) : day(start + 6),
    summary, achievements, blockers, plan, status, reviewed_by: by ? PERSON(by) : null,
  }));

  type D = [number, number | null, string, DocumentRow['kind'], number | null, number, number];
  const documentRows: D[] = [
    [1, 1, 'General contract, Harbour Offices.pdf', 'contract', 74, 2, 40],
    [1, 1, 'Building permit, phase 2.pdf', 'permit', 210, 2, 200],
    [1, 2, 'Tender documents, school.pdf', 'other', null, 2, 118],
    [1, null, 'Liability insurance.pdf', 'contract', 18, 2, 340],
    [2, 5, 'Leasing offer, option B.pdf', 'contract', 5, 3, 6],
    [2, 6, 'Fire safety plan, cross-dock.pdf', 'permit', null, 3, 30],
    [2, null, 'Transport licence.pdf', 'permit', 26, 3, 700],
    [3, 13, 'Grid connection agreement.pdf', 'contract', 120, 4, 60],
    [3, 13, 'Panel delivery invoice.pdf', 'invoice', null, 4, 22],
    [4, 9, 'Renovation contract, mill hotel.pdf', 'contract', 44, 5, 140],
    [4, null, 'Alcohol licence.pdf', 'permit', -4, 5, 361],
    [5, 15, 'Audit engagement letter.pdf', 'contract', 19, 1, 35],
    [5, null, 'Articles of association.pdf', 'other', null, 1, 850],
  ];
  const documents: DocumentRow[] = documentRows.map(([c, p, name, kind, expires, by, ago], i) => {
    const id = uid(9, i + 1);
    return {
      ...base(id, -ago), company_id: COMPANY(c), project_id: p ? PROJECT(p) : null, name, kind,
      storage_path: `${COMPANY(c)}/${id}/${name.replace(/[^\w.-]+/g, '-')}`, mime: 'application/pdf', size: 0,
      expires_on: expires === null ? null : day(expires), uploaded_by: PERSON(by),
    };
  });

  type N = [number, Notification['type'], string, Notification['entity'], string, number, boolean];
  const notificationRows: N[] = [
    [1, 'report_submitted', 'Lumen Energia', 'reports', uid(8, 5), -1, false],
    [1, 'report_submitted', 'Baltic Route', 'reports', uid(8, 3), -2, false],
    [1, 'report_submitted', 'Norda Build', 'reports', uid(8, 1), -1, true],
    [2, 'approval_requested', 'Change order: triple glazing, floors 4 to 6', 'projects', PROJECT(1), -1, false],
    [2, 'report_submitted', 'Norda Build', 'reports', uid(8, 1), -1, false],
    [6, 'approval_approved', 'Extra soil stabilisation', 'projects', PROJECT(2), -2, false],
    [6, 'task_assigned', 'Update the site safety plan', 'projects', PROJECT(1), -4, true],
  ];
  const notifications: Notification[] = notificationRows.map(([to, type, label, entity, entity_id, ago, read], i) => ({
    id: uid(10, i + 1), created_at: at(ago, 11), recipient_id: PERSON(to), type, label, entity, entity_id,
    read_at: read ? at(ago, 12) : null,
  }));

  type A = [number, Activity['entity'], string, Activity['action'], string, number, number | null, number, number];
  const activityRows: A[] = [
    [12, 'project_entries', uid(6, 10), 'created', 'Launch campaign budget, PLN 48,000', 4, 7, -1, 13],
    [6, 'project_entries', uid(6, 1), 'created', 'Change order: triple glazing, floors 4 to 6', 1, 1, -1, 12],
    [6, 'reports', uid(8, 1), 'submitted', 'Norda Build', 1, null, -1, 10],
    [9, 'tasks', uid(5, 26), 'completed', 'Hire night shift team', 2, 6, -1, 8],
    [4, 'documents', uid(9, 9), 'created', 'Panel delivery invoice.pdf', 3, 13, -2, 15],
    [8, 'project_entries', uid(6, 7), 'created', 'Sign the leasing contract with option B', 2, 5, -2, 11],
    [2, 'project_entries', uid(6, 4), 'approved', 'Extra soil stabilisation', 1, 2, -2, 8],
    [10, 'project_entries', uid(6, 14), 'created', 'Second crew for panel mounting', 3, 13, -2, 7],
    [1, 'reports', uid(8, 7), 'reviewed', 'Holdwise Group', 5, null, -3, 9],
    [3, 'projects', PROJECT(5), 'updated', 'Fleet renewal, 24 trucks', 2, 5, -3, 8],
    [5, 'project_entries', uid(6, 12), 'rejected', 'Close the restaurant for ten days', 4, 9, -7, 8],
  ];
  const activity: Activity[] = activityRows.map(([who, entity, entity_id, action, label, c, p, ago, h], i) => ({
    id: uid(11, i + 1), created_at: at(ago, h), actor_id: PERSON(who), entity, entity_id, action, label,
    company_id: COMPANY(c), project_id: p ? PROJECT(p) : null,
  }));

  return {
    sections, companies, profiles, projects, tasks, project_entries, transactions, reports, documents, notifications, activity,
  };
}
