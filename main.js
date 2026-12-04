import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import mysql from 'mysql2/promise';

const root = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const sourceNames = ['FDA Drugs', 'Drug Shortages', 'NDC Products', 'NDC Packages', 'CMS Medicare Part D', 'VA Contracts', 'EMA Shortages'];

let emaJsonCache = null;
function getEmaShortages() {
  if (!emaJsonCache) {
    try {
      let p = path.join(root, 'Datasets', 'EMA', 'ema_medicine_shortages.json');
      if (!fs.existsSync(p)) {
        p = path.join(root, 'public', 'ema_medicine_shortages.json');
      }
      if (fs.existsSync(p)) {
        const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
        emaJsonCache = raw.map((r, idx) => ({
          id: 900000 + idx + 1,
          source: 'EMA Shortages',
          report_year: r.first_published_date && r.first_published_date.split('/').length === 3 ? Number(r.first_published_date.split('/')[2]) || null : null,
          generic_name: r.international_non_proprietary_name_inn_or_common_name || '',
          brand_name: r.medicine_affected || '',
          manufacturer: 'EMA / AB Ruhsat Sahibi',
          vendor: null,
          ndc: null,
          product_ndc: null,
          package_ndc: null,
          application_no: null,
          shortage_status: r.supply_shortage_status || '',
          shortage_reason: `Alternatif: ${r.availability_of_alternatives || 'Belirtilmemiş'} | Terapötik Alan: ${r.therapeutic_area_mesh || 'Genel'}`,
          search_text: `${r.medicine_affected || ''} ${r.international_non_proprietary_name_inn_or_common_name || ''} ${r.therapeutic_area_mesh || ''} ${r.pharmaceutical_forms_affected || ''} ${r.supply_shortage_status || ''}`,
          raw_json: r
        }));
      } else {
        emaJsonCache = [];
      }
    } catch {
      emaJsonCache = [];
    }
  }
  return emaJsonCache;
}

let crossJsonCache = null;
function getCrossShortages() {
  if (!crossJsonCache) {
    try {
      let p = path.join(root, 'Datasets', 'Unified', 'fda_ema_matched_shortages.json');
      if (!fs.existsSync(p)) p = path.join(root, 'public', 'fda_ema_matched_shortages.json');
      if (fs.existsSync(p)) {
        crossJsonCache = JSON.parse(fs.readFileSync(p, 'utf8'));
      } else {
        crossJsonCache = [];
      }
    } catch {
      crossJsonCache = [];
    }
  }
  return crossJsonCache;
}

let fdaJsonCache = null;
function getFdaShortages() {
  if (!fdaJsonCache) {
    try {
      let p = path.join(root, 'public', 'fda_shortages_records.json');
      if (!fs.existsSync(p)) p = path.join(root, 'Datasets', 'DrugsFDA', 'drug-shortages.json');
      if (fs.existsSync(p)) {
        fdaJsonCache = JSON.parse(fs.readFileSync(p, 'utf8'));
      } else {
        fdaJsonCache = [];
      }
    } catch {
      fdaJsonCache = [];
    }
  }
  return fdaJsonCache;
}

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost', port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
  waitForConnections: true, connectionLimit: 8, charset: 'utf8mb4', namedPlaceholders: true
});

const safeSource = source => sourceNames.includes(source) ? source : null;
const parse = row => ({ ...row, raw_json: typeof row.raw_json === 'string' ? JSON.parse(row.raw_json) : row.raw_json });

app.use(express.json({ limit: '1mb' }));
app.get('/Background.avif', (_req, res) => res.sendFile(path.join(root, 'Background.avif')));
app.use(express.static(path.join(root, 'public'), { extensions: ['html'] }));

app.get('/api/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ ok: true }); }
  catch { res.status(503).json({ ok: false, message: 'Veritabanı bağlantısı bekleniyor.' }); }
});

app.get('/api/overview', async (_req, res, next) => {
  try {
    let counts = [];
    let currentShortages = 0;
    let vendorsCount = 0;
    try {
      const [c] = await pool.query('SELECT source, COUNT(*) count FROM drug_records GROUP BY source');
      counts = c || [];
      const [current] = await pool.query("SELECT COUNT(*) count FROM drug_records WHERE source = 'Drug Shortages' AND LOWER(shortage_status) = 'current'");
      currentShortages = current?.[0]?.count || 0;
      const [vendors] = await pool.query("SELECT COUNT(DISTINCT vendor) count FROM drug_records WHERE source = 'VA Contracts' AND vendor IS NOT NULL AND vendor <> ''");
      vendorsCount = vendors?.[0]?.count || 0;
    } catch {
      // Dev/fallback mode if DB pool is offline
    }
    const fdaList = getFdaShortages();
    if (!counts.some(x => x.source === 'Drug Shortages') && fdaList.length > 0) {
      counts.push({ source: 'Drug Shortages', count: fdaList.length });
      if (!currentShortages) {
        currentShortages = fdaList.filter(x => (x.shortage_status || '').toLowerCase() === 'current').length;
      }
    }
    const emaList = getEmaShortages();
    if (!counts.some(x => x.source === 'EMA Shortages') && emaList.length > 0) {
      counts.push({ source: 'EMA Shortages', count: emaList.length });
    }
    const emaOngoing = emaList.filter(x => (x.shortage_status || '').toLowerCase().includes('ongoing')).length;
    res.json({ counts, currentShortages, vendors: vendorsCount, emaShortages: emaList.length, emaOngoing });
  } catch (error) { next(error); }
});

app.get('/api/fda-shortages', (_req, res) => {
  const fdaRows = getFdaShortages();
  res.json({ total: fdaRows.length, rows: fdaRows });
});

app.get('/api/ema-shortages', (_req, res) => {
  const emaRows = getEmaShortages();
  res.json({ total: emaRows.length, rows: emaRows });
});

app.get('/api/cross-shortages', (_req, res) => {
  const crossRows = getCrossShortages();
  res.json({ total: crossRows.length, rows: crossRows });
});

app.get('/api/shortage-reasons', async (req, res, next) => {
  const reasonCounts = new Map();
  let hasDbReasons = false;
  try {
    const [rows] = await pool.query(`
      SELECT COALESCE(NULLIF(TRIM(shortage_reason), ''), 'Belirtilmemiş') reason, COUNT(*) count
      FROM drug_records
      GROUP BY COALESCE(NULLIF(TRIM(shortage_reason), ''), 'Belirtilmemiş')
      ORDER BY reason
    `);
    rows.forEach(row => { if (row.reason) reasonCounts.set(row.reason, Number(row.count) || 0); });
    hasDbReasons = rows.length > 0;
  } catch (error) {
    // Static FDA/EMA data keeps the filter usable when the production DB is unavailable.
  }
  for (const row of [...getFdaShortages(), ...getEmaShortages()]) {
    const reason = String(row.shortage_reason || '').trim();
    if (reason && (!hasDbReasons || !reasonCounts.has(reason))) {
      reasonCounts.set(reason, (reasonCounts.get(reason) || 0) + 1);
    }
  }
  res.json({ total: [...reasonCounts.values()].reduce((sum, count) => sum + count, 0), reasons: [...reasonCounts.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => a.reason.localeCompare(b.reason, 'tr')) });
});

app.get('/api/records', async (req, res, next) => {
  try {
    const source = safeSource(req.query.source);
    const page = Math.max(Number(req.query.page) || 1, 1); const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 2000);
    const q = String(req.query.q || '').trim();

    const greenRegex = 'fentanyl|fentanil|durogesic|sublimaze|actiq|fentora|abstral|instanyl|' +
      'morphine|morfin|roxanol|kadian|' +
      'oxycodone|oksikodon|oxycontin|oxynorm|percocet|roxicodone|targin|' +
      'hydromorphone|hidromorfon|dilaudid|jurnista|exalgo|' +
      'methadone|metadon|dolophine|methadose|physeptone|' +
      'hydrocodone|hidrokodon|vicodin|norco|lortab|zohydro|hysingla|' +
      'meperidine|meperidin|pethidine|petidin|demerol|aldolan|' +
      'amphetamine|amfetamin|adderall|evekeo|dyanavel|' +
      'lisdexamfetamine|lisdexamfetamin|lizdeksamfetamin|vyvanse|elvanse|' +
      'methylphenidate|metilfenidat|ritalin|concerta|medikinet|daytrana|metadate|' +
      'dexmethylphenidate|deksmetilfenidat|focalin|' +
      'buprenorphine|buprenorfin|subutex|suboxone|butrans|belbuca|temgesic|transtec|' +
      'ketamine|ketamin|ketalar|ketanest|spravato|' +
      'alprazolam|xanax|niravam|' +
      'clonazepam|klonazepam|rivotril|klonopin|' +
      'diazepam|diazem|nervium|valium|diastat|' +
      'lorazepam|ativan|lorabenz|' +
      'tramadol|contramal|ultram|ultracet|tramal|zaldiar|' +
      'zolpidem|ambien|sanval|stilnox|edluar|intermezzo|' +
      'eszopiclone|eszopiklon|lunesta|' +
      'temazepam|restoril|normison|' +
      'phenobarbital|fenobarbital|luminaletten|luminal|' +
      'pregabalin|lyrica|galara|alyse|neogaba|regapen|symra|' +
      'biperiden|akineton|' +
      'midazolam|dormicum|versed|' +
      'tianeptine|tianeptin|stablon|coaxil|' +
      'thiopental|tiyopental|ekipental|pentothal|' +
      'zopiclone|zopiklon|imovane|' +
      'alfentanil|rapifen|alfenta|' +
      'bromazepam|lexotanil|lexotan|' +
      'chlordiazepoxide|klordiazepoksit|librax|librium|' +
      'clobazam|klobazam|frisium|onfi|' +
      'clorazepate|klorazepat|tranxene|tranxilium|' +
      'flunitrazepam|rohypnol|' +
      'flurazepam|dalmane|' +
      'ketazolam|solatran|ansietan|' +
      'lormetazepam|noctamid|loramet|' +
      'nitrazepam|mogadon|alodorm|' +
      'oxazepam|oksazepam|serax|sobril|alopam';

    if (source === 'EMA Shortages') {
      let emaRows = getEmaShortages();
      if (q) {
        const qLow = q.toLowerCase();
        emaRows = emaRows.filter(r => (r.search_text || '').toLowerCase().includes(qLow));
      }
      if (req.query.status) {
        const stLow = String(req.query.status).toLowerCase();
        emaRows = emaRows.filter(r => (r.shortage_status || '').toLowerCase().includes(stLow));
      }
      if (req.query.green || req.query.is_green) {
        emaRows = emaRows.filter(r => new RegExp(greenRegex, 'i').test(r.search_text || ''));
      }
      if (req.query.green_substance) {
        const gs = String(req.query.green_substance).trim();
        emaRows = emaRows.filter(r => new RegExp(gs, 'i').test(r.search_text || ''));
      }
      const total = emaRows.length;
      const paginated = emaRows.slice((page - 1) * limit, page * limit);
      return res.json({ total, page, limit, rows: paginated });
    }

    const filters = []; const params = [];
    if (source) { filters.push('source = ?'); params.push(source); }
    if (q) { filters.push('(search_text LIKE ? OR ndc LIKE ? OR product_ndc LIKE ? OR package_ndc LIKE ? OR application_no LIKE ?)'); params.push(...Array(5).fill(`%${q}%`)); }
    if (req.query.status) { filters.push('shortage_status = ?'); params.push(req.query.status); }
    if (req.query.category) {
      filters.push('raw_json LIKE ?');
      params.push(`%${String(req.query.category).trim()}%`);
    }
    if (req.query.availability) {
      const av = String(req.query.availability).trim();
      filters.push('(raw_json LIKE ? OR raw_json LIKE ?)');
      params.push(`%"availability":"${av}%`, `%"Availability":"${av}%`);
    }
    if (req.query.manufacturer) {
      const mfg = String(req.query.manufacturer).trim();
      filters.push('(manufacturer LIKE ? OR vendor LIKE ? OR raw_json LIKE ?)');
      params.push(`%${mfg}%`, `%${mfg}%`, `%"contact_info":"%${mfg}%`);
    }
    if (req.query.green || req.query.is_green) {
      filters.push('(generic_name REGEXP ? OR brand_name REGEXP ? OR COALESCE(search_text, "") REGEXP ?)');
      params.push(greenRegex, greenRegex, greenRegex);
    } else if (req.query.non_green) {
      filters.push('((generic_name IS NULL OR generic_name NOT REGEXP ?) AND (brand_name IS NULL OR brand_name NOT REGEXP ?) AND (search_text IS NULL OR search_text NOT REGEXP ?))');
      params.push(greenRegex, greenRegex, greenRegex);
    }
    if (req.query.green_substance) {
      const gs = String(req.query.green_substance).trim();
      filters.push('(generic_name REGEXP ? OR brand_name REGEXP ? OR COALESCE(search_text, "") REGEXP ?)');
      params.push(gs, gs, gs);
    }
    if (req.query.reason) {
      const r = String(req.query.reason).trim();
      if (r === 'api') {
        filters.push('(shortage_reason LIKE ? OR shortage_reason LIKE ?)');
        params.push('%ingredient%', '%active ingredient%');
      } else if (r === 'logistics') {
        filters.push('(shortage_reason LIKE ? OR shortage_reason LIKE ? OR shortage_reason LIKE ?)');
        params.push('%shipping%', '%delay%', '%transit%');
      } else if (r === 'gmp') {
        filters.push('(shortage_reason LIKE ? OR shortage_reason LIKE ? OR shortage_reason LIKE ?)');
        params.push('%manufacturing%', '%gmp%', '%complying%');
      } else if (r === 'demand') {
        filters.push('shortage_reason LIKE ?');
        params.push('%demand%');
      } else if (r === 'discontinued') {
        filters.push('shortage_reason LIKE ?');
        params.push('%discontinu%');
      } else if (r === 'green_rx' || r === 'green_cases') {
        filters.push('(generic_name REGEXP ? OR brand_name REGEXP ? OR search_text REGEXP ?)');
        params.push(greenRegex, greenRegex, greenRegex);
      } else if (r === 'normal') {
        filters.push('(shortage_status IS NULL OR shortage_status = ?) AND (shortage_reason IS NULL OR shortage_reason = ?)');
        params.push('', '');
      } else if (r === 'Belirtilmemiş' || r === 'Not available') {
        filters.push('(shortage_reason IS NULL OR TRIM(shortage_reason) = ? OR shortage_reason = ?)');
        params.push('', 'Not available');
      } else {
        filters.push('(shortage_reason LIKE ? OR search_text LIKE ?)');
        params.push(`%${r}%`, `%${r}%`);
      }
    }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const [[total]] = await pool.query(`SELECT COUNT(*) count FROM drug_records ${where}`, params);
    const orderBy = source ? 'ORDER BY id DESC' : `ORDER BY CASE 
      WHEN source = 'Drug Shortages' THEN 1 
      WHEN source = 'FDA Drugs' THEN 2 
      WHEN source = 'NDC Products' THEN 3 
      WHEN source = 'VA Contracts' THEN 4 
      ELSE 5 
    END, id DESC`;
    const [rows] = await pool.query(`SELECT id, source, report_year, generic_name, brand_name, manufacturer, vendor, ndc, product_ndc, package_ndc, application_no, shortage_status, shortage_reason, raw_json FROM drug_records ${where} ${orderBy} LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]);
    res.json({ total: total.count, page, limit, rows: rows.map(parse) });
  } catch (error) {
    if (safeSource(req.query.source) === 'Drug Shortages' || !req.query.source) {
      let fdaRows = getFdaShortages();
      if (fdaRows.length > 0) {
        const page = Math.max(Number(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 2000);
        const q = String(req.query.q || '').trim().toLowerCase();
        if (q) {
          fdaRows = fdaRows.filter(r => (r.search_text || '').toLowerCase().includes(q));
        }
        if (req.query.status) {
          const stLow = String(req.query.status).toLowerCase();
          fdaRows = fdaRows.filter(r => (r.shortage_status || '').toLowerCase() === stLow);
        }
        if (req.query.reason) {
          const reason = String(req.query.reason).trim();
          if (reason === 'Belirtilmemiş' || reason === 'Not available') {
            fdaRows = fdaRows.filter(r => !String(r.shortage_reason || '').trim() || String(r.shortage_reason).trim() === 'Not available');
          } else {
            fdaRows = fdaRows.filter(r => String(r.shortage_reason || '').toLowerCase().includes(reason.toLowerCase()) || String(r.search_text || '').toLowerCase().includes(reason.toLowerCase()));
          }
        }
        const total = fdaRows.length;
        const paginated = fdaRows.slice((page - 1) * limit, page * limit);
        return res.json({ total, page, limit, rows: paginated });
      }
    }
    next(error);
  }
});

app.get('/api/records/:id', async (req, res, next) => {
  try {
    if (Number(req.params.id) >= 900000) {
      const emaList = getEmaShortages();
      const rec = emaList.find(x => x.id === Number(req.params.id));
      if (rec) return res.json({ record: rec, related: [] });
    }
    const fdaList = getFdaShortages();
    const fdaRec = fdaList.find(x => String(x.id) === String(req.params.id));

    let record = null;
    let related = [];
    try {
      const [[dbRecord]] = await pool.query('SELECT * FROM drug_records WHERE id = ?', [req.params.id]);
      record = dbRecord ? parse(dbRecord) : null;
    } catch {}

    if (!record && fdaRec) {
      record = fdaRec;
    }
    if (!record) return res.status(404).json({ message: 'Kayıt bulunamadı.' });

    const rawKeys = [record.ndc, record.product_ndc, record.package_ndc, record.application_no].filter(k => k && k !== '|' && k !== '-');
    const nameStr = (record.generic_name || record.brand_name || '');
    const firstWord = nameStr.split(/[\s|,/]+/)[0].trim();

    const clauses = [];
    const relatedParams = [];

    if (firstWord && firstWord.length >= 3) {
      clauses.push('(generic_name LIKE ? OR brand_name LIKE ?)');
      relatedParams.push(`${firstWord}%`, `${firstWord}%`);
    }

    for (const k of rawKeys) {
      clauses.push('(ndc = ? OR product_ndc = ? OR package_ndc = ? OR application_no = ?)');
      relatedParams.push(k, k, k, k);
    }

    if (clauses.length) {
      try {
        const [rows] = await pool.query(
          `SELECT id, source, report_year, generic_name, brand_name, manufacturer, vendor, ndc, product_ndc, package_ndc, application_no, shortage_status, shortage_reason, raw_json 
           FROM drug_records 
           WHERE id <> ? AND (${clauses.join(' OR ')}) 
           ORDER BY CASE 
             WHEN source = 'Drug Shortages' THEN 1 
             WHEN source = 'FDA Drugs' THEN 2 
             WHEN source = 'VA Contracts' THEN 3 
             WHEN source = 'CMS Medicare Part D' THEN 4 
             ELSE 5 
           END, id DESC 
           LIMIT 250`, 
          [record.id, ...relatedParams]
        );
        related = rows.map(parse);
      } catch {}
    }
    res.json({ record, related });
  } catch (error) { next(error); }
});

app.get('/api/analytics/:view', async (req, res, next) => {
  try {
    const view = req.params.view;
    if (view === 'shortages') {
      try {
        const [status] = await pool.query("SELECT COALESCE(shortage_status, 'Not available') label, COUNT(*) value FROM drug_records WHERE source = 'Drug Shortages' GROUP BY shortage_status ORDER BY value DESC");
        const [reasons] = await pool.query(`
          SELECT 
            CASE WHEN shortage_reason IS NULL OR TRIM(shortage_reason) = '' THEN 'Belirtilmemiş' ELSE TRIM(shortage_reason) END label, 
            COUNT(*) value 
          FROM drug_records 
          WHERE source = 'Drug Shortages' 
          GROUP BY CASE WHEN shortage_reason IS NULL OR TRIM(shortage_reason) = '' THEN 'Belirtilmemiş' ELSE TRIM(shortage_reason) END 
          ORDER BY value DESC 
          LIMIT 15
        `);
        const [topCompanies] = await pool.query(`
          SELECT manufacturer label, COUNT(*) value 
          FROM drug_records 
          WHERE source = 'Drug Shortages' AND manufacturer IS NOT NULL AND manufacturer <> '' 
          GROUP BY manufacturer 
          ORDER BY value DESC 
          LIMIT 10
        `);
        const [[companiesCount]] = await pool.query(`
          SELECT COUNT(DISTINCT manufacturer) count 
          FROM drug_records 
          WHERE source = 'Drug Shortages' AND manufacturer IS NOT NULL AND manufacturer <> ''
        `);
        return res.json({ status, reasons, topCompanies, totalCompanies: companiesCount?.count || 0 });
      } catch {
        const fdaList = getFdaShortages();
        const statusMap = {};
        const reasonMap = {};
        const companyMap = {};
        for (const r of fdaList) {
          const st = r.shortage_status || 'Not available';
          statusMap[st] = (statusMap[st] || 0) + 1;
          const re = r.shortage_reason?.trim() || 'Belirtilmemiş';
          reasonMap[re] = (reasonMap[re] || 0) + 1;
          const co = r.manufacturer?.trim();
          if (co) companyMap[co] = (companyMap[co] || 0) + 1;
        }
        const status = Object.entries(statusMap).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
        const reasons = Object.entries(reasonMap).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 15);
        const topCompanies = Object.entries(companyMap).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 10);
        return res.json({ status, reasons, topCompanies, totalCompanies: Object.keys(companyMap).length });
      }
    }
    if (view === 'suppliers') {
      const [vendors] = await pool.query("SELECT COALESCE(vendor, 'Not available') label, COUNT(*) value FROM drug_records WHERE source = 'VA Contracts' GROUP BY vendor ORDER BY value DESC LIMIT 12");
      return res.json({ vendors });
    }
    if (view === 'demand') {
      const [years] = await pool.query("SELECT report_year label, COUNT(*) value FROM drug_records WHERE source = 'CMS Medicare Part D' AND report_year IS NOT NULL GROUP BY report_year ORDER BY report_year");
      return res.json({ years });
    }
    return res.status(400).json({ message: 'Bilinmeyen analiz görünümü.' });
  } catch (error) { next(error); }
});

app.post('/api/chat', async (req, res) => {
  if (!process.env.GROQ_API_KEY) return res.status(503).json({ message: 'Chatbot için GROQ_API_KEY tanımlanmadı.' });
  const messages = Array.isArray(req.body.messages) ? req.body.messages.slice(-10) : [];
  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'openai/gpt-oss-120b', reasoning_effort: 'low', temperature: 0.5, max_completion_tokens: 800, messages: [{ role: 'system', content: 'You assist an industrial engineering drug shortage dashboard. Answer in Turkish. Never invent data.' }, ...messages] })
    });
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ message: data?.error?.message || 'Groq isteği başarısız.' });
    res.json({ answer: data.choices?.[0]?.message?.content || 'Yanıt oluşturulamadı.' });
  } catch { res.status(502).json({ message: 'Chatbot servisine ulaşılamadı.' }); }
});

app.use((error, _req, res, _next) => { console.error(error); res.status(500).json({ message: 'Sunucu isteği işleyemedi.' }); });
app.get('/{*splat}', (_req, res) => res.sendFile(path.join(root, 'public', 'index.html')));
app.listen(Number(process.env.PORT || 3000), () => console.log(`Dashboard running on port ${process.env.PORT || 3000}`));
