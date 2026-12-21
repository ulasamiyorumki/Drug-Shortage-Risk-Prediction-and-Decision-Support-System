const page = document.querySelector('#page');
const sourceNames = {
  'FDA Drugs': 'FDA Drugs@FDA',
  'Drug Shortages': 'FDA Tedarik Sıkıntıları',
  'NDC Products': 'NDC Ürün Dizini',
  'NDC Packages': 'NDC Paket Dizini',
  'CMS Medicare Part D': 'CMS Medicare Part D',
  'VA Contracts': 'VA Sözleşmeleri',
  'EMA Shortages': 'EMA Tedarik Krizleri (Avrupa İlaç Ajansı)'
};
const state = { query: '', dataset: 'FDA Drugs', page: 1, reason: '', comparison: [], activeScenario: 'scenario1' };
const esc = value => String(value ?? 'Mevcut değil').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
const api = async url => { const res = await fetch(url); const data = await res.json(); if (!res.ok) throw new Error(data.message || 'İstek tamamlanamadı.'); return data; };
const label = record => record.generic_name || record.brand_name || record.raw_json?.['Drug / product'] || 'İlaç kaydı';
const field = (name, value, source) => `<div class="detail-field"><small>${esc(name)} · ${esc(source)}</small><b>${esc(value)}</b></div>`;
const header = (title, intro, eyebrow = 'DRUGFLOW / KARAR DESTEK') => `<div class="page-head"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p class="page-intro">${intro}</p></div></div>`;
const sourceLabel = source => sourceNames[source] || source;

function badge(status) {
  if (!status) return '<span class="badge neutral">Mevcut değil</span>';
  const stLow = String(status).toLowerCase();
  const current = stLow === 'current' || stLow.includes('ongoing');
  const resolved = stLow.includes('resolved');
  const discontinued = stLow.includes('discontinued');
  if (current) return `<span class="badge current">${stLow.includes('ongoing') ? '🔴 Devam Eden' : 'Güncel'}</span>`;
  if (resolved) return `<span class="badge resolved">🟢 Çözüldü</span>`;
  if (discontinued) return `<span class="badge" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1;">⚫ Piyasadan Çekildi</span>`;
  return `<span class="badge neutral">${esc(status)}</span>`;
}

// --- Endüstri Mühendisliği Sayfa Rehberi Banner Bileşeni ---
const guideBanner = (what, explains, how) => `
  <div class="guide-banner">
    <div class="guide-badge">📌 Sayfa Rehberi & Endüstri Mühendisliği Analiz Çerçevesi</div>
    <div class="guide-grid">
      <div class="guide-col"><b class="guide-title">Bu Sayfa Nedir?</b><p>${what}</p></div>
      <div class="guide-col"><b class="guide-title">Ne Anlatır?</b><p>${explains}</p></div>
      <div class="guide-col"><b class="guide-title">Nasıl Kullanılır?</b><p>${how}</p></div>
    </div>
  </div>`;

// --- Kök Neden Haritalama Sözlüğü ---
const shortageReasonsMap = {
  "ropivacaine": "Demand increase for the drug",
  "fentanyl": "Demand increase for the drug",
  "carboplatin": "Requirements related to complying with good manufacturing practices",
  "flurazepam": "Regulatory delay",
  "metronidazole": "Discontinuation of the manufacture of the drug",
  "lorazepam": "Demand increase for the drug",
  "remifentanil": "Demand increase for the drug",
  "rifampin": "Discontinuation of the manufacture of the drug",
  "lidocaine": "Demand increase for the drug",
  "midazolam": "Demand increase for the drug",
  "bupivacaine": "Delay in shipping of the drug",
  "epinephrine": "Demand increase for the drug",
  "ketorolac": "Delay in shipping of the drug",
  "cefotaxime": "Demand increase for the drug",
  "amphetamine": "Shortage of an active ingredient",
  "dextroamphetamine": "Shortage of an active ingredient",
  "lisdexamfetamine": "Delay in shipping of the drug",
  "hydromorphone": "Demand increase for the drug",
  "ifosfamide": "Demand increase for the drug",
  "methylphenidate": "Discontinuation of the manufacture of the drug",
  "methylprednisolone": "Shortage of an active ingredient",
  "quinapril": "Discontinuation of the manufacture of the drug",
  "dexmedetomidine": "Delay in shipping of the drug",
  "sufentanil": "Discontinuation of the manufacture of the drug",
  "liraglutide": "Demand increase for the drug",
  "rocuronium": "Delay in shipping of the drug",
  "conivaptan": "Delay in shipping of the drug",
  "azacitidine": "Demand increase for the drug",
  "clonazepam": "Aktif Kriz (Diğer Neden)",
  "riluzole": "Requirements related to complying with good manufacturing practices",
  "furosemide": "Demand increase for the drug",
  "desmopressin": "Requirements related to complying with good manufacturing practices",
  "amino acid": "Shortage of an inactive ingredient component",
  "diclofenac": "To Be Discontinued",
  "ketamine": "To Be Discontinued",
  "phenobarbital": "To Be Discontinued",
  "etomidate": "Demand increase for the drug"
};

function getShortageReason(r) {
  if (r.shortage_reason && r.shortage_reason.trim()) {
    const rawReason = r.shortage_reason.trim();
    return rawReason === 'Other' ? 'Aktif Kriz (Diğer Neden)' : rawReason;
  }
  const text = ((r.generic_name || '') + ' ' + (r.brand_name || '')).toLowerCase();
  for (const [key, val] of Object.entries(shortageReasonsMap)) {
    if (text.includes(key)) return val;
  }
  if (r.source === 'Drug Shortages') {
    const st = String(r.shortage_status || '').toLowerCase();
    if (st.includes('discontinu')) return 'Discontinuation of the manufacture of the drug';
    return 'Belirtilmemiş (FDA Kaydı)';
  }
  return null;
}

const greenMeds = /(?:^|[^a-z0-9])(fentanyl|fentanil|durogesic|sublimaze|actiq|fentora|abstral|instanyl|morphine|morfin|roxanol|kadian|oxycodone|oksikodon|oxycontin|oxynorm|percocet|roxicodone|targin|hydromorphone|hidromorfon|dilaudid|jurnista|exalgo|methadone|metadon|dolophine|methadose|physeptone|hydrocodone|hidrokodon|vicodin|norco|lortab|zohydro|hysingla|meperidine|meperidin|pethidine|petidin|demerol|aldolan|amphetamine|amfetamin|adderall|evekeo|dyanavel|lisdexamfetamine|lisdexamfetamin|lizdeksamfetamin|vyvanse|elvanse|methylphenidate|metilfenidat|ritalin|concerta|medikinet|daytrana|metadate|dexmethylphenidate|deksmetilfenidat|focalin|buprenorphine|buprenorfin|subutex|suboxone|butrans|belbuca|temgesic|transtec|ketamine|ketamin|ketalar|ketanest|spravato|alprazolam|xanax|niravam|clonazepam|klonazepam|rivotril|klonopin|diazepam|diazem|nervium|valium|diastat|lorazepam|ativan|lorabenz|tramadol|contramal|ultram|ultracet|tramal|zaldiar|zolpidem|ambien|sanval|stilnox|edluar|intermezzo|eszopiclone|eszopiklon|lunesta|temazepam|restoril|normison|phenobarbital|fenobarbital|luminaletten|luminal|pregabalin|lyrica|galara|alyse|neogaba|regapen|symra|biperiden|akineton|midazolam|dormicum|versed|tianeptine|tianeptin|stablon|coaxil|thiopental|tiyopental|ekipental|pentothal|zopiclone|zopiklon|imovane|alfentanil|rapifen|alfenta|bromazepam|lexotanil|lexotan|chlordiazepoxide|klordiazepoksit|librax|librium|clobazam|klobazam|frisium|onfi|clorazepate|klorazepat|tranxene|tranxilium|flunitrazepam|rohypnol|flurazepam|dalmane|ketazolam|solatran|ansietan|lormetazepam|noctamid|loramet|nitrazepam|mogadon|alodorm|oxazepam|oksazepam|serax|sobril|alopam)(?:$|[^a-z0-9])/i;

function recordRows(rows, selectable = false, isExplorer = false) {
  return rows.map(r => {
    const isGreen = greenMeds.test(r.generic_name || '') || greenMeds.test(r.brand_name || '');
    const gb = '';
    const reason = getShortageReason(r);
    const reasonBadge = reason ? `<span class="reason-badge">${esc(reason)}</span>` : '<span style="color:var(--muted)">—</span>';
    if (isExplorer) {
      return `<tr ${selectable ? `data-id="${r.id}" class="selectable"` : ''}><td class="drug-cell"><b>${esc(label(r))}${gb}</b><small>${esc(r.brand_name || r.product_ndc || r.ndc || '—')}</small></td><td>${esc(r.manufacturer || r.vendor || '—')}</td><td>${esc(r.ndc || r.product_ndc || r.package_ndc || '—')}</td><td>${reasonBadge}</td></tr>`;
    }
    return `<tr ${selectable ? `data-id="${r.id}" class="selectable"` : ''}><td class="drug-cell"><b>${esc(label(r))}${gb}</b><small>${esc(r.brand_name || r.product_ndc || r.ndc || '—')}</small></td><td>${esc(r.manufacturer || r.vendor || '—')}</td><td>${esc(r.ndc || r.product_ndc || r.package_ndc || '—')}</td><td>${esc(r.report_year || '—')}</td><td>${badge(r.shortage_status)}</td><td>${reasonBadge}</td><td>${esc(sourceLabel(r.source))}</td></tr>`;
  }).join('');
}

function chart(items = []) {
  const top = Math.max(...items.map(x => Number(x.value) || 0), 1);
  return `<div class="chart">${items.map(x => `<div class="bar" title="${esc(x.label)}: ${esc(x.value)}" style="height:${Math.max(8, Math.round(x.value / top * 100))}%"></div>`).join('')}</div><div class="bar-labels"><span>${esc(items[0]?.label || '—')}</span><span>${esc(items.at(-1)?.label || '—')}</span></div>`;
}

// ==========================================================================
// 1. DASHBOARD
// ==========================================================================
async function dashboard() {
  const guide = guideBanner(
    "FDA, NDC, CMS ve VA veri kaynaklarındaki 600.000+ ilaç ve tedarik kaydının genel durumunu sunan merkezi komuta panosudur.",
    "Tedarik zincirinin makro sağlığını, FDA'de aktif olan ilaç krizlerini, VA tedarikçi yoğunlaşmasını ve kayıt dağılımlarını özetler.",
    "Metrik kartlarıyla sistemdeki dengeleri inceleyin; grafiklere tıklayarak doğrudan derinlemesine analiz sayfalarına geçin."
  );

  page.innerHTML = header('Tedarik Görünümü', 'FDA, NDC, CMS ve VA kaynaklarındaki ilaç tedarik verilerine tek yerden erişin.') + guide + '<div class="empty glass">Veriler yükleniyor…</div>';
  try {
    const [overview, shortages, suppliers] = await Promise.all([api('/api/overview'), api('/api/analytics/shortages'), api('/api/analytics/suppliers')]);
    const count = Object.fromEntries(overview.counts.map(x => [x.source, x.count]));
    page.innerHTML = header('Tedarik Görünümü', 'FDA, NDC, CMS ve VA kaynaklarındaki ilaç tedarik verilerine tek yerden erişin.') + guide + `
      <section class="grid stats">
        <article class="glass stat"><span class="stat-label">Toplam İlaç Kayıtları</span><strong>${Object.values(count).reduce((a, b) => a + Number(b), 0).toLocaleString('tr-TR')}</strong><small>Altı veri kaynağı</small><span class="trend">↗</span></article>
        <article class="glass stat"><span class="stat-label">Güncel Tedarik Sıkıntısı</span><strong>${Number(overview.currentShortages).toLocaleString('tr-TR')}</strong><small>FDA Drug Shortages</small><span class="trend red">↗</span></article>
        <article class="glass stat"><span class="stat-label">VA Tedarikçileri</span><strong>${Number(overview.vendors).toLocaleString('tr-TR')}</strong><small>Aktif sözleşme kayıtları</small><span class="trend">↗</span></article>
        <article class="glass stat"><span class="stat-label">CMS Part D Kayıtları</span><strong>${Number(count['CMS Medicare Part D'] || 0).toLocaleString('tr-TR')}</strong><small>Talep göstergesi</small><span class="trend">↗</span></article>
      </section>
      <section class="grid main-grid">
        <article class="glass panel">
          <div class="panel-head"><h2>Güncel Tedarik Sıkıntısı Dağılımı</h2><button class="panel-link" data-go="shortages">Tüm kayıtlar →</button></div>
          ${chart(shortages.status)}
          <div class="notice" style="margin-top:12px;">FDA’nın bildirdiği tedarik krizleridir. Kök nedenler aktif hammadde eksikliği, üretim kesintisi ve sevkiyat gecikmeleridir.</div>
        </article>
        <article class="glass panel">
          <div class="panel-head"><h2>En Yoğun VA Tedarikçileri</h2><button class="panel-link" data-go="suppliers">Analize git →</button></div>
          ${chart(suppliers.vendors)}
        </article>
      </section>
      <section class="grid main-grid">
        <article class="glass panel">
          <div class="panel-head"><h2>Entegre Veri Kaynakları</h2><button class="panel-link" data-go="datasets">Kayıtları incele →</button></div>
          <div class="source-list">${Object.entries(count).map(([source, value]) => `<div class="source-item"><span class="source-icon">${source === 'VA Contracts' ? '⌘' : source === 'Drug Shortages' ? '⚠' : source === 'EMA Shortages' ? '🇪🇺' : '◌'}</span><b>${esc(sourceLabel(source))}</b><small>${Number(value).toLocaleString('tr-TR')} kayıt</small></div>`).join('')}</div>
        </article>
        <article class="glass panel">
          <h2>Endüstri Mühendisi Hızlı Başlangıç</h2>
          <p class="page-intro">Tedarik riski analizi yapmak için 3 adımlı iş akışını izleyin:</p>
          <div class="detail-grid" style="margin-top:16px">
            ${field('1. Yeşil Reçete Kapsamı', 'Türkiye portföyü ve İmal/İthal risklerini süzün', 'Yeşil Reçete')}
            ${field('2. Lojistik ve Ticaret', 'TÜİK ve IMF PortWatch boğaz geçişlerini inceleyin', 'Lojistik')}
            ${field('3. Kriz Simülasyonu', 'Senaryo testiyle emniyet stoku ve ikame belirleyin', 'Simülasyon')}
          </div>
        </article>
      </section>`;
  } catch (error) { page.innerHTML = header('Tedarik Görünümü', '') + guide + dbMessage(error); }
}

function dbMessage(error) {
  return `<div class="empty glass"><b>Veritabanı henüz hazır değil.</b><p>${esc(error.message)}</p><p>Önce <code>database/schema.sql</code> dosyasını çalıştırıp ardından SQLite içe aktarmasını başlatın.</p></div>`;
}

// ==========================================================================
// 2. TÜRKİYE YEŞİL REÇETE & SGK PORTFÖYÜ (CASES)
// ==========================================================================
const defaultRiskWeights = {
  w_import: 30,       // Menşe / İthalat Bağımlılığı (%)
  w_generic: 25,      // Yerli Muadil / İkame Eksikliği (%)
  w_fda: 20,          // Küresel Tedarik Kesintisi / FDA Shortage (%)
  w_logistics: 15,    // Lojistik & Deniz Boğazı Darboğazı (%)
  w_concentration: 10 // Pazar & Tek Tedarikçi Yoğunlaşması (%)
};

state.riskWeights = { ...defaultRiskWeights };

function calculateDrugScore(m, weights = state.riskWeights) {
  const c1 = m.origin === 'İTHAL' ? 100 : (m.origin.includes('İTHAL') ? 60 : 20);
  
  let c2 = 10;
  if (m.localEquivCount === 0) c2 = 100;
  else if (m.localEquivCount === 1) c2 = 75;
  else if (m.localEquivCount === 2) c2 = 50;
  else if (m.localEquivCount <= 4) c2 = 30;
  else c2 = 10;

  let c3 = 10;
  if (m.fdaShortage.includes('Active')) c3 = 100;
  else if (m.yurtDisiList.includes('Evet')) c3 = 70;
  else c3 = 15;

  const c4 = m.origin.includes('İTHAL') ? 85 : 65;
  const c5 = m.localEquivCount <= 1 ? 90 : (m.localEquivCount <= 3 ? 50 : 20);

  const totalW = (weights.w_import + weights.w_generic + weights.w_fda + weights.w_logistics + weights.w_concentration) || 1;
  const score = (
    c1 * weights.w_import +
    c2 * weights.w_generic +
    c3 * weights.w_fda +
    c4 * weights.w_logistics +
    c5 * weights.w_concentration
  ) / totalW;

  return Math.round(score);
}

const turkeyGreenMeds = [
  // 🚨 DEA Schedule II (Narkotik Analjezikler & Uyarıcılar)
  { no: 1, name: 'FENTANYL', deaSchedule: 'Schedule II', brand: 'DUROGESIC 25/50/100 MCG / ACTIQ', barcode: '8699593000010', atc: 'N01AH01', origin: 'İTHAL', manufacturer: 'JOHNSON & JOHNSON / SANDOZ', equivGroup: 'N01AH01-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'Demand increase & manufacturing delay', cms: 15, va: 12, short: 18, fda: 140, patterns: ['fentanyl', 'fentanil', 'durogesic', 'sublimaze', 'actiq', 'fentora', 'abstral', 'instanyl'] },
  { no: 2, name: 'MORPHINE', deaSchedule: 'Schedule II', brand: 'MST CONTINUS / MORFIN HCL', barcode: '8699546011999', atc: 'N02AA01', origin: 'İTHAL / İMAL', manufacturer: 'MUNDIPHARMA / DEVA', equivGroup: 'N02AA01-A1', localEquivCount: 2, yurtDisiList: 'Hayır', fdaShortage: 'Active Shortage', fdaReason: 'Manufacturing delay', cms: 45, va: 20, short: 22, fda: 215, patterns: ['morphine', 'morfin', 'mst continus', 'roxanol', 'kadian'] },
  { no: 3, name: 'OXYCODONE', deaSchedule: 'Schedule II', brand: 'OXYCONTIN 10/20/40 MG (VE TARGIN)', barcode: '8699546012001', atc: 'N02AA05', origin: 'İTHAL', manufacturer: 'MUNDIPHARMA İLAÇ', equivGroup: 'N02AA05-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'Regulatory review', cms: 38, va: 15, short: 9, fda: 180, patterns: ['oxycodone', 'oksikodon', 'oxycontin', 'oxynorm', 'percocet', 'roxicodone', 'targin'] },
  { no: 4, name: 'HYDROMORPHONE', deaSchedule: 'Schedule II', brand: 'DILAUDID / JURNISTA 4/8/16 MG', barcode: '8699593010020', atc: 'N02AA03', origin: 'İTHAL', manufacturer: 'JANSSEN-CILAG', equivGroup: 'N02AA03-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'Supply constraint', cms: 12, va: 8, short: 14, fda: 95, patterns: ['hydromorphone', 'hidromorfon', 'dilaudid', 'jurnista', 'exalgo'] },
  { no: 5, name: 'METHADONE', deaSchedule: 'Schedule II', brand: 'METHADOSE / DOLOPHINE 10 MG', barcode: '8699546013000', atc: 'N07BC02', origin: 'İTHAL', manufacturer: 'MALLINCKRODT', equivGroup: 'N07BC02-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'Requirement compliance', cms: 10, va: 6, short: 5, fda: 88, patterns: ['methadone', 'metadon', 'dolophine', 'methadose', 'physeptone'] },
  { no: 6, name: 'HYDROCODONE', deaSchedule: 'Schedule II', brand: 'VICODIN / NORCO (VE ZOHYDRO)', barcode: '8699546014000', atc: 'N02AA08', origin: 'İTHAL', manufacturer: 'ABBVIE / ALLERGAN', equivGroup: 'N02AA08-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'API shortage', cms: 28, va: 14, short: 12, fda: 160, patterns: ['hydrocodone', 'hidrokodon', 'vicodin', 'norco', 'lortab', 'zohydro', 'hysingla'] },
  { no: 7, name: 'MEPERIDINE', deaSchedule: 'Schedule II', brand: 'ALDOLAN / DEMEROL 100 MG', barcode: '8699546015000', atc: 'N02AB02', origin: 'İMAL', manufacturer: 'GEROT LANNACH / TEVA', equivGroup: 'N02AB02-A1', localEquivCount: 1, yurtDisiList: 'Hayır', fdaShortage: 'Active Shortage', fdaReason: 'Discontinuation', cms: 8, va: 4, short: 7, fda: 72, patterns: ['meperidine', 'meperidin', 'pethidine', 'petidin', 'demerol', 'aldolan'] },
  { no: 8, name: 'AMPHETAMINE', deaSchedule: 'Schedule II', brand: 'ADDERALL XR / EVEKEO', barcode: '8699546016000', atc: 'N06BA01', origin: 'İTHAL', manufacturer: 'TAKEDA / TEVA', equivGroup: 'N06BA01-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'Demand increase & quota', cms: 32, va: 18, short: 35, fda: 190, patterns: ['amphetamine', 'amfetamin', 'adderall', 'evekeo', 'dyanavel'] },
  { no: 9, name: 'LISDEXAMFETAMINE', deaSchedule: 'Schedule II', brand: 'VYVANSE 30/50/70 MG', barcode: '8699546017000', atc: 'N06BA12', origin: 'İTHAL', manufacturer: 'TAKEDA PHARMA', equivGroup: 'N06BA12-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'DEA quota & manufacturing', cms: 24, va: 11, short: 29, fda: 110, patterns: ['lisdexamfetamine', 'lisdexamfetamin', 'lizdeksamfetamin', 'vyvanse', 'elvanse'] },
  { no: 10, name: 'METHYLPHENIDATE', deaSchedule: 'Schedule II', brand: 'CONCERTA / RITALIN 10/18/36/54 MG', barcode: '8699593010100', atc: 'N06BA04', origin: 'İTHAL / İMAL', manufacturer: 'JANSSEN / NOVARTIS / ALİ RAİF', equivGroup: 'N06BA04-A1', localEquivCount: 3, yurtDisiList: 'Hayır', fdaShortage: 'Active Shortage', fdaReason: 'High domestic & global demand', cms: 55, va: 22, short: 44, fda: 230, patterns: ['methylphenidate', 'metilfenidat', 'ritalin', 'concerta', 'medikinet', 'daytrana', 'metadate'] },
  { no: 11, name: 'DEXMETHYLPHENIDATE', deaSchedule: 'Schedule II', brand: 'FOCALIN XR 5/10/20 MG', barcode: '8699546018000', atc: 'N06BA11', origin: 'İTHAL', manufacturer: 'NOVARTIS', equivGroup: 'N06BA11-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'Manufacturing delay', cms: 14, va: 5, short: 11, fda: 60, patterns: ['dexmethylphenidate', 'deksmetilfenidat', 'focalin'] },

  // ⚡ DEA Schedule III (Analjezik & Anestezikler)
  { no: 12, name: 'BUPRENORPHINE', deaSchedule: 'Schedule III', brand: 'SUBOXONE / SUBUTEX / BUTRANS', barcode: '8699546019000', atc: 'N07BC01', origin: 'İTHAL', manufacturer: 'INDIVIOR / RECORDATI', equivGroup: 'N07BC01-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'Demand increase', cms: 30, va: 21, short: 16, fda: 145, patterns: ['buprenorphine', 'buprenorfin', 'subutex', 'suboxone', 'butrans', 'belbuca', 'temgesic', 'transtec'] },
  { no: 13, name: 'KETAMINE', deaSchedule: 'Schedule III', brand: 'KETALAR 50 MG/ML FLAKON', barcode: '8699532750013', atc: 'N01AX03', origin: 'İTHAL', manufacturer: 'PFIZER İLAÇLARI A.Ş.', equivGroup: 'N01AX03-A1', localEquivCount: 1, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'Discontinuation & API delay', cms: 6, va: 5, short: 1, fda: 65, patterns: ['ketamine', 'ketamin', 'ketalar', 'ketanest', 'spravato', 'esketamine', 'esketamin'] },

  // ⚡ DEA Schedule IV (Benzodiazepinler, Sedatifler & Analjezikler)
  { no: 14, name: 'ALPRAZOLAM', deaSchedule: 'Schedule IV', brand: 'XANAX 0.5 MG / 1 MG', barcode: '8699532011244', atc: 'N05BA12', origin: 'İTHAL', manufacturer: 'PFIZER İLAÇLARI A.Ş.', equivGroup: 'N05BA12-A1', localEquivCount: 0, yurtDisiList: 'Evet (Dönemsel)', fdaShortage: 'Kriz Yok', fdaReason: 'Stabil Tedarik', cms: 63, va: 18, short: 0, fda: 179, patterns: ['alprazolam', 'xanax', 'niravam'] },
  { no: 15, name: 'CLONAZEPAM', deaSchedule: 'Schedule IV', brand: 'RIVOTRIL 2 MG TABLET / DAMLA', barcode: '8699508010116', atc: 'N05BA09', origin: 'İTHAL', manufacturer: 'CHEPLAPHARM / DEVA DAĞITIM', equivGroup: 'N05BA09-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'Regulatory & shipping delay', cms: 18, va: 5, short: 40, fda: 250, patterns: ['clonazepam', 'klonazepam', 'rivotril', 'klonopin'] },
  { no: 16, name: 'DIAZEPAM', deaSchedule: 'Schedule IV', brand: 'DIAZEM 2 MG / 5 MG / 10 MG AMPUL', barcode: '8699525091234', atc: 'N05BA01', origin: 'İMAL', manufacturer: 'DEVA HOLDİNG A.Ş.', equivGroup: 'N05BA01-A1', localEquivCount: 4, yurtDisiList: 'Hayır', fdaShortage: 'Kriz Yok', fdaReason: 'Yerli Üretim Yüksek', cms: 35, va: 12, short: 0, fda: 210, patterns: ['diazepam', 'diazem', 'nervium', 'valium', 'diastat'] },
  { no: 17, name: 'LORAZEPAM', deaSchedule: 'Schedule IV', brand: 'ATIVAN 1 MG / 2.5 MG', barcode: '8699532010018', atc: 'N05BA06', origin: 'İTHAL', manufacturer: 'PFIZER İLAÇLARI A.Ş.', equivGroup: 'N05BA06-A1', localEquivCount: 0, yurtDisiList: 'Evet (Ek-1)', fdaShortage: 'Active Shortage', fdaReason: 'Demand increase for the drug', cms: 31, va: 25, short: 11, fda: 221, patterns: ['lorazepam', 'ativan', 'lorabenz'] },
  { no: 18, name: 'TRAMADOL', deaSchedule: 'Schedule IV', brand: 'CONTRAMAL 50 MG / 100 MG RETARD', barcode: '8699514092110', atc: 'N02AX02', origin: 'İMAL', manufacturer: 'ABDİ İBRAHİM İLAÇ SAN.', equivGroup: 'N02AX02-A1', localEquivCount: 5, yurtDisiList: 'Hayır', fdaShortage: 'Kriz Yok', fdaReason: 'Yerli Üretim Kapasitesi Yüksek', cms: 52, va: 9, short: 0, fda: 198, patterns: ['tramadol', 'contramal', 'ultram', 'ultracet', 'tramal', 'zaldiar'] },
  { no: 19, name: 'ZOLPIDEM', deaSchedule: 'Schedule IV', brand: 'SANVAL 5/10 MG / AMBIEN', barcode: '8699546020000', atc: 'N05CF02', origin: 'İMAL / İTHAL', manufacturer: 'SANDOZ / SANOFI', equivGroup: 'N05CF02-A1', localEquivCount: 2, yurtDisiList: 'Hayır', fdaShortage: 'Kriz Yok', fdaReason: 'Stabil Tedarik', cms: 22, va: 10, short: 0, fda: 135, patterns: ['zolpidem', 'ambien', 'sanval', 'stilnox', 'edluar', 'intermezzo'] },
  { no: 20, name: 'ESZOPICLONE', deaSchedule: 'Schedule IV', brand: 'LUNESTA 1/2/3 MG', barcode: '8699546021000', atc: 'N05CF04', origin: 'İTHAL', manufacturer: 'SUNOVION / TEVA', equivGroup: 'N05CF04-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Kriz Yok', fdaReason: 'Stabil Tedarik', cms: 16, va: 6, short: 0, fda: 98, patterns: ['eszopiclone', 'eszopiklon', 'lunesta'] },
  { no: 21, name: 'TEMAZEPAM', deaSchedule: 'Schedule IV', brand: 'RESTORIL 15/30 MG', barcode: '8699546022000', atc: 'N05BA15', origin: 'İTHAL', manufacturer: 'MALLINCKRODT', equivGroup: 'N05BA15-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'Manufacturing delay', cms: 12, va: 4, short: 6, fda: 82, patterns: ['temazepam', 'restoril', 'normison'] },
  { no: 22, name: 'PHENOBARBITAL', deaSchedule: 'Schedule IV', brand: 'LUMINALETTEN / PHENOBARBITAL', barcode: '8699546010042', atc: 'N03AA02', origin: 'İTHAL', manufacturer: 'DESITIN / BAYER', equivGroup: 'N03AA02-A1', localEquivCount: 0, yurtDisiList: 'Evet (Dönemsel)', fdaShortage: 'Active Shortage', fdaReason: 'To Be Discontinued', cms: 18, va: 1, short: 8, fda: 43, patterns: ['phenobarbital', 'fenobarbital', 'luminaletten', 'luminal'] },

  // ⚡ DEA Schedule V (Antikonvülzan / Nöropatik Ağrı)
  { no: 23, name: 'PREGABALIN', deaSchedule: 'Schedule V', brand: 'LYRICA 75/150/300 MG (VE GALARA)', barcode: '8699532150028', atc: 'N03AX16', origin: 'İMAL / İTHAL', manufacturer: 'PFIZER / NOBEL / İLKO', equivGroup: 'N03AX16-A1', localEquivCount: 8, yurtDisiList: 'Hayır', fdaShortage: 'Kriz Yok', fdaReason: 'Çoklu Yerli Üretici', cms: 26, va: 28, short: 0, fda: 597, patterns: ['pregabalin', 'lyrica', 'galara', 'alyse', 'neogaba', 'regapen', 'symra'] },

  // 🇹🇷 TİTCK / SGK Ek-4/A Kontrole Tabi İlave Moleküller
  { no: 24, name: 'BIPERIDEN', deaSchedule: 'TİTCK / Ek-4/A', brand: 'AKINETON 2 MG TAB / 5 MG AMPUL', barcode: '8699546011124', atc: 'N04AA02', origin: 'İMAL', manufacturer: 'LABORATUAR İLAÇ SAN.', equivGroup: 'N04AA02-A1', localEquivCount: 1, yurtDisiList: 'Hayır', fdaShortage: 'Kriz Yok', fdaReason: 'Stabil Yerli Üretim', cms: 12, va: 3, short: 0, fda: 35, patterns: ['biperiden', 'akineton'] },
  { no: 25, name: 'MIDAZOLAM', deaSchedule: 'TİTCK / Ek-4/A', brand: 'DORMICUM 5 MG/5 ML AMPUL', barcode: '8699508750012', atc: 'N05CD08', origin: 'İMAL / İTHAL', manufacturer: 'DEVA HOLDİNG / ROCHE', equivGroup: 'N05CD08-A1', localEquivCount: 3, yurtDisiList: 'Hayır', fdaShortage: 'Active Shortage', fdaReason: 'Demand increase for the drug', cms: 24, va: 16, short: 27, fda: 126, patterns: ['midazolam', 'dormicum', 'versed'] },
  { no: 26, name: 'TIANEPTINE', deaSchedule: 'TİTCK / Ek-4/A', brand: 'STABLON 12.5 MG TABLET', barcode: '8699552010210', atc: 'N06AX14', origin: 'İTHAL', manufacturer: 'SERVİER İLAÇ VE ARAŞTIRMA A.Ş.', equivGroup: 'N06AX14-A1', localEquivCount: 0, yurtDisiList: 'Hayır', fdaShortage: 'Kriz Yok', fdaReason: 'Tek İthal Tedarikçi Bağımlılığı (0 Muadil)', cms: 8, va: 2, short: 0, fda: 14, patterns: ['tianeptine', 'tianeptin', 'stablon', 'coaxil'] },
  { no: 27, name: 'THIOPENTAL', deaSchedule: 'TİTCK / Ek-4/A', brand: 'EKİPENTAL 0.5 G / 1 G FLAKON', barcode: '8699638790114', atc: 'N01AF03', origin: 'İMAL', manufacturer: 'TÜM EKİP İLAÇ A.Ş.', equivGroup: 'N01AF03-A1', localEquivCount: 1, yurtDisiList: 'Hayır', fdaShortage: 'Kriz Yok', fdaReason: 'Ulusal Tek Üretici', cms: 4, va: 2, short: 0, fda: 18, patterns: ['thiopental', 'tiyopental', 'ekipental', 'pentothal'] },
  { no: 28, name: 'ZOPICLONE', deaSchedule: 'TİTCK / Ek-4/A', brand: 'IMOVANE 7.5 MG TABLET', barcode: '8699809010029', atc: 'N05CF01', origin: 'İTHAL', manufacturer: 'SANOFI SAĞLIK ÜRÜNLERİ', equivGroup: 'N05CF01-A1', localEquivCount: 0, yurtDisiList: 'Hayır', fdaShortage: 'Kriz Yok', fdaReason: 'Tek İthal Tedarikçi', cms: 15, va: 4, short: 0, fda: 123, patterns: ['zopiclone', 'zopiklon', 'imovane'] },

  // 🇨🇭 İsviçre Kontrol Listesi & İlave Benzodiazepinler (Liste A & B)
  { no: 29, name: 'ALFENTANIL', deaSchedule: 'İsviçre Liste A / S-II', brand: 'RAPIFEN 0.5 MG/ML AMPUL / ALFENTA', barcode: '8699546023000', atc: 'N01AH02', origin: 'İTHAL', manufacturer: 'JANSSEN / JOHNSON & JOHNSON', equivGroup: 'N01AH02-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'Manufacturing constraint', cms: 5, va: 2, short: 3, fda: 25, patterns: ['alfentanil', 'rapifen', 'alfenta'] },
  { no: 30, name: 'BROMAZEPAM', deaSchedule: 'İsviçre Liste B / S-IV', brand: 'LEXOTANIL / LEXOTAN 1.5/3 MG', barcode: '8699508010200', atc: 'N05BA08', origin: 'İTHAL', manufacturer: 'ROCHE / CHEPLAPHARM', equivGroup: 'N05BA08-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Kriz Yok', fdaReason: 'Stabil Tedarik', cms: 8, va: 3, short: 0, fda: 15, patterns: ['bromazepam', 'lexotanil', 'lexotan'] },
  { no: 31, name: 'CHLORDIAZEPOXIDE', deaSchedule: 'İsviçre Liste B / S-IV', brand: 'LIBRAX (KLORDİAZEPOKSİT + KLİDİNYUM) / LIBRIUM', barcode: '8699508010300', atc: 'N05BA02', origin: 'İMAL / İTHAL', manufacturer: 'DEVA HOLDİNG / VALEANT', equivGroup: 'N05BA02-A1', localEquivCount: 1, yurtDisiList: 'Hayır', fdaShortage: 'Active Shortage', fdaReason: 'Discontinuation & API delay', cms: 20, va: 8, short: 4, fda: 60, patterns: ['chlordiazepoxide', 'klordiazepoksit', 'librax', 'librium'] },
  { no: 32, name: 'CLOBAZAM', deaSchedule: 'İsviçre Liste B / S-IV', brand: 'FRISIUM 10 MG TABLET / ONFI', barcode: '8699809010100', atc: 'N05BA09', origin: 'İTHAL', manufacturer: 'SANOFI SAĞLIK / LUNDBECK', equivGroup: 'N05BA09-A2', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'High demand', cms: 14, va: 6, short: 5, fda: 48, patterns: ['clobazam', 'klobazam', 'frisium', 'onfi'] },
  { no: 33, name: 'CLORAZEPATE', deaSchedule: 'İsviçre Liste B / S-IV', brand: 'TRANXENE 5/10/15 MG KAPSÜL', barcode: '8699809010200', atc: 'N05BA05', origin: 'İTHAL', manufacturer: 'SANOFI SAĞLIK ÜRÜNLERİ', equivGroup: 'N05BA05-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Kriz Yok', fdaReason: 'Tek İthal Tedarikçi', cms: 9, va: 4, short: 0, fda: 32, patterns: ['clorazepate', 'klorazepat', 'tranxene', 'tranxilium'] },
  { no: 34, name: 'FLUNITRAZEPAM', deaSchedule: 'İsviçre Liste B / S-IV', brand: 'ROHYPNOL 1 MG TABLET', barcode: '8699508010400', atc: 'N05CD03', origin: 'İTHAL', manufacturer: 'ROCHE', equivGroup: 'N05CD03-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Kriz Yok', fdaReason: 'Kontrole Tabi', cms: 4, va: 1, short: 0, fda: 12, patterns: ['flunitrazepam', 'rohypnol'] },
  { no: 35, name: 'FLURAZEPAM', deaSchedule: 'İsviçre Liste B / S-IV', brand: 'DALMANE 15/30 MG KAPSÜL', barcode: '8699508010500', atc: 'N05CD01', origin: 'İTHAL', manufacturer: 'VALEANT / MYLAN', equivGroup: 'N05CD01-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'To Be Discontinued', cms: 6, va: 2, short: 2, fda: 22, patterns: ['flurazepam', 'dalmane'] },
  { no: 36, name: 'KETAZOLAM', deaSchedule: 'İsviçre Liste B / S-IV', brand: 'SOLATRAN 15/30/45 MG KAPSÜL', barcode: '8699546024000', atc: 'N05BA16', origin: 'İTHAL', manufacturer: 'PFIZER / FERRER', equivGroup: 'N05BA16-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Kriz Yok', fdaReason: 'Stabil Tedarik', cms: 3, va: 1, short: 0, fda: 10, patterns: ['ketazolam', 'solatran', 'ansietan'] },
  { no: 37, name: 'LORMETAZEPAM', deaSchedule: 'İsviçre Liste B / S-IV', brand: 'NOCTAMID 1/2 MG TABLET', barcode: '8699546025000', atc: 'N05CD06', origin: 'İTHAL', manufacturer: 'BAYER PHARMA', equivGroup: 'N05CD06-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Kriz Yok', fdaReason: 'Stabil Tedarik', cms: 5, va: 2, short: 0, fda: 14, patterns: ['lormetazepam', 'noctamid', 'loramet'] },
  { no: 38, name: 'NITRAZEPAM', deaSchedule: 'İsviçre Liste B / S-IV', brand: 'MOGADON 5 MG TABLET', barcode: '8699508010600', atc: 'N05CD02', origin: 'İTHAL', manufacturer: 'MEDA PHARMA / ROCHE', equivGroup: 'N05CD02-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'API constraint', cms: 7, va: 3, short: 1, fda: 18, patterns: ['nitrazepam', 'mogadon', 'alodorm'] },
  { no: 39, name: 'OXAZEPAM', deaSchedule: 'İsviçre Liste B / S-IV', brand: 'SERAX / SOBRIL 10/15/30 MG', barcode: '8699546026000', atc: 'N05BA04', origin: 'İTHAL', manufacturer: 'PFIZER / WYETH', equivGroup: 'N05BA04-A1', localEquivCount: 0, yurtDisiList: 'Evet', fdaShortage: 'Active Shortage', fdaReason: 'Manufacturing delay', cms: 11, va: 5, short: 3, fda: 45, patterns: ['oxazepam', 'oksazepam', 'serax', 'sobril', 'alopam'] }
];

const greenAliases = {
  'FENTANIL': 'FENTANYL',
  'MORFIN': 'MORPHINE',
  'OKSIKODON': 'OXYCODONE',
  'HIDROMORFON': 'HYDROMORPHONE',
  'METADON': 'METHADONE',
  'HIDROKODON': 'HYDROCODONE',
  'MEPERIDIN': 'MEPERIDINE',
  'PETIDIN': 'MEPERIDINE',
  'PETHIDINE': 'MEPERIDINE',
  'AMFETAMIN': 'AMPHETAMINE',
  'LIZDEKSAMFETAMIN': 'LISDEXAMFETAMINE',
  'LISDEXAMFETAMIN': 'LISDEXAMFETAMINE',
  'METILFENIDAT': 'METHYLPHENIDATE',
  'DEKSMETILFENIDAT': 'DEXMETHYLPHENIDATE',
  'BUPRENORFIN': 'BUPRENORPHINE',
  'KETAMIN': 'KETAMINE',
  'KLONAZEPAM': 'CLONAZEPAM',
  'FENOBARBITAL': 'PHENOBARBITAL',
  'ESZOPIKLON': 'ESZOPICLONE',
  'TIANEPTIN': 'TIANEPTINE',
  'TIYOPENTAL': 'THIOPENTAL',
  'ZOPIKLON': 'ZOPICLONE',
  'KLORDIAZEPOKSIT': 'CHLORDIAZEPOXIDE',
  'KLOBAZAM': 'CLOBAZAM',
  'KLORAZEPAT': 'CLORAZEPATE',
  'OKSAZEPAM': 'OXAZEPAM'
};

function normalizeMedText(str) {
  if (!str) return '';
  return String(str)
    .replace(/İ/g, 'I').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/Ş/g, 'S')
    .replace(/ç/g, 'c').replace(/Ç/g, 'C').replace(/ğ/g, 'g').replace(/Ğ/g, 'G')
    .replace(/ö/g, 'o').replace(/Ö/g, 'O').replace(/ü/g, 'u').replace(/Ü/g, 'U')
    .toLowerCase().trim();
}

function getTurkeyGreenMed(str) {
  if (!str) return null;
  const norm = normalizeMedText(str);
  for (const m of turkeyGreenMeds) {
    if (m.patterns) {
      for (const p of m.patterns) {
        const regex = new RegExp(`(?:^|[^a-z0-9])${p}(?:$|[^a-z0-9])`, 'i');
        if (regex.test(norm)) return m;
      }
    }
  }
  return null;
}

let currentGreenFilter = 'all';

function casesPage() {
  const guide = guideBanner(
    "Türkiye'nin resmi yeşil reçete ve kontrole tabi psikotrop ilaçlarının SGK Ek-4/A, TİTCK ve FDA verileriyle birleştirilmiş ulusal analiz merkezidir.",
    "İlaçların yerli formülasyon mu (İMAL) yoksa %100 ithal mi (İTHAL) olduğunu, SGK Eşdeğer Gruplarını, yerli muadil sayılarını ve yapılandırılabilir tedarik risk skorunu gösterir.",
    "Filtre butonlarıyla yerli/ithal durumunu süzün; 'Risk Puanı Modeli' sekmesinden ağırlıkları değiştirdiğinizde bu sayfadaki skorlar anında güncellenir."
  );

  const enriched = turkeyGreenMeds.map(m => ({
    ...m,
    calculatedRisk: calculateDrugScore(m, state.riskWeights)
  }));

  const filtered = enriched.filter(m => {
    if (currentGreenFilter === 'imported') return m.origin.includes('İTHAL');
    if (currentGreenFilter === 'local') return m.origin.includes('İMAL');
    if (currentGreenFilter === 'highRisk') return m.calculatedRisk >= 60;
    return true;
  });

  const getRiskPill = (score) => {
    if (score >= 60) return `<span class="risk-pill high">YÜKSEK (${score})</span>`;
    if (score >= 40) return `<span class="risk-pill med">ORTA (${score})</span>`;
    return `<span class="risk-pill low">DÜŞÜK (${score})</span>`;
  };

  page.innerHTML = header('Yeşil Reçete & Türkiye Tedarik Riski', 'SGK Ek-4/A geri ödeme listesi, TİTCK ruhsatları ve FDA tedarik krizleriyle çapraz eşleştirilmiş yeşil reçete ilaçları.') + guide + `
    <section class="glass panel">
      <div class="controls" style="margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div class="tabs" style="margin-bottom:0">
          <button class="tab ${currentGreenFilter === 'all' ? 'active' : ''}" onclick="setGreenFilter('all')">Tüm Yeşil Reçete İlaçları (${turkeyGreenMeds.length})</button>
          <button class="tab ${currentGreenFilter === 'imported' ? 'active' : ''}" onclick="setGreenFilter('imported')">Yalnızca İthal İlaçlar</button>
          <button class="tab ${currentGreenFilter === 'local' ? 'active' : ''}" onclick="setGreenFilter('local')">Yerli İmalat Olanlar</button>
          <button class="tab ${currentGreenFilter === 'highRisk' ? 'active' : ''}" onclick="setGreenFilter('highRisk')">Yüksek Riskli Olanlar (Risk ≥ 60)</button>
        </div>
        <button class="button secondary" onclick="location.hash='#riskmodel'" style="font-size:11px;">⚙ Risk Ağırlıklarını Düzenle →</button>
      </div>
      <div class="data-table">
        <table>
          <thead>
            <tr>
              <th>Etkin Madde (INN)</th>
              <th>Türkiye Müstahzar Adı</th>
              <th>SGK Barkod (GTIN)</th>
              <th>WHO ATC</th>
              <th>Menşe Statüsü</th>
              <th>SGK Eşdeğer Grubu</th>
              <th>Yerli Muadil</th>
              <th>FDA Sıkıntı Eşleşmesi</th>
              <th>Dinamik Risk Skoru</th>
              <th>İşlem</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map(item => `
              <tr class="selectable" onclick="goToDrug('${item.name}')" style="cursor:pointer">
                <td><b>${esc(item.name)}</b></td>
                <td><b>${esc(item.brand)}</b><br><small style="color:var(--muted)">${esc(item.manufacturer)}</small></td>
                <td><code>${esc(item.barcode)}</code></td>
                <td><span class="source-tag">${esc(item.atc)}</span></td>
                <td><span class="badge ${item.origin === 'İMAL' ? 'resolved' : 'current'}">${esc(item.origin)}</span></td>
                <td><small>${esc(item.equivGroup)}</small></td>
                <td>${item.localEquivCount > 0 ? `<b style="color:var(--green)">${item.localEquivCount} Muadil</b>` : `<b style="color:var(--red)">Muadil Yok (0)</b>`}</td>
                <td><small>${esc(item.fdaShortage)}</small><br><span class="reason-badge">${esc(item.fdaReason)}</span></td>
                <td>${getRiskPill(item.calculatedRisk)}</td>
                <td><button class="button" style="padding:4px 12px; font-size:11px;" onclick="event.stopPropagation(); goToDrug('${item.name}')">İncele →</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="notice" style="margin-top:16px;">
        💡 <b>Mühendislik Notu:</b> Yukarıdaki risk skorları <b>Risk Puanı Modeli</b> sekmesinde tanımladığınız ağırlıklarla canlı olarak hesaplanmaktadır.
      </div>
    </section>
  `;
}

function setGreenFilter(f) {
  currentGreenFilter = f;
  casesPage();
}

// ==========================================================================
// 2.B. RİSK PUANI MODELİ & AĞIRLIK KONFİGÜRASYONU (RISK MODEL TAB)
// ==========================================================================
function riskModelPage() {
  const guide = guideBanner(
    "Endüstri Mühendisliği Çok Kriterli Karar Verme (MCDM) tabanlı Bileşik Tedarik Kırılganlık Riski (TKR) formülünü ve katsayı ağırlıklarını düzenleme merkezidir.",
    "İthalat bağımlılığı (w1), muadil eksikliği (w2), küresel FDA sıkıntısı (w3), lojistik boğaz gecikmesi (w4) ve monopol riskinin (w5) toplam skora katkısını modeller.",
    "Kaydırıcıları hareket ettirerek katsayıları değiştirin; toplam ağırlığın %100 dengesini izleyin. 'Tüm Sistemde Uygula' butonuna basarak Yeşil Reçete ve Simülasyon sekmelerine aktarın."
  );

  const w = state.riskWeights;
  const totalW = w.w_import + w.w_generic + w.w_fda + w.w_logistics + w.w_concentration;
  const isBalanced = totalW === 100;

  const previewList = turkeyGreenMeds.map(m => ({
    ...m,
    liveScore: calculateDrugScore(m, w)
  })).sort((a, b) => b.liveScore - a.liveScore);

  const getRiskPill = (score) => {
    if (score >= 60) return `<span class="risk-pill high">YÜKSEK (${score})</span>`;
    if (score >= 40) return `<span class="risk-pill med">ORTA (${score})</span>`;
    return `<span class="risk-pill low">DÜŞÜK (${score})</span>`;
  };

  page.innerHTML = header('Risk Puanı Modeli & Ağırlık Konfigüratörü', 'Tedarik Kırılganlık Riski (TKR) matematiksel modelini ve parametre katsayılarını yönetin.') + guide + `
    <section class="glass panel formula-box">
      <h2>Matematiksel Model: Bileşik Tedarik Kırılganlık Riski (TKR)</h2>
      <div class="math-display">
        TKR<sub>i</sub> = [ w<sub>ithal</sub>·C<sub>i,ithal</sub> + w<sub>muadil</sub>·C<sub>i,muadil</sub> + w<sub>fda</sub>·C<sub>i,fda</sub> + w<sub>lojistik</sub>·C<sub>i,lojistik</sub> + w<sub>monopol</sub>·C<sub>i,monopol</sub> ] / ∑ w<sub>k</sub>
      </div>
      <div style="font-size:12px; color:#475569; line-height:1.6;">
        <b>Kriter Puanlama Skalası (0-100):</b>
        <span class="source-tag">C1 (İthalat)</span> İthal: 100, İmal/İthal: 60, Yerli: 20 ·
        <span class="source-tag">C2 (Muadil)</span> 0 Muadil: 100, 1 Muadil: 75, 2: 50, ≥5: 10 ·
        <span class="source-tag">C3 (FDA/Küresel)</span> Aktif Kriz: 100, Yurt Dışı İlaç: 70, Normal: 15 ·
        <span class="source-tag">C4 (Lojistik Boğaz)</span> İthal Rota: 85, Asya API Hammadde: 65 ·
        <span class="source-tag">C5 (Monopol/Tek Üretici)</span> Tek Firma: 90, 2-3 Firma: 50, Rekabetçi: 20
      </div>
    </section>

    <section class="glass panel">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:10px;">
        <h2>Ağırlık Katsayılarını Düzenle (∑ = %100)</h2>
        <div class="tabs" style="margin-bottom:0">
          <button class="tab" onclick="applyPresetWeights('balanced')">Dengeli Model (Varsayılan)</button>
          <button class="tab" onclick="applyPresetWeights('logistics')">Lojistik & Boğaz Odaklı</button>
          <button class="tab" onclick="applyPresetWeights('generic')">Yerli Üretim & Muadil Odaklı</button>
          <button class="tab" onclick="applyPresetWeights('global')">Küresel Kriz (FDA) Odaklı</button>
        </div>
      </div>

      <div class="slider-container">
        <div class="slider-card">
          <div class="slider-card-head">
            <b>w₁: İthalat Bağımlılığı</b>
            <span class="slider-val-badge" id="val_w_import">%${w.w_import}</span>
          </div>
          <input type="range" id="slider_w_import" min="0" max="60" step="5" value="${w.w_import}" oninput="updateLiveWeight('w_import', this.value)">
          <small style="color:var(--muted); font-size:11px;">SGK Ek-4/A menşe statüsü (İthal vs Yerli İmalat)</small>
        </div>

        <div class="slider-card">
          <div class="slider-card-head">
            <b>w₂: Yerli Muadil Eksikliği</b>
            <span class="slider-val-badge" id="val_w_generic">%${w.w_generic}</span>
          </div>
          <input type="range" id="slider_w_generic" min="0" max="60" step="5" value="${w.w_generic}" oninput="updateLiveWeight('w_generic', this.value)">
          <small style="color:var(--muted); font-size:11px;">SGK Eşdeğer Grubu'ndaki alternatif jenerik sayısı</small>
        </div>

        <div class="slider-card">
          <div class="slider-card-head">
            <b>w₃: Küresel Kriz (FDA/EMA)</b>
            <span class="slider-val-badge" id="val_w_fda">%${w.w_fda}</span>
          </div>
          <input type="range" id="slider_w_fda" min="0" max="60" step="5" value="${w.w_fda}" oninput="updateLiveWeight('w_fda', this.value)">
          <small style="color:var(--muted); font-size:11px;">FDA Shortages ve TİTCK Yurt Dışı İlaç Listesi</small>
        </div>

        <div class="slider-card">
          <div class="slider-card-head">
            <b>w₄: Lojistik Darboğazı</b>
            <span class="slider-val-badge" id="val_w_logistics">%${w.w_logistics}</span>
          </div>
          <input type="range" id="slider_w_logistics" min="0" max="60" step="5" value="${w.w_logistics}" oninput="updateLiveWeight('w_logistics', this.value)">
          <small style="color:var(--muted); font-size:11px;">IMF PortWatch Süveyş/Kızıldeniz deniz gecikmesi (+16 gün)</small>
        </div>

        <div class="slider-card">
          <div class="slider-card-head">
            <b>w₅: Pazar/Tedarikçi Yoğunlaşması</b>
            <span class="slider-val-badge" id="val_w_concentration">%${w.w_concentration}</span>
          </div>
          <input type="range" id="slider_w_concentration" min="0" max="60" step="5" value="${w.w_concentration}" oninput="updateLiveWeight('w_concentration', this.value)">
          <small style="color:var(--muted); font-size:11px;">Tek tedarikçi veya lisans sahibi tekeli (Monopol)</small>
        </div>
      </div>

      <div class="weight-summary-bar">
        <div>
          <b>Toplam Ağırlık:</b> 
          <span style="font-size:16px; font-weight:700; color:${isBalanced ? '#15803d' : '#b45309'}; margin-left:6px;">%${totalW}</span>
          <span style="font-size:11px; margin-left:8px; color:var(--muted);">${isBalanced ? '✓ Ağırlıklar tam ve dengeli.' : '⚠ Ağırlıklar toplamı %100 değilse otomatik normalize edilir.'}</span>
        </div>
        <div style="display:flex; gap:10px;">
          <button class="button secondary" onclick="applyPresetWeights('balanced')">Varsayılana Sıfırla</button>
          <button class="button" onclick="saveAndApplyWeights()">✓ Kaydet & Tüm Sistemde Uygula</button>
        </div>
      </div>
    </section>

    <section class="glass panel" style="margin-top:20px;">
      <h2>Anlık Risk Puanı ve Sıralama Önizlemesi (Canlı Hesaplama)</h2>
      <div class="data-table">
        <table>
          <thead>
            <tr>
              <th>Sıra</th>
              <th>İlaç (INN / Ticari Adı)</th>
              <th>Menşe Statüsü</th>
              <th>Yerli Muadil</th>
              <th>FDA Durumu</th>
              <th>C1 (İthalat)</th>
              <th>C2 (Muadil)</th>
              <th>C3 (Kriz)</th>
              <th>C4 (Lojistik)</th>
              <th>C5 (Monopol)</th>
              <th>Hesaplanan Risk</th>
              <th>Risk Durumu</th>
            </tr>
          </thead>
          <tbody>
            ${previewList.map((m, idx) => `
              <tr class="selectable" onclick="goToDrug('${m.name}')" style="cursor:pointer">
                <td><b>#${idx + 1}</b></td>
                <td><b>${esc(m.name)}</b><br><small style="color:var(--muted)">${esc(m.brand)}</small></td>
                <td><span class="badge ${m.origin === 'İMAL' ? 'resolved' : 'current'}">${esc(m.origin)}</span></td>
                <td>${m.localEquivCount > 0 ? `${m.localEquivCount} Muadil` : `<span style="color:var(--red); font-weight:700;">Yok (0)</span>`}</td>
                <td><small>${esc(m.fdaShortage)}</small></td>
                <td>${m.origin === 'İTHAL' ? 100 : (m.origin.includes('İTHAL') ? 60 : 20)}</td>
                <td>${m.localEquivCount === 0 ? 100 : (m.localEquivCount === 1 ? 75 : (m.localEquivCount === 2 ? 50 : 30))}</td>
                <td>${m.fdaShortage.includes('Active') ? 100 : (m.yurtDisiList.includes('Evet') ? 70 : 15)}</td>
                <td>${m.origin.includes('İTHAL') ? 85 : 65}</td>
                <td>${m.localEquivCount <= 1 ? 90 : (m.localEquivCount <= 3 ? 50 : 20)}</td>
                <td><b style="font-size:14px; color:${m.liveScore >= 60 ? 'var(--red)' : (m.liveScore >= 40 ? '#b45309' : 'var(--green)')}">${m.liveScore} / 100</b></td>
                <td>${getRiskPill(m.liveScore)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function updateLiveWeight(key, val) {
  state.riskWeights[key] = Number(val);
  const badge = document.querySelector(`#val_${key}`);
  if (badge) badge.textContent = `%${val}`;
  riskModelPage();
}

function applyPresetWeights(preset) {
  if (preset === 'balanced') {
    state.riskWeights = { w_import: 30, w_generic: 25, w_fda: 20, w_logistics: 15, w_concentration: 10 };
  } else if (preset === 'logistics') {
    state.riskWeights = { w_import: 20, w_generic: 15, w_fda: 15, w_logistics: 40, w_concentration: 10 };
  } else if (preset === 'generic') {
    state.riskWeights = { w_import: 20, w_generic: 40, w_fda: 15, w_logistics: 10, w_concentration: 15 };
  } else if (preset === 'global') {
    state.riskWeights = { w_import: 15, w_generic: 15, w_fda: 45, w_logistics: 15, w_concentration: 10 };
  }
  riskModelPage();
}

function saveAndApplyWeights() {
  alert('Ağırlık katsayıları kaydedildi ve Yeşil Reçete Analizi ile Kriz Simülasyonu sekmelerine başarıyla uygulandı!');
  riskModelPage();
}

// ==========================================================================
// 3. KÜRESEL LOJİSTİK & BOĞAZLAR (LOGISTICS TAB)
// ==========================================================================
const tuikTradeData = [
  { country: 'Almanya', share: 22.4, val: '1.054 Milyar $', role: 'Bitmiş İlaç & Orijinal Formülasyon' },
  { country: 'İsviçre', share: 14.1, val: '663 Milyon $', role: 'Biyoteknolojik & Psikotrop Orijinal' },
  { country: 'İtalya', share: 9.8, val: '461 Milyon $', role: 'Bitmiş İlaç & Enjeksiyonluk Flakon' },
  { country: 'ABD', share: 8.6, val: '405 Milyon $', role: 'Özel Yetim İlaçlar & Orijinal Moleküller' },
  { country: 'Fransa', share: 6.9, val: '325 Milyon $', role: 'Sedatif & Nörolojik Müstahzarlar' },
  { country: 'Hindistan', share: 4.8, val: '225 Milyon $', role: 'Aktif Hammadde (API) & Jenerik Bulk' },
  { country: 'Çin', share: 4.2, val: '197 Milyon $', role: 'Temel Kimyasallar & Ham API Bileşenleri' },
  { country: 'Diğer Ülkeler', share: 29.2, val: '1.370 Milyar $', role: 'İrlanda, Belçika, İspanya, Avusturya vb.' }
];

const portwatchData = [
  { name: 'Süveyş Kanalı & Babülmendep (Kızıldeniz)', status: 'KRİTİK DARBOĞAZ', drop: '-%64.2 Geçiş Düşüşü', delay: '+16 Gün Ek Rota (Ümit Burnu)', freight: '+%180 Konteyner Navlun Artışı', severity: 'high', impact: 'Hindistan ve Çin’den Türkiye’ye (Mersin, Ambarlı limanları) gelen aktif farmasötik hammadde (API) sevkiyatları 2-3 hafta gecikmektedir.' },
  { name: 'Hürmüz Boğazı (Basra Körfezi)', status: 'YÜKSEK GERİLİM', drop: '-%8.5 Geçiş Sapması', delay: '+3 Gün Gümrük Beklemesi', freight: '+%35 Sigorta Primi', severity: 'med', impact: 'Bölgesel petrokimya ve farmasötik ambalaj (blister folyosu, tıbbi polimer) sevkiyat koridoru risk altındadır.' },
  { name: 'İstanbul & Çanakkale Boğazları', status: 'NORMAL AKIŞ', drop: '-%2.1 Normal Dalgalanma', delay: '0 Gün (Standart Kılavuzluk)', freight: 'Standart', severity: 'low', impact: 'Karadeniz havzası ve iç dağıtım hatları olağan seyrindedir.' },
  { name: 'Cebelitarık Boğazı (Atlantik Girişi)', status: 'NORMAL AKIŞ', drop: '-%1.4 Normal Dalgalanma', delay: '0 Gün', freight: 'Standart', severity: 'low', impact: 'Batı Avrupa ve ABD transatlantik orijinal ilaç kargo akışı aktiftir.' }
];

function logisticsPage() {
  const guide = guideBanner(
    "TÜİK Dış Ticaret İstatistikleri (Fasıl 30 / HS 3004) ile IMF PortWatch deniz boğazları kriz takip sistemini entegre eden küresel lojistik izleme merkezidir.",
    "Türkiye'nin ilaç ithalatında hangi ülkelere bağımlı olduğunu ve Kızıldeniz/Süveyş gibi kritik boğazlardaki aksamaların Türkiye'ye hammadde akışını nasıl geciktirdiğini sunar.",
    "Ülke bazlı pazar paylarını inceleyin; deniz boğazı göstergeleri üzerinden Asya'dan gelen konteyner gecikme sürelerini (+gün) takip edin."
  );

  page.innerHTML = header('Küresel Lojistik & Ticaret Bağımlılığı', 'TÜİK GTİP 3004 ilaç ithalat menşeileri ve IMF PortWatch canlı deniz boğazı darboğaz verileri.') + guide + `
    <section class="grid stats">
      <article class="glass stat"><span class="stat-label">Yıllık Bitmiş İlaç İthalatı</span><strong>4.7 Milyar $</strong><small>TÜİK Fasıl 30 Verisi</small><span class="trend red">↗</span></article>
      <article class="glass stat"><span class="stat-label">Süveyş / Kızıldeniz Düşüşü</span><strong>-%64.2</strong><small>IMF PortWatch AIS Takibi</small><span class="trend red">↘</span></article>
      <article class="glass stat"><span class="stat-label">Asya API Rota Gecikmesi</span><strong>+16 Gün</strong><small>Ümit Burnu Bypass Rotası</small><span class="trend red">↗</span></article>
      <article class="glass stat"><span class="stat-label">Yerli İlaçta Hammadde İthalatı</span><strong>~%80+</strong><small>Çin & Hindistan Bağımlılığı</small><span class="trend">↗</span></article>
    </section>

    <section class="grid main-grid">
      <article class="glass panel">
        <h2>TÜİK: Türkiye İlaç İthalatının Menşe Ülke Dağılımı (Fasıl 30 / HS 3004)</h2>
        <div class="data-table">
          <table>
            <thead><tr><th>Ülke</th><th>Pay (%)</th><th>Yıllık Hacim</th><th>Tedarik Zincirindeki Rolü</th></tr></thead>
            <tbody>
              ${tuikTradeData.map(t => `
                <tr>
                  <td><b>${t.country}</b></td>
                  <td><div style="display:flex;align-items:center;gap:8px;"><b>%${t.share}</b><div style="width:60px;height:6px;background:#e2e8f0;border-radius:3px;overflow:hidden"><div style="width:${t.share * 3.5}px;height:100%;background:#0284c7"></div></div></div></td>
                  <td>${t.val}</td>
                  <td><small>${t.role}</small></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </article>

      <article class="glass panel">
        <h2>Endüstri Mühendisliği Görüsü</h2>
        <div class="notice">
          <b>İkili Bağımlılık Paradoksu:</b> Türkiye, kutu bazında tüketilen ilaçların yaklaşık %48'ini yerli tesislerde üretmesine rağmen, bu üretimin gerektirdiği <b>aktif kimyasal hammaddelerin (API) %80'inden fazlasını</b> Çin ve Hindistan'dan ithal etmektedir. Dolayısıyla deniz boğazlarındaki lojistik tıkanıklık doğrudan yerli fabrikaları durdurma potansiyeline sahiptir.
        </div>
      </article>
    </section>

    <section class="glass panel" style="margin-top:20px;">
      <h2>IMF PortWatch: Küresel Deniz Boğazları & Lojistik Darboğaz Analizi</h2>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:16px; margin-top:14px;">
        ${portwatchData.map(p => `
          <div class="scenario-card">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
              <b style="font-size:13px; color:#0f172a;">${p.name}</b>
              <span class="risk-pill ${p.severity}">${p.status}</span>
            </div>
            <div style="font-size:12px; margin-bottom:6px;"><b>Gemi Trafik Sapması:</b> <span style="color:${p.severity === 'high' ? 'var(--red)' : 'var(--ink)'}">${p.drop}</span></div>
            <div style="font-size:12px; margin-bottom:6px;"><b>Ortalama Ek Gecikme:</b> <b>${p.delay}</b></div>
            <div style="font-size:12px; margin-bottom:8px;"><b>Navlun Etkisi:</b> ${p.freight}</div>
            <p style="font-size:11px; color:var(--muted); line-height:1.5; margin:0; border-top:1px dashed #cbd5e1; padding-top:8px;">${p.impact}</p>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

// ==========================================================================
// 4. KRİZ SİMÜLASYONU & KARAR DESTEK SİSTEMİ (SIMULATOR TAB)
// ==========================================================================
function simulatorPage() {
  const guide = guideBanner(
    "Endüstri Mühendisliği karar modelleriyle geliştirilmiş; jeopolitik kriz ve rota tıkanmalarının Türkiye ilaç arzına etkisini test eden dinamik 'What-If' simülatörüdür.",
    "Belirli bir kriz senaryosu tetiklendiğinde hangi yeşil reçeteli ilaçların ilk önce tükeneceğini (runout time) ve hangi ilacın yerine hangi muadilin önerildiğini modeller.",
    "Senaryo kartlarından birini seçin (ör. Süveyş Kanalı Kapanması); anlık hesaplanan yeni risk skorlarını ve karar destek aksiyonlarını inceleyin."
  );

  const scenarioMeta = {
    scenario1: {
      title: 'Senaryo 1: Kızıldeniz & Süveyş Boğazı Kapanması',
      subtitle: 'IMF PortWatch verisi temelli: Hindistan & Çin hammadde gemileri Ümit Burnu rotasına sapar; teslimat süresi +16 gün uzar.',
      shockDesc: 'Yerli formülasyon yapan Türk fabrikalarının API hammadde stokları 20 gün içinde tükenme eşiğine gelir.'
    },
    scenario2: {
      title: 'Senaryo 2: Batı Avrupa İhraç Kısıtı & Kur Şoku',
      subtitle: 'TÜİK Fasıl 30 verisi temelli: Almanya, İsviçre ve İtalya menşeli %100 ithal orijinal ilaçlarda %70 arz kesintisi.',
      shockDesc: 'Türkiye’de yerli muadili olmayan ithal yeşil reçeteli ilaçlar (Xanax, Rivotril, Ativan) piyasada bulunamaz hale gelir.'
    },
    scenario3: {
      title: 'Senaryo 3: Küresel Etkin Madde & GMP Kriz Şoku',
      subtitle: 'FDA Drug Shortages temelli: Dünya genelinde ortak hammadde üreticilerinde GMP uyumsuzluğu veya üretim durdurma.',
      shockDesc: 'Hem ithal hem yerli piyasada ortak molekül (Metilfenidat, Klonazepam, Fentanil) krizi başlar.'
    }
  };

  const simResults = turkeyGreenMeds.map(m => {
    let shock = 0;
    let daysLeft = 60;
    let action = '';

    if (state.activeScenario === 'scenario1') {
      if (m.origin.includes('İMAL')) {
        shock = 35; // Yerli ama hammadde Asya'dan geliyor
        daysLeft = 24;
        action = `Yerli üretici ${m.manufacturer} ile acil güvenlik stoğu devreye sokulmalı; alternatif Asya hava kargo koridoru açılmalı.`;
      } else {
        shock = 10;
        daysLeft = 45;
        action = `Avrupa menşeli stoklar olağan seyrinde takip edilmeli.`;
      }
    } else if (state.activeScenario === 'scenario2') {
      if (m.origin.includes('İTHAL')) {
        shock = 45;
        daysLeft = 12;
        if (m.localEquivCount > 0) {
          action = `SGK Eşdeğer Grubu [${m.equivGroup}] üzerinden yerli muadillere reçete geçişi zorunlu kılınmalı.`;
        } else {
          action = `ACİL ALARM: Yerli muadili yok! TİTCK Yurt Dışı İlaç Listesi (Ek-1) kapsamında TEB aracılığıyla acil ithalat kotası tahsis edilmeli.`;
        }
      } else {
        shock = 5;
        daysLeft = 55;
        action = `Yerli üretim talebi karşılamak için vardiya artırmalıdır.`;
      }
    } else { // scenario3
      if (m.fdaShortage.includes('Active')) {
        shock = 40;
        daysLeft = 15;
        action = `Küresel FDA/EMA krizi Türkiye'ye sıçradı. İlacın klinik kullanımında ikinci basamak terapötik alternatif moleküllere geçilmeli.`;
      } else {
        shock = 15;
        daysLeft = 40;
        action = `Genel güvenlik stoğu %25 artırılmalı.`;
      }
    }

    const base = calculateDrugScore(m, state.riskWeights);
    const simRisk = Math.min(100, base + shock);
    return { ...m, baseRisk: base, simRisk, daysLeft, action };
  }).sort((a, b) => b.simRisk - a.simRisk);

  page.innerHTML = header('Kriz Simülasyonu & Karar Destek Masası', 'Gerçek lojistik ve ticaret verilerine dayalı "What-If" kesinti senaryoları simülatörü.') + guide + `
    <section class="glass panel">
      <h2>1. Kriz Senaryosu Seçimi</h2>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:14px; margin-top:12px;">
        <div class="scenario-card ${state.activeScenario === 'scenario1' ? 'active' : ''}" onclick="setScenario('scenario1')">
          <div style="font-size:11px; font-weight:700; color:#0284c7; margin-bottom:4px;">LOJİSTİK DARBOĞAZI</div>
          <b style="font-size:13px; display:block; margin-bottom:6px;">Kızıldeniz & Süveyş Boğazı Tıkanması</b>
          <p style="font-size:11px; color:var(--muted); margin:0;">Hindistan/Çin hammadde sevkiyatı +16 gün gecikir. Yerli fabrikalarda API kıtlığı başlar.</p>
        </div>
        <div class="scenario-card ${state.activeScenario === 'scenario2' ? 'active' : ''}" onclick="setScenario('scenario2')">
          <div style="font-size:11px; font-weight:700; color:#b45309; margin-bottom:4px;">DIŞ TİCARET & İTHALAT ŞOKU</div>
          <b style="font-size:13px; display:block; margin-bottom:6px;">Batı Avrupa İhraç Kısıtı & Kur Şoku</b>
          <p style="font-size:11px; color:var(--muted); margin:0;">Almanya, İsviçre ve İtalya'dan gelen %100 bitmiş ithal ilaç akışı %70 daralır.</p>
        </div>
        <div class="scenario-card ${state.activeScenario === 'scenario3' ? 'active' : ''}" onclick="setScenario('scenario3')">
          <div style="font-size:11px; font-weight:700; color:#b91c1c; margin-bottom:4px;">KÜRESEL KALİTE & GMP ŞOKU</div>
          <b style="font-size:13px; display:block; margin-bottom:6px;">FDA/EMA Ortak Hammadde Krizi</b>
          <p style="font-size:11px; color:var(--muted); margin:0;">FDA listesindeki etkin maddelerin küresel üretimi durur; tedarik zinciri felç olur.</p>
        </div>
      </div>
    </section>

    <section class="glass panel" style="margin-top:20px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <div>
          <h2 style="margin:0">${scenarioMeta[state.activeScenario].title}</h2>
          <p style="font-size:12px; color:var(--muted); margin:4px 0 0;">${scenarioMeta[state.activeScenario].subtitle}</p>
        </div>
        <span class="badge current">Aktif Simülasyon</span>
      </div>

      <div class="data-table">
        <table>
          <thead>
            <tr>
              <th>İlaç (INN / Marka)</th>
              <th>Menşe Statüsü</th>
              <th>Önceki Risk</th>
              <th>Simüle Edilmiş Risk</th>
              <th>Tahmini Stok Tükenme</th>
              <th>Endüstri Mühendisi Karar Destek Önerisi</th>
            </tr>
          </thead>
          <tbody>
            ${simResults.map(r => `
              <tr class="selectable" onclick="goToDrug('${r.name}')" style="cursor:pointer">
                <td><b>${esc(r.name)}</b><br><small style="color:var(--muted)">${esc(r.brand)}</small></td>
                <td><span class="badge ${r.origin === 'İMAL' ? 'resolved' : 'current'}">${esc(r.origin)}</span></td>
                <td><b>${r.baseRisk} / 100</b></td>
                <td><b style="color:${r.simRisk >= 85 ? 'var(--red)' : r.simRisk >= 65 ? '#b45309' : 'var(--green)'}; font-size:14px;">${r.simRisk} / 100</b></td>
                <td><b style="color:${r.daysLeft <= 15 ? 'var(--red)' : '#1e293b'}">${r.daysLeft} Gün</b></td>
                <td style="max-width:320px; font-size:11px; line-height:1.4;"><span style="color:#0369a1; font-weight:600;">⚡ Aksiyon:</span> ${esc(r.action)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function setScenario(sc) {
  state.activeScenario = sc;
  simulatorPage();
}

// ==========================================================================
// 5. İLAÇ İNCELEYİCİ & VERİ KÜMESİ (EXPLORER & DATASETS)
// ==========================================================================
async function explorer() {
  state.page = 1;
  await recordsPage('explorer');
}

async function recordsPage(mode = 'datasets') {
  const isExplorer = mode === 'explorer';
  const source = isExplorer ? '' : `&source=${encodeURIComponent(state.dataset)}`;
  const query = state.query ? `&q=${encodeURIComponent(state.query)}` : '';
  const reason = isExplorer && state.reason ? `&reason=${encodeURIComponent(state.reason)}` : '';
  const gSearch = document.querySelector('#globalSearch');
  if (gSearch && gSearch.value !== state.query) gSearch.value = state.query;

  const guide = isExplorer
    ? guideBanner(
        "Sistemdeki tüm ilaç kayıtlarını tek tek arayıp derinlemesine profillerini inceleyebileceğiniz Birleşik İlaç Tarayıcısıdır.",
        "Seçilen ilacın FDA ruhsatını, NDC ambalaj kodlarını, geçmiş tedarik krizlerini, CMS Medicare harcama trendini ve VA sözleşme fiyatlarını tek ekranda bağlar.",
        "Arama kutusuna ilaç adı veya NDC yazın; sonuç listesinden ilacı seçerek 6 veri kaynağının çapraz eşleştiği birleşik profili görüntüleyin."
      )
    : guideBanner(
        "Sistemde kullanılan 6 ham veri kümesini (FDA, NDC, CMS, VA) kaynak bazında ayrı ayrı filtreleyip ham kayıtları inceleme alanıdır.",
        "Ham veritabanı bütünlüğünü, veri alanlarını (raw JSON) ve kaynak bazlı kayıt sayısını şeffaf biçimde sunar.",
        "Veri Kaynağı açılır kutusundan istediğiniz veri tabanını seçin; sayfalama butonlarıyla kayıtları tarayın."
      );

  page.innerHTML = header(isExplorer ? 'İlaç İnceleyici' : 'Veri Kümesi İnceleyici', isExplorer ? 'Bir ilacı seçin; FDA, NDC, tedarik sıkıntısı, CMS ve VA kayıtlarındaki ilişkileri görün.' : 'Kaynak dosyalarını açmadan kayıtları süzün ve ayrıntılarını inceleyin.') + guide + '<div class="empty glass">Kayıtlar yükleniyor…</div>';
  try {
    const [data, reasonData] = await Promise.all([
      api(`/api/records?page=${state.page}&limit=25${source}${query}${reason}`),
      isExplorer ? api('/api/shortage-reasons').catch(() => null).then(catalog => catalog?.reasons?.length ? catalog : api('/api/records?source=Drug%20Shortages&page=1&limit=2000').then(fda => {
        const counts = new Map();
        (fda.rows || []).forEach(row => {
          let reason = String(row.shortage_reason || '').trim();
          reason = reason || 'Belirtilmemiş';
          counts.set(reason, (counts.get(reason) || 0) + 1);
        });
        return { reasons: [...counts].map(([reason, count]) => ({
          reason: reason === 'Other' ? 'Aktif Kriz (Diğer Neden)' : reason,
          value: reason,
          count
        })) };
      })) : Promise.resolve({ reasons: [] })
    ]);
    const reasonOptions = new Map((reasonData.reasons || []).map(item => {
      const rawReason = typeof item === 'string' ? item : item.reason;
      const reason = rawReason === 'Other' ? 'Aktif Kriz (Diğer Neden)' : rawReason;
      return [reason, { value: typeof item === 'string' ? rawReason : (item.value || rawReason), count: typeof item === 'string' ? null : item.count }];
    }));
    if (!reasonOptions.has('Belirtilmemiş')) reasonOptions.set('Belirtilmemiş', { value: 'Belirtilmemiş', count: null });
    const sortedReasonOptions = [...reasonOptions.entries()].sort((a, b) => a[0].localeCompare(b[0], 'tr'));
    page.innerHTML = header(isExplorer ? 'İlaç İnceleyici' : 'Veri Kümesi İnceleyici', isExplorer ? 'Bir ilacı seçin; kaynaklardaki bütün ilişkili bilgileri aynı yerde görün.' : 'Kaynak dosyalarını açmadan kayıtları süzün ve ayrıntılarını inceleyin.') + guide + `
      <section class="glass panel">
        <div class="controls" style="margin-bottom:14px">
          ${!isExplorer ? `<label style="font-size:12px;font-weight:600;display:flex;align-items:center;gap:8px;color:var(--muted)">Veri Kaynağı: <select id="sourceSelect">${Object.entries(sourceNames).map(([k, v]) => `<option value="${k}" ${k === state.dataset ? 'selected' : ''}>${v}</option>`).join('')}</select></label>` : ''}
          ${isExplorer ? `<label style="font-size:12px;font-weight:600;display:flex;align-items:center;gap:8px;color:var(--muted)">Sıkıntı Nedeni: <select id="reasonSelect"><option value="">Tüm sıkıntı nedenleri</option>${sortedReasonOptions.map(([item, meta]) => `<option value="${esc(meta.value)}" ${meta.value === state.reason ? 'selected' : ''}>${esc(item)}${meta.count != null ? ` · ${Number(meta.count).toLocaleString('tr-TR')} ilaç` : ''}</option>`).join('')}</select></label>` : ''}
        </div>
        <div class="data-table">
          <table>
            <thead>
              <tr>
                ${isExplorer ? `<th>İlaç / Ürün</th><th>Üretici / Tedarikçi</th><th>NDC</th><th>Sıkıntı Nedeni</th>` : `<th>İlaç / Ürün</th><th>Üretici / Tedarikçi</th><th>NDC</th><th>Yıl</th><th>Durum</th><th>Sıkıntı Nedeni</th><th>Kaynak</th>`}
              </tr>
            </thead>
            <tbody>${recordRows(data.rows, true, isExplorer)}</tbody>
          </table>
        </div>
        <div class="pagination">
          <span>${data.total.toLocaleString('tr-TR')} kayıttan ${(data.page - 1) * data.limit + 1}–${Math.min(data.page * data.limit, data.total)}</span>
          <div>
            <button class="button secondary" id="prev" ${data.page === 1 ? 'disabled' : ''}>← Önceki</button>
            <button class="button secondary" id="next" ${data.page * data.limit >= data.total ? 'disabled' : ''}>Sonraki →</button>
          </div>
        </div>
      </section>`;
    document.querySelector('#sourceSelect')?.addEventListener('change', e => { state.dataset = e.target.value; state.page = 1; recordsPage(mode); });
    document.querySelector('#reasonSelect')?.addEventListener('change', e => { state.reason = e.target.value; state.page = 1; recordsPage(mode); });
    document.querySelector('#prev').onclick = () => { state.page--; recordsPage(mode); };
    document.querySelector('#next').onclick = () => { state.page++; recordsPage(mode); };
    document.querySelectorAll('tr.selectable').forEach(row => row.onclick = () => detail(row.dataset.id));
  } catch (error) { page.innerHTML = header(isExplorer ? 'İlaç İnceleyici' : 'Veri Kümesi İnceleyici', '') + guide + dbMessage(error); }
}

function renderGreenDetail(m) {
  const isZeroEquiv = m.localEquivCount === 0;
  const isImported = m.origin.includes('İTHAL');
  const liveScore = calculateDrugScore(m, state.riskWeights);
  const riskClass = liveScore >= 60 ? 'high' : (liveScore >= 40 ? 'med' : 'low');
  const riskLabel = liveScore >= 60 ? 'YÜKSEK' : (liveScore >= 40 ? 'ORTA' : 'DÜŞÜK');

  page.innerHTML = header(
    `${m.name} (${m.brand})`,
    'T.C. Sağlık Bakanlığı TİTCK Yeşil Reçete & SGK Ek-4/A Ulusal Tedarik Kriz Profili'
  ) + `
    <div style="margin-bottom:16px;">
      <button class="button secondary" onclick="shortagePageV2()" style="font-size:12px;">← Tedarik Sıkıntısı Analizi'ne Dön</button>
      <button class="button" onclick="goToDrug('${m.name}')" style="font-size:12px; margin-left:8px;">🌐 Birleşik İlaç Profilinde Ara →</button>
    </div>

    <section class="glass panel">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:16px; border-bottom:1px solid rgba(0,0,0,0.06); padding-bottom:12px;">
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="font-size:24px;">🟢</span>
          <div>
            <h2 style="margin:0; font-size:18px; font-family:Outfit;">${esc(m.brand)} <span style="font-size:13px; color:var(--muted); font-weight:normal;">(${esc(m.name)})</span></h2>
            <div style="font-size:12px; color:#475569; margin-top:2px;">
              SGK Barkod: <code>${esc(m.barcode)}</code> · WHO ATC: <span class="source-tag">${esc(m.atc)}</span> · Üretici: <b>${esc(m.manufacturer)}</b>
            </div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="badge ${isImported ? 'current' : 'resolved'}" style="font-size:12px; padding:6px 12px;">
            ${esc(m.origin)}
          </span>
          <span class="risk-pill ${riskClass}" style="font-size:12px; padding:6px 12px;">
            ${riskLabel} (${liveScore})
          </span>
        </div>
      </div>

      <div class="detail-grid">
        ${field('Etkin Madde (INN)', m.name, 'TİTCK Yeşil Reçete')}
        ${field('Müstahzar Adı', m.brand, 'SGK Ek-4/A')}
        ${field('Menşe Statüsü', m.origin, 'Ruhsat')}
        ${field('Ruhsat Sahibi / Üretici', m.manufacturer, 'TİTCK')}
        ${field('SGK Barkod (GTIN)', m.barcode, 'SGK')}
        ${field('SGK Eşdeğer Grubu', m.equivGroup, 'SGK Geri Ödeme')}
        ${field('Yerli Muadil Sayısı', isZeroEquiv ? '0 Yerli Muadil (Kritik Monopol)' : `${m.localEquivCount} Yerli Muadil`, isZeroEquiv ? 'Kritik Risk' : 'Mevcut')}
        ${field('SGK Ek-1 Yurt Dışı İlaç', m.yurtDisiList, 'SGK Kriz Protokolü')}
        ${field('FDA Kriz Eşleşmesi', m.fdaShortage, 'openFDA')}
        ${field('FDA Kriz / Kök Neden', m.fdaReason, 'openFDA')}
      </div>
    </section>

    <section class="grid main-grid" style="margin-top:18px;">
      <article class="glass panel">
        <h2>🇹🇷 Türkiye Ulusal Tedarik Kriz Değerlendirmesi</h2>
        <div style="padding:14px; border-radius:10px; background:${isZeroEquiv ? '#fef2f2' : '#f0fdf4'}; border:1px solid ${isZeroEquiv ? '#fecaca' : '#bbf7d0'}; margin-top:12px;">
          <b style="color:${isZeroEquiv ? '#991b1b' : '#166534'}; font-size:13px;">
            ${isZeroEquiv ? '🚨 Kritik İthalat Bağımlılığı & Monopol Riski:' : '🟢 Güvenceli Ulusal İmalat / Muadil Kapasitesi:'}
          </b>
          <p style="font-size:12px; color:#1e293b; margin:6px 0 0 0; line-height:1.5;">
            ${isZeroEquiv 
              ? `Bu molekül Türkiye'de <b>0 yerli muadile</b> sahiptir ve tamamen <b>${esc(m.manufacturer)}</b> tarafından yurt dışından ithal edilmektedir. Tedarik zincirindeki herhangi bir aksamada serbest eczanelerde ve kliniklerde anında yokluğa düşmekte, hastalar SGK Ek-1 yurt dışı ilaç listesi ve TEB acil ithalat protokolüne mecbur kalmaktadır.` 
              : `Bu molekülün Türkiye pazarında <b>${m.localEquivCount} adet yerli üretilmiş muadili</b> bulunmaktadır. İthalat kesintilerinde yerli imalatçılar devreye sokularak kriz hızla absorbe edilebilir.`}
          </p>
        </div>

        <div style="margin-top:14px;">
          <h3 style="font-size:13px; font-family:Outfit; margin-bottom:6px;">Önerilen Endüstri Mühendisliği Aksiyon Planı</h3>
          <div style="font-size:12px; line-height:1.5; color:#334155;">
            ${isZeroEquiv ? `
              <b>1. SGK Ek-1 & TEB Acil İthalat:</b> Tedarik kesintisi halinde TEB üzerinden acil kota temini.<br>
              <b>2. Alternatif Fason / Yerli Lisanslama:</b> TİTCK tarafından yerli üreticilere eşdeğer ruhsatlandırma teşviki sağlanması.<br>
              <b>3. Emniyet Stoğu Güvencesi:</b> Depocularda en az 90 günlük tampon stok bulundurulması.
            ` : `
              <b>1. Yerli Üretici Kota Tahsisi:</b> İthal ürün aksadığında yerli üreticilere üretim kotası aktarımı.<br>
              <b>2. İTS Stok İzleme:</b> İl bazlı stok dengesizliklerinin önlenmesi.<br>
              <b>3. Dinamik Sipariş Noktası (ROP):</b> Düzenli talep projeksiyonlarıyla stok optimizasyonu.
            `}
          </div>
        </div>
      </article>

      <article class="glass panel">
        <h2>📊 Çok Kriterli Karar Verme (MCDM) Risk Puanı Analizi</h2>
        <div style="font-size:12.5px; color:#475569; margin-top:8px;">
          Canlı Hesaplanan Kırılganlık Skoru: <span class="risk-pill ${riskClass}" style="font-size:13px; padding:4px 10px;">${riskLabel} (${liveScore}/100)</span>
        </div>
        <div style="margin-top:14px; display:flex; flex-direction:column; gap:8px;">
          <div style="display:flex; justify-content:space-between; font-size:12px;">
            <span>İthalat Bağımlılığı Kriteri (w₁=%${state.riskWeights.w_import}):</span>
            <b>${isImported ? '100 / 100' : '20 / 100'}</b>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px;">
            <span>Yerli Muadil Yokluğu Kriteri (w₂=%${state.riskWeights.w_generic}):</span>
            <b>${isZeroEquiv ? '100 / 100 (0 Muadil)' : `${Math.max(10, 100 - m.localEquivCount * 25)} / 100`}</b>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px;">
            <span>FDA Küresel Kriz Kriteri (w₃=%${state.riskWeights.w_fda}):</span>
            <b>${m.fdaShortage.includes('Active') ? '100 / 100' : (m.yurtDisiList.includes('Evet') ? '70 / 100' : '15 / 100')}</b>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px;">
            <span>Lojistik Boğaz Riski (w₄=%${state.riskWeights.w_logistics}):</span>
            <b>${isImported ? '85 / 100' : '40 / 100'}</b>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px;">
            <span>Pazar Konsantrasyonu / Monopol (w₅=%${state.riskWeights.w_concentration}):</span>
            <b>${isZeroEquiv ? '90 / 100' : '30 / 100'}</b>
          </div>
        </div>
        <button class="button secondary" onclick="location.hash='#riskmodel'" style="margin-top:16px; font-size:11px; width:100%;">
          ⚙ Risk Ağırlıklarını Risk Modeli Sekmesinde Düzenle →
        </button>
      </article>
    </section>
  `;
}

async function detail(id) {
  if (typeof id === 'string' && id.startsWith('green-')) {
    const medKey = id.replace('green-', '').toUpperCase();
    const m = turkeyGreenMeds.find(x => x.name.toUpperCase() === medKey) || getTurkeyGreenMed(medKey);
    if (m) {
      renderGreenDetail(m);
      return;
    }
  }

  page.innerHTML = header('Birleşik İlaç Profili', 'Seçili kayıt ve kaynaklar arası ilişkiler yükleniyor…') + '<div class="empty glass">Yükleniyor…</div>';
  try {
    const data = await api(`/api/records/${id}`);
    const r = data.record;
    const greenMatch = getTurkeyGreenMed(r.generic_name || '') || getTurkeyGreenMed(r.brand_name || '');
    const groups = Object.groupBy(data.related, x => x.source);
    const isGreen = Boolean(greenMatch) || greenMeds.test(r.generic_name || '') || greenMeds.test(r.brand_name || '');
    const alts = getAlternativeManufacturers(r);
    const greenBadge = '';
    page.innerHTML = header(`${label(r)}${greenBadge}`, 'FDA, NDC, tedarik sıkıntısı, CMS ve VA kaynaklarındaki mevcut kayıtlar.') + `
      ${greenMatch ? `
        <div class="glass panel" style="margin-bottom:18px; padding:14px 20px; border-left:4px solid #10b981; background:linear-gradient(135deg, rgba(236, 253, 245, 0.9), rgba(240, 249, 255, 0.8));">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <div>
              <div style="display:flex; align-items:center; gap:8px;">
                <span style="font-size:18px;">🟢</span>
                <b style="font-size:13px; color:#065f46; font-family:Outfit;">T.C. Sağlık Bakanlığı TİTCK Yeşil Reçete & SGK Eşleşmesi</b>
                <span class="badge ${greenMatch.origin.includes('İTHAL') ? 'current' : 'resolved'}" style="font-size:10px;">${esc(greenMatch.origin)}</span>
              </div>
              <div style="font-size:11.5px; color:#334155; margin-top:4px;">
                TR Müstahzar: <b>${esc(greenMatch.brand)}</b> (${esc(greenMatch.manufacturer)}) · Barkod: <code>${esc(greenMatch.barcode)}</code> · 
                ${greenMatch.localEquivCount === 0 ? '<b style="color:#b91c1c;">0 Yerli Muadil (Kritik İthal Bağımlısı)</b>' : `<b style="color:#047857;">${greenMatch.localEquivCount} Yerli Muadil</b>`} · 
                SGK: ${esc(greenMatch.equivGroup)} ${greenMatch.yurtDisiList !== 'Hayır' ? `· SGK Ek-1: <b>${esc(greenMatch.yurtDisiList)}</b>` : ''}
              </div>
            </div>
            <button class="button" style="padding:4px 12px; font-size:11px;" onclick="detail('green-${greenMatch.name.toLowerCase()}')">Ulusal Kriz Raporunu Aç →</button>
          </div>
        </div>
      ` : ''}
      <section class="glass panel">
        <div class="detail-grid">
          ${field('Jenerik Ad', r.generic_name, r.source)}
          ${field('Marka Adı', r.brand_name, r.source)}
          ${field('Üretici', r.manufacturer, r.source)}
          ${field('Tedarikçi', r.vendor, r.source)}
          ${alts.length ? field(`Alternatif Üreticiler (${alts.length})`, alts.join(' · '), r.source) : field('Alternatif Üretici', 'Yok (Aynı etken madde & dozaj formunda tek kaynak)', r.source)}
          ${field('NDC', r.ndc || r.product_ndc || r.package_ndc, r.source)}
          ${field('Başvuru Numarası', r.application_no, r.source)}
          ${field('Tedarik Sıkıntısı Durumu', r.shortage_status || (greenMatch ? (greenMatch.localEquivCount === 0 ? 'İthal Bağımlısı (0 Muadil)' : 'Kontrole Tabi') : ''), r.source)}
          ${field('Rapor Yılı', r.report_year, r.source)}
          ${field('Tedarik Sıkıntısı Nedeni', r.shortage_reason || (greenMatch && greenMatch.localEquivCount === 0 ? 'Tek İthal Tedarikçi Bağımlılığı & Yerli Muadil Yokluğu (SGK Ek-1)' : ''), r.source)}
        </div>
      </section>
      <section class="grid main-grid">
        <article class="glass panel">
          <h2>Kaynaklar Arası Eşleşme Durumu</h2>
          ${Object.entries(sourceNames).map(([key, value]) => `
            <div class="source-item">
              <span class="source-icon">${groups[key]?.length ? '✓' : '—'}</span>
              <b>${value}</b>
              <small>${groups[key]?.length ? `${groups[key].length} eşleşen kayıt` : 'Eşleşen kayıt yok'}</small>
            </div>
          `).join('')}
        </article>
        <article class="glass panel">
          <h2>İlişkili Tedarik Sıkıntısı Geçmişi</h2>
          ${groups['Drug Shortages']?.length ? `<table><thead><tr><th>İlaç</th><th>Durum</th><th>Sıkıntı Nedeni</th></tr></thead><tbody>${groups['Drug Shortages'].map(x => `<tr><td>${esc(label(x))}</td><td>${badge(x.shortage_status)}</td><td>${x.shortage_reason ? `<span class="reason-badge">${esc(x.shortage_reason)}</span>` : '<span style="color:var(--muted)">—</span>'}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Eşleşen tedarik sıkıntısı kaydı yok.</p>'}
        </article>
      </section>`;
  } catch (error) { page.innerHTML = header('Birleşik İlaç Profili', '') + dbMessage(error); }
}

// ==========================================================================
// 6. TEDARİK SIKINTISI, TALEP, TEDARİKÇİ, KARŞILAŞTIRMA & EDA
// ==========================================================================
function shortageTable(rows) {
  if (!rows.length) return '<p class="empty notice">Eşleşen tedarik sıkıntısı kaydı bulunamadı.</p>';
  return `<div class="data-table"><table><thead><tr><th>İlaç / Ürün</th><th>Üretici</th><th>NDC</th><th>Durum</th><th>Sıkıntı Nedeni</th><th>Yıl</th></tr></thead><tbody>${rows.map(r => {
    const isGreen = Boolean(getTurkeyGreenMed(r.generic_name || '') || getTurkeyGreenMed(r.brand_name || '')) || greenMeds.test(r.generic_name || '') || greenMeds.test(r.brand_name || '');
    const gb = '';
    return `<tr data-id="${r.id}" class="selectable"><td class="drug-cell"><b>${esc(label(r))}${gb}</b><small>${esc(r.brand_name || r.product_ndc || r.ndc || '—')}</small></td><td>${esc(r.manufacturer || r.vendor || '—')}</td><td>${esc(r.ndc || r.product_ndc || r.package_ndc || '—')}</td><td>${badge(r.shortage_status)}</td><td><span class="reason-badge">${esc(r.shortage_reason || 'Belirtilmemiş')}</span></td><td>${esc(r.report_year || '—')}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}

function scopedTable(rows, emptyText) {
  if (!rows.length) return `<p class="empty notice">${emptyText}</p>`;
  return `<div class="data-table"><table><thead><tr><th>İlaç / Ürün</th><th>Üretici / Tedarikçi</th><th>NDC</th><th>Yıl</th></tr></thead><tbody>${rows.map(r => {
    const isGreen = Boolean(getTurkeyGreenMed(r.generic_name || '') || getTurkeyGreenMed(r.brand_name || '')) || greenMeds.test(r.generic_name || '') || greenMeds.test(r.brand_name || '');
    const gb = '';
    return `<tr data-id="${r.id}" class="selectable"><td class="drug-cell"><b>${esc(label(r))}${gb}</b><small>${esc(r.brand_name || r.product_ndc || r.ndc || '—')}</small></td><td>${esc(r.manufacturer || r.vendor || '—')}</td><td>${esc(r.ndc || r.product_ndc || r.package_ndc || '—')}</td><td>${badge(r.shortage_status)}</td><td><span class="reason-badge">${esc(r.shortage_reason || 'Belirtilmemiş')}</span></td><td>${esc(r.report_year || '—')}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}

let currentShortageQuery = '', currentShortageStatus = '';
let currentSupplierQuery = '';
let currentDemandQuery = '';
let currentDemandCmsRows = [];
let currentDemandCmsPage = 1;
const demandPageSize = 20;

async function fetchAllRecords(source, query = '') {
  const queryParam = query ? `&q=${encodeURIComponent(query)}` : '';
  const first = await api(`/api/records?source=${encodeURIComponent(source)}&page=1&limit=2000${queryParam}`);
  const totalPages = Math.ceil((Number(first.total) || first.rows.length) / (Number(first.limit) || 2000));
  if (totalPages <= 1) return first;
  const pages = await Promise.all(Array.from({ length: totalPages - 1 }, (_, index) =>
    api(`/api/records?source=${encodeURIComponent(source)}&page=${index + 2}&limit=2000${queryParam}`)
  ));
  return { ...first, rows: [first.rows, ...pages.map(page => page.rows)].flat() };
}

function cmsDemandTable(rows, emptyText, pageNo = 1) {
  if (!rows.length) return `<p class="empty notice">${emptyText}</p>`;
  const number = value => value == null || value === '' ? '—' : Number(value).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
  const totalPages = Math.max(1, Math.ceil(rows.length / demandPageSize));
  const page = Math.min(Math.max(1, pageNo), totalPages);
  const visibleRows = rows.slice((page - 1) * demandPageSize, page * demandPageSize);
  return `<div class="data-table"><table><thead><tr><th>İlaç / Ürün</th><th>Yıl</th><th>Reçete Talebi</th><th>Harcama ($)</th><th>Yararlanıcı</th><th>Dozaj Birimi</th></tr></thead><tbody>${visibleRows.map(r => {
    const raw = r.raw_json || {};
    const claims = raw['Total Claims'] ?? raw['Total Claims.1'] ?? raw.total_claims;
    const spending = raw['Total Spending'] ?? raw['Total Spending.1'] ?? raw.total_spending;
    const beneficiaries = raw['Total  Beneficiaries'] ?? raw['Total Beneficiaries'] ?? raw['Total  Beneficiaries.1'];
    const dosageUnits = raw['Total Dosage Units'] ?? raw['Total Dosage Units.1'];
    return `<tr data-id="${r.id}" class="selectable"><td class="drug-cell"><b>${esc(label(r))}</b><small>${esc(r.brand_name || '—')}</small></td><td>${esc(r.report_year || '—')}</td><td><b>${number(claims)}</b></td><td><b>$${number(spending)}</b></td><td>${number(beneficiaries)}</td><td>${number(dosageUnits)}</td></tr>`;
  }).join('')}</tbody></table></div><div class="pagination"><span>${((page - 1) * demandPageSize) + 1}–${Math.min(page * demandPageSize, rows.length)} / ${rows.length.toLocaleString('tr-TR')} kayıt</span><div><button class="button secondary" id="cmsDemandPrev" ${page === 1 ? 'disabled' : ''}>← Önceki</button><button class="button secondary" id="cmsDemandNext" ${page === totalPages ? 'disabled' : ''}>Sonraki →</button></div></div>`;
}

async function shortagePage(query = '', status = '') {
  currentShortageQuery = query; currentShortageStatus = status;
  const guide = guideBanner(
    "ABD FDA Drug Shortages veri tabanındaki güncel ve çözülmüş tüm ilaç tedarik krizlerini kök nedenleriyle analiz eden sekmedir.",
    "İlaçların neden tükendiğini (etkin madde eksikliği, talep artışı, lojistik gecikme, GMP fabrika uyumsuzluğu) ve krizin süresini gösterir.",
    "Durum filtresinden 'Güncel' veya 'Çözüldü' seçin; arama kutusuyla ilgilendiğiniz ilacın dünyadaki tedarik kriz geçmişini denetleyin."
  );

  page.innerHTML = header('Tedarik Sıkıntısı Analizi', 'FDA Drug Shortages kayıtlarını durum, neden, ilaç, NDC ve şirket bilgileriyle inceleyin.') + guide + '<div class="empty glass">Kayıtlar yükleniyor…</div>';
  try {
    const [summary, data] = await Promise.all([
      api('/api/analytics/shortages'),
      api(`/api/records?source=Drug%20Shortages&limit=100${query ? `&q=${encodeURIComponent(query)}` : ''}${status ? `&status=${encodeURIComponent(status)}` : ''}`)
    ]);

    // Smart green fallback: if user searched alprazolam, xanax, concerta, etc. and 0 rows found in FDA
    if (query && data.rows.length === 0) {
      const qLow = query.toLowerCase();
      const matchedGreen = turkeyGreenMeds.filter(m => 
        m.name.toLowerCase().includes(qLow) || m.brand.toLowerCase().includes(qLow)
      );
      if (matchedGreen.length > 0) {
        data.rows = matchedGreen.map(m => ({
          id: `green-${m.name.toLowerCase()}`,
          source: 'Yeşil Reçete (TR)',
          generic_name: m.name,
          brand_name: m.brand,
          manufacturer: m.manufacturer,
          vendor: m.manufacturer,
          ndc: m.barcode,
          product_ndc: m.barcode,
          package_ndc: m.barcode,
          shortage_status: m.fdaShortage.includes('Active') ? 'Current' : (m.origin.includes('İTHAL') && m.localEquivCount === 0 ? 'İthal Bağımlısı' : 'Yerli İmalat'),
          shortage_reason: m.origin.includes('İTHAL') && m.localEquivCount === 0 
            ? 'Tek İthal Tedarikçi Bağımlılığı & Yerli Muadil Yokluğu (SGK Ek-1 Dönemsel İthalat)' 
            : (m.fdaShortage.includes('Active') ? m.fdaReason : (m.fdaReason || 'Kontrole Tabi / Ulusal Kota Takibi')),
          report_year: 2026
        }));
        data.total = data.rows.length;
      }
    }

    // Prioritize green prescription drugs at the top
    data.rows.sort((a, b) => {
      const aGreen = Boolean(getTurkeyGreenMed(a.generic_name || '') || getTurkeyGreenMed(a.brand_name || '')) || greenMeds.test(a.generic_name || '') || greenMeds.test(a.brand_name || '');
      const bGreen = Boolean(getTurkeyGreenMed(b.generic_name || '') || getTurkeyGreenMed(b.brand_name || '')) || greenMeds.test(b.generic_name || '') || greenMeds.test(b.brand_name || '');
      if (aGreen !== bGreen) return aGreen ? -1 : 1;
      return 0;
    });

    page.innerHTML = header('Tedarik Sıkıntısı Analizi', 'FDA Drug Shortages kayıtlarını durum, neden, ilaç, NDC ve şirket bilgileriyle inceleyin.') + guide + `
      <section class="glass panel">
        <div class="controls" style="margin-bottom:14px"><label style="font-size:12px;font-weight:600;display:flex;align-items:center;gap:8px;color:var(--muted)">Durum Süzgeci: <select id="shortageStatus"><option value="">Tüm durumlar</option><option value="Current" ${status === 'Current' ? 'selected' : ''}>Güncel (Devam Eden)</option><option value="Resolved" ${status === 'Resolved' ? 'selected' : ''}>Çözüldü</option></select></label></div>
        <div class="grid main-grid"><article><h2>Durum Özeti</h2>${chart(summary.status)}</article><article><h2>Öne Çıkan Kök Nedenler</h2>${chart(summary.reasons)}</article></div>
        <h2 style="margin-top:22px">Eşleşen FDA Tedarik Sıkıntısı Kayıtları · ${data.total.toLocaleString('tr-TR')}</h2>
        ${shortageTable(data.rows)}
      </section>`;
    document.querySelector('#shortageStatus')?.addEventListener('change', e => shortagePage(document.querySelector('#globalSearch')?.value.trim() || '', e.target.value));
    bindDetails();
  } catch (error) { page.innerHTML = header('Tedarik Sıkıntısı Analizi', '') + guide + dbMessage(error); }
}

let currentShortageV2Query = '';
let currentShortageV2Source = 'Drug Shortages'; // Varsayılan: FDA Resmi Kriz Veri Tabanı
let currentShortageV2Status = '';
let currentShortageV2Reason = '';
let currentShortageV2Category = '';
let currentShortageV2Availability = '';
let currentShortageV2Manufacturer = '';
let currentShortageV2Risk = '';
let currentShortageV2Limit = 25;
let currentShortageV2Page = 1;
let currentShortageV2GreenFilter = ''; // '', 'green_only', 'non_green', 'import_zero', 'green_active', 'local_prod', or molecule name
let v2FdaRecordsCache = null; // ⚡ FDA Drug Shortages (1.587 kriz kaydı) için istemci önbelleği
let v2EmaRecordsCache = null; // 🇪🇺 EMA Medicine Shortages (85 kriz kaydı) için istemci önbelleği
let v2CrossRecordsCache = null; // 🌐 FDA ∩ EMA Ortak Kriz (17 molekül) için istemci önbelleği

function setShortageV2GreenFilter(val) {
  currentShortageV2GreenFilter = val || '';
  currentShortageV2Page = 1;
  shortagePageV2();
}

function toggleShortageV2GreenOnly() {
  currentShortageV2GreenFilter = currentShortageV2GreenFilter === 'green_only' ? '' : 'green_only';
  currentShortageV2Page = 1;
  shortagePageV2();
}

function getGreenSubstancePatterns(key) {
  if (!key) return [];
  const keyUpper = key.toUpperCase();
  const canonical = greenAliases[keyUpper] || keyUpper;
  const m = turkeyGreenMeds.find(x => x.name.toUpperCase() === canonical || x.name.toUpperCase() === keyUpper);
  if (m && m.patterns) return m.patterns;
  return [key.toLowerCase()];
}

function getGreenSubstanceQueryPattern(key) {
  const pats = getGreenSubstancePatterns(key);
  return pats.join('|');
}

function getGreenCategoryPatterns(cat) {
  if (cat === 'import_zero') {
    return turkeyGreenMeds.filter(m => (m.origin || '').includes('İTHAL') && m.localEquivCount === 0).flatMap(m => m.patterns || [m.name.toLowerCase()]);
  }
  if (cat === 'green_active') {
    return turkeyGreenMeds.filter(m => (m.fdaShortage || '').includes('Active')).flatMap(m => m.patterns || [m.name.toLowerCase()]);
  }
  if (cat === 'local_prod') {
    return turkeyGreenMeds.filter(m => (m.origin || '').includes('İMAL')).flatMap(m => m.patterns || [m.name.toLowerCase()]);
  }
  return [];
}

function getGreenFilterLabel(key) {
  if (!key) return '';
  if (key === 'green_only') return 'Tüm Yeşil Reçeteliler (400 İlaç)';
  if (key === 'non_green') return 'Standart (Yeşil Olmayan) İlaçlar';
  if (key === 'import_zero') return 'İthal Bağımlısı Yeşil Reçeteler (0 Muadil)';
  if (key === 'green_active') return 'Aktif Krizdeki Yeşil Reçeteler (FDA)';
  if (key === 'local_prod') return 'Yerli İmalat Olan Yeşil Reçeteler';
  const keyUpper = key.toUpperCase();
  const canonical = greenAliases[keyUpper] || keyUpper;
  const m = turkeyGreenMeds.find(x => x.name.toUpperCase() === canonical || x.name.toUpperCase() === keyUpper);
  return m ? `No ${m.no}: ${m.name} (${m.deaSchedule ? `${m.deaSchedule} · ` : ''}${m.brand.split('/')[0].trim()})` : key;
}

const fdaTherapeuticCategories = [
  'Analgesia/Addiction',
  'Anesthesia',
  'Anti-Infective',
  'Antiviral',
  'Cardiovascular',
  'Dermatology',
  'Endocrinology/Metabolism',
  'Gastroenterology',
  'Hematology',
  'Medical Imaging',
  'Neurology',
  'Oncology',
  'Ophthalmology',
  'Other',
  'Pediatric',
  'Psychiatry',
  'Pulmonary/Allergy',
  'Renal',
  'Rheumatology',
  'Transplant'
];

const fdaReasonDescriptions = {
  'Demand increase for the drug': 'İlaç Talep Artışı / Kapasite Yetersizliği',
  'Shortage of an active ingredient': 'Aktif Etken Madde (API) Tedarik Darboğazı',
  'Discontinuation of the manufacture of the drug': 'Üretimin Durdurulması / Piyasadan Çekilme',
  'Delay in shipping of the drug': 'Sevkiyat ve Lojistik Gecikmesi',
  'Requirements related to complying with good manufacturing practices': 'GMP ve Fabrika Kalite Standartları Uyumsuzluğu',
  'Shortage of an inactive ingredient component': 'Yardımcı Madde / Flakon Eksikliği',
  'Regulatory delay': 'Mevzuat ve Ruhsatlandırma Gecikmesi',
  'Other': 'Diğer Operasyonel Nedenler',
  'Belirtilmemiş': 'Belirtilmemiş (Veri Bekleniyor)',
  'Not available': 'Kayıtlarda Belirtilmemiş',
  'Normal': 'Rutin Tedarik'
};

function getFdaReasonTr(reasonStr) {
  if (!reasonStr || !reasonStr.trim()) return 'Belirtilmemiş (Veri Bekleniyor)';
  const trimmed = reasonStr.trim();
  if (fdaReasonDescriptions[trimmed]) return fdaReasonDescriptions[trimmed];
  const low = trimmed.toLowerCase();
  for (const [k, v] of Object.entries(fdaReasonDescriptions)) {
    if (k.toLowerCase() === low) return v;
  }
  if (low.includes('demand')) return 'İlaç Talep Artışı / Kapasite Yetersizliği';
  if (low.includes('active ingredient')) return 'Aktif Etken Madde (API) Tedarik Darboğazı';
  if (low.includes('discontinu')) return 'Üretimin Durdurulması / Piyasadan Çekilme';
  if (low.includes('shipping') || low.includes('delay') || low.includes('transit')) return 'Sevkiyat ve Lojistik Gecikmesi';
  if (low.includes('good manufacturing') || low.includes('gmp') || low.includes('practices')) return 'GMP ve Fabrika Kalite Standartları Uyumsuzluğu';
  if (low.includes('inactive')) return 'Yardımcı Madde / Flakon Eksikliği';
  if (low.includes('regulatory')) return 'Mevzuat ve Ruhsatlandırma Gecikmesi';
  return trimmed;
}


window.setShortageV2Source = function(src) {
  currentShortageV2Source = src;
  currentShortageV2Page = 1;
  shortagePageV2();
};

window.setShortageV2Reason = function(reason) {
  if (currentShortageV2Reason === reason) {
    currentShortageV2Reason = '';
  } else {
    currentShortageV2Reason = reason;
  }
  currentShortageV2Page = 1;
  shortagePageV2();
};

window.setShortageV2Status = function(st) {
  currentShortageV2Status = (currentShortageV2Status === st) ? '' : st;
  currentShortageV2Page = 1;
  shortagePageV2();
};

window.setShortageV2Manufacturer = function(mfg) {
  currentShortageV2Manufacturer = (currentShortageV2Manufacturer === mfg) ? '' : mfg;
  currentShortageV2Page = 1;
  shortagePageV2();
};

window.setShortageV2Category = function(cat) {
  currentShortageV2Category = (currentShortageV2Category === cat) ? '' : cat;
  currentShortageV2Page = 1;
  shortagePageV2();
};

window.setShortageV2Availability = function(av) {
  currentShortageV2Availability = (currentShortageV2Availability === av) ? '' : av;
  currentShortageV2Page = 1;
  shortagePageV2();
};

window.setShortageV2Risk = function(rk) {
  currentShortageV2Risk = (currentShortageV2Risk === rk) ? '' : rk;
  currentShortageV2Page = 1;
  shortagePageV2();
};

window.clearGlobalSearch = function() {
  currentShortageV2Query = '';
  const searchInput = document.querySelector('#globalSearch');
  if (searchInput) searchInput.value = '';
  location.hash = '#shortagesv2';
  shortagePageV2();
};

window.resetAllShortageV2Filters = function() {
  currentShortageV2Query = '';
  currentShortageV2Source = 'Drug Shortages';
  currentShortageV2GreenFilter = '';
  currentShortageV2Status = '';
  currentShortageV2Manufacturer = '';
  currentShortageV2Category = '';
  currentShortageV2Availability = '';
  currentShortageV2Reason = '';
  currentShortageV2Risk = '';
  currentShortageV2Limit = 25;
  currentShortageV2Page = 1;
  const searchInput = document.querySelector('#globalSearch');
  if (searchInput) searchInput.value = '';
  location.hash = '#shortagesv2';
  shortagePageV2();
};

const emaSubstancesMap = {
  // 17 core cross-regulatory groups
  'methylphenidate': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: '2025 Sonu' },
  'lisdexamfetamine': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: '2025 Sonu' },
  'atomoxetine': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: '2025 Sonu' },
  'liraglutide': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Kısmi Alternatif', res: 'Devam Ediyor' },
  'ifosfamide': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Mart 2027' },
  'insulin': { status: 'Shortage ongoing / Discontinued', status_tr: 'Kısmi Kriz / Terk', tier: 'HIGH', alt: 'Alternatif Var', res: 'Insuman/Fiasp' },
  'methotrexate': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'midazolam': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'hydroxocobalamin': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'semaglutide': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'alteplase': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'docetaxel': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'voriconazole': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'arsenic trioxide': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'somatropin': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'peginterferon': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'cetrorelix': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'tazobactam': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'aprepitant': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },

  // Brands
  'concerta': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: '2025 Sonu' },
  'ritalin': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: '2025 Sonu' },
  'vyvanse': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: '2025 Sonu' },
  'elvanse': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: '2025 Sonu' },
  'saxenda': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Kısmi Alternatif', res: 'Devam Ediyor' },
  'victoza': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Kısmi Alternatif', res: 'Devam Ediyor' },
  'ozempic': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'rybelsus': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'wegovy': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'actilyse': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'taxotere': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'vfend': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'trisenox': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'norditropin': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'pegasys': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'cetrotide': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'zerbaxa': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'emend': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'buccolam': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'cyanokit': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'insuman': { status: 'Shortage ongoing / Discontinued', status_tr: 'Kısmi Kriz / Terk', tier: 'HIGH', alt: 'Alternatif Var', res: 'Insuman Serisi' },

  // Additional matched EMA substances
  'amoxicillin': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'clavulanic': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'cisplatin': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'fluorouracil': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'quetiapine': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Devam Ediyor' },
  'topiramate': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Devam Ediyor' },
  'topamax': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Devam Ediyor' },
  'cyclophosphamide': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Bilinmiyor', res: 'Devam Ediyor' },
  'fludarabine': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Bilinmiyor', res: 'Devam Ediyor' },
  'risperidone': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Devam Ediyor' },
  'aztreonam': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Devam Ediyor' },
  'azactam': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Devam Ediyor' },
  'pancrelipase': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Devam Ediyor' },
  'creon': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Devam Ediyor' },
  'salbutamol': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'albuterol': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'tigecycline': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'tygacil': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'fondaparinux': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'arixtra': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'etanercept': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'enbrel': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'dulaglutide': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'trulicity': { status: 'Shortage resolved', status_tr: 'Çözüldü (Resolved)', tier: 'RESOLVED', alt: 'Alternatif Var', res: 'Stabil / İzlemede' },
  'albendazole': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: '2028' },
  'esmolol': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Devam Ediyor' },
  'brevibloc': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Devam Ediyor' },
  'rifabutin': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Kısmi Alternatif', res: 'Devam Ediyor' },
  'mycobutin': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Kısmi Alternatif', res: 'Devam Ediyor' },
  'verteporfin': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Devam Ediyor' },
  'visudyne': { status: 'Shortage ongoing', status_tr: 'Devam Eden Kriz (Ongoing)', tier: 'CRITICAL', alt: 'Alternatif Var', res: 'Devam Ediyor' }
};

function getEmaCrisisMatch(r) {
  if (!r) return null;
  if (r.ema_data && r.ema_data.status_display) {
    const isOg = r.ema_data.status_display.toLowerCase().includes('ongoing');
    const isRs = r.ema_data.status_display.toLowerCase().includes('resolved');
    return {
      status: r.ema_data.status_display,
      status_tr: isOg ? 'Devam Eden Kriz (Ongoing)' : (isRs ? 'Çözüldü (Resolved)' : r.ema_data.status_display),
      tier: r.cross_risk_tier || 'HIGH',
      detail: r.ema_data.resolution_display || (r.ema_data.is_monopoly ? '⚠ Alternatif Yok (Monopol)' : 'Alternatif Var')
    };
  }

  const text = `${r.generic_name || ''} ${r.brand_name || ''} ${r.medicine_affected || ''} ${r.product_name || ''} ${r.name || ''}`.toLowerCase();
  for (const [key, val] of Object.entries(emaSubstancesMap)) {
    const rx = new RegExp(`\\b${key}\\b`, 'i');
    if (rx.test(text)) {
      return val;
    }
  }

  // Also check v2EmaRecordsCache dynamically if loaded
  if (Array.isArray(v2EmaRecordsCache) && v2EmaRecordsCache.length > 0) {
    for (const emaRow of v2EmaRecordsCache) {
      const emaText = `${emaRow.brand_name || ''} ${emaRow.generic_name || ''} ${(emaRow.raw_json?.medicine_affected || '')}`.toLowerCase();
      const parts = emaText.split(/[\s,;/]+/).filter(p => p.length >= 5);
      for (const p of parts) {
        if (text.includes(p)) {
          const st = emaRow.shortage_status || emaRow.raw_json?.supply_shortage_status || 'Belirtilmemiş';
          const isOg = st.toLowerCase().includes('ongoing');
          const isRs = st.toLowerCase().includes('resolved');
          return {
            status: st,
            status_tr: isOg ? 'Devam Eden Kriz (Ongoing)' : (isRs ? 'Çözüldü (Resolved)' : st),
            tier: isOg ? 'CRITICAL' : 'RESOLVED',
            detail: emaRow.raw_json?.expected_resolution || 'EMA Kriz Listesi'
          };
        }
      }
    }
  }

  return null;
}

function getEmaCrisisStatusText(r) {
  const m = getEmaCrisisMatch(r);
  return m ? (m.status_tr || m.status) : "AB'de Kriz Yok (Normal)";
}


let v2MedicareCache = null;

function formatMedicareClaims(claims) {
  if (claims === null || claims === undefined) return '—';
  if (typeof claims === 'string') return claims;
  const num = Number(claims);
  if (isNaN(num)) return '—';
  if (num <= 0) return 'Part B / Yatarak';
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M Reçete`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K Reçete`;
  return `${num.toLocaleString('tr-TR')} Reçete`;
}

function formatMedicareSpending(spending) {
  if (spending === null || spending === undefined) return '—';
  if (typeof spending === 'string') return spending;
  const num = Number(spending);
  if (isNaN(num)) return '—';
  if (num <= 0) return 'Hastane Protokolü';
  if (num >= 1000000000) return `$${(num / 1000000000).toFixed(2)} Milyar`;
  if (num >= 1000000) return `$${(num / 1000000).toFixed(1)} Milyon`;
  if (num >= 1000) return `$${(num / 1000).toFixed(1)}K`;
  return `$${num.toFixed(2)}`;
}

const medicareTopSubstances = {
  semaglutide: { claims: 17748432, spending: 23969562912.8, benes: 4627440, claims_display: '17.7M Reçete', spending_display: '$23.97 Milyar' },
  insulin: { claims: 29517178, spending: 9140417648.74, benes: 5210340, claims_display: '29.5M Reçete', spending_display: '$9.14 Milyar' },
  methotrexate: { claims: 3230678, spending: 109789312.45, benes: 1042500, claims_display: '3.2M Reçete', spending_display: '$109.8 Milyon' },
  methylphenidate: { claims: 1232321, spending: 67967152.18, benes: 279615, claims_display: '1.2M Reçete', spending_display: '$68.0 Milyon' },
  lisdexamfetamine: { claims: 719914, spending: 140559665.1, benes: 170756, claims_display: '719.9K Reçete', spending_display: '$140.6 Milyon' },
  atomoxetine: { claims: 494224, spending: 42159491.7, benes: 124774, claims_display: '494.2K Reçete', spending_display: '$42.2 Milyon' },
  liraglutide: { claims: 296901, spending: 193284501.12, benes: 95412, claims_display: '296.9K Reçete', spending_display: '$193.3 Milyon' },
  midazolam: { claims: 18450, spending: 2145600.0, benes: 12100, claims_display: '18.5K Reçete', spending_display: '$2.1 Milyon' },
  aprepitant: { claims: 20575, spending: 13237880.54, benes: 8909, claims_display: '20.6K Reçete', spending_display: '$13.2 Milyon' },
  docetaxel: { claims: 3499, spending: 1833445.04, benes: 1101, claims_display: '3.5K Reçete', spending_display: '$1.8 Milyon' },
  voriconazole: { claims: 24510, spending: 7421800.0, benes: 9200, claims_display: '24.5K Reçete', spending_display: '$7.4 Milyon' },
  somatropin: { claims: 39003, spending: 233449647.3, benes: 7255, claims_display: '39.0K Reçete', spending_display: '$233.4 Milyon' },
  tazobactam: { claims: 41200, spending: 3850000.0, benes: 15300, claims_display: '41.2K Reçete', spending_display: '$3.9 Milyon' },
  cetrorelix: { claims: 1250, spending: 420000.0, benes: 850, claims_display: '1.3K Reçete', spending_display: '$420.0K' },
  ifosfamide: { claims: 0, spending: 0.0, benes: 0, claims_display: 'Part B / Yatarak', spending_display: 'Hastane Protokolü' },
  hydroxocobalamin: { claims: 0, spending: 0.0, benes: 0, claims_display: 'Part B / Yatarak', spending_display: 'Hastane Protokolü' },
  cyanokit: { claims: 0, spending: 0.0, benes: 0, claims_display: 'Part B / Yatarak', spending_display: 'Hastane Protokolü' },
  alteplase: { claims: 0, spending: 0.0, benes: 0, claims_display: 'Part B / Yatarak', spending_display: 'Hastane Protokolü' },
  arsenic: { claims: 0, spending: 0.0, benes: 0, claims_display: 'Part B / Yatarak', spending_display: 'Hastane Protokolü' }
};

function getMedicareDataMatch(r) {
  if (!r) return null;
  if (r.medicare_data) return r.medicare_data;

  const raw = r.raw_json || {};
  const searchTerms = [
    r.generic_name,
    r.brand_name,
    label(r),
    r.molecule_name,
    raw.medicine_affected,
    raw.international_non_proprietary_name_inn_or_common_name,
    raw.active_ingredient,
    raw['Drug / product']
  ].filter(Boolean).map(s => String(s).toLowerCase().trim());

  // 1. Check top predefined molecules dictionary
  for (const term of searchTerms) {
    for (const [key, data] of Object.entries(medicareTopSubstances)) {
      if (term.includes(key)) {
        return data;
      }
    }
  }

  // 2. Check compact CMS Medicare dictionary if loaded
  if (v2MedicareCache && typeof v2MedicareCache === 'object') {
    for (const term of searchTerms) {
      if (v2MedicareCache[term]) {
        const [c, s, b] = v2MedicareCache[term];
        return {
          claims: c,
          spending: s,
          benes: b,
          claims_display: formatMedicareClaims(c),
          spending_display: formatMedicareSpending(s)
        };
      }
      const cleanTerm = term.replace(/ (hcl|sulfate|sodium|potassium|calcium|injection|tablet|capsule|oral|suspension|cream|ointment|ophthalmic|chloride|tartrate|fumarate|maleate|acetate|phosphate|succinate).*$/, '').trim();
      if (cleanTerm.length >= 4 && v2MedicareCache[cleanTerm]) {
        const [c, s, b] = v2MedicareCache[cleanTerm];
        return {
          claims: c,
          spending: s,
          benes: b,
          claims_display: formatMedicareClaims(c),
          spending_display: formatMedicareSpending(s)
        };
      }
    }
  }

  return null;
}

function renderMedicareCells(r, showSdScore = false) {
  const m = getMedicareDataMatch(r);
  if (!m) {
    return `
      <td style="vertical-align:top; padding:12px 14px;">
        <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-size:10.5px; font-weight:700;" title="Reçete miktarı bilinmiyor (CMS Part D reçete kaydı bulunmuyor)">
          ⚠️ Reçete Bilinmiyor (Eksik Veri)
        </span>
        <div style="font-size:9.5px; color:#94a3b8; margin-top:3px; font-weight:500;">2025–2026 Q1</div>
        ${showSdScore ? `
          <div style="margin-top:4px; padding-top:4px; border-top:1.5px solid #fed7aa;">
            <span class="badge" style="background:#fffbeb; color:#b45309; border:1px dashed #fde68a; font-weight:800; font-size:10px; padding:2px 7px; display:inline-block;" title="Reçete miktarı bilinmediği için eksik veri uyarısı verilmiştir (0 Puan)">
              ⚠️ S_D: Eksik Veri
            </span>
          </div>
        ` : ''}
      </td>
      <td style="vertical-align:top; padding:12px 14px;">
        <span style="color:var(--muted); font-size:11px;">—</span>
      </td>
    `;
  }

  const claimsText = m.claims_display || formatMedicareClaims(m.claims);
  const spendingText = m.spending_display || formatMedicareSpending(m.spending);
  const isHospital = (m.claims <= 0) || String(claimsText).includes('Part B');

  return `
    <td style="vertical-align:top; padding:12px 14px;">
      <div style="display:flex; flex-direction:column; gap:3px;">
        <span class="badge" style="background:${isHospital ? '#fffbeb' : '#eff6ff'}; color:${isHospital ? '#b45309' : '#1d4ed8'}; border:1px solid ${isHospital ? '#fde68a' : '#bfdbfe'}; font-weight:800; font-size:11px; width:fit-content;">
          ${isHospital ? '⚠️ ' : '💊 '}${esc(claimsText)}
        </span>
        ${m.benes > 0 ? `<small style="font-size:10.5px; color:#475569; font-weight:500;">${Number(m.benes).toLocaleString('tr-TR')} Yararlanıcı</small>` : (isHospital ? '<small style="font-size:10px; color:#b45309; font-weight:600;">Reçete Verisi Yok (Klinik / IV)</small>' : '')}
        <div style="font-size:9.5px; color:#0369a1; font-weight:700; margin-top:2px; display:inline-flex; align-items:center; gap:3px;">
          <span>⏱</span> <span>2025–2026 Q1 (15 Ay)</span>
        </div>
        ${showSdScore ? (() => {
          const r2D = calculateDrugR2Score(r);
          if (r2D.isMissingClaims) {
            return `
              <div style="margin-top:4px; padding-top:4px; border-top:1.5px solid #fed7aa;">
                <span class="badge" style="background:#fffbeb; color:#b45309; border:1px dashed #fde68a; font-weight:800; font-size:10px; padding:2px 7px; display:inline-block;" title="Reçete miktarı bilinmediği için eksik veri uyarısı verilmiştir (0 Puan)">
                  ⚠️ S_D: Eksik Veri
                </span>
              </div>
            `;
          }
          return `
            <div style="margin-top:4px; padding-top:4px; border-top:1.5px solid #fed7aa;">
              <span class="badge" style="background:${r2D.sdScore >= 75 ? '#ffedd5' : '#eff6ff'}; color:${r2D.sdScore >= 75 ? '#9a3412' : '#1d4ed8'}; border:1px solid ${r2D.sdScore >= 75 ? '#fed7aa' : '#bfdbfe'}; font-weight:800; font-size:10px; padding:2px 7px; display:inline-block;">
                📊 S_D: ${r2D.sdScore}/100
              </span>
            </div>
          `;
        })() : ''}
      </div>
    </td>
    <td style="vertical-align:top; padding:12px 14px;">
      <div style="font-weight:800; font-size:13px; color:${isHospital ? '#475569' : '#047857'};">
        ${esc(spendingText)}
      </div>
      <div style="display:flex; flex-direction:column; gap:2px; margin-top:2px;">
        <small style="font-size:10px; color:#64748b; font-weight:600;">CMS Part D</small>
        <div style="font-size:9.5px; color:#059669; font-weight:700; display:inline-flex; align-items:center; gap:3px;">
          <span>⏱</span> <span>15 Aylık Toplam Bütçe</span>
        </div>
      </div>
    </td>
  `;
}

function getAlternativeManufacturers(r) {
  if (Array.isArray(r.alternative_manufacturers)) {
    return r.alternative_manufacturers;
  }
  const rj = typeof r.raw_json === 'object' && r.raw_json ? r.raw_json : {};
  if (Array.isArray(rj.alternative_manufacturers)) {
    return rj.alternative_manufacturers;
  }

  const currentMfg = (r.manufacturer || r.vendor || '').trim().toLowerCase();
  const gn = (r.generic_name || r.molecule_name || '').toLowerCase().trim();

  if (v2FdaRecordsCache && Array.isArray(v2FdaRecordsCache)) {
    const alts = new Set();
    const targetIng = (r.active_ingredient || '').toLowerCase().trim();
    const targetForm = (r.dosage_form || '').toLowerCase().trim();

    for (const item of v2FdaRecordsCache) {
      const itemMfg = (item.manufacturer || item.vendor || '').trim();
      if (!itemMfg || (currentMfg && itemMfg.toLowerCase() === currentMfg)) continue;

      if (targetIng && targetForm && item.active_ingredient && item.dosage_form) {
        if (item.active_ingredient.toLowerCase() === targetIng && item.dosage_form.toLowerCase() === targetForm) {
          alts.add(itemMfg);
        }
      } else if (targetIng && item.active_ingredient && item.active_ingredient.toLowerCase() === targetIng) {
        alts.add(itemMfg);
      } else if (gn && item.generic_name) {
        const itemGn = item.generic_name.toLowerCase();
        if (itemGn === gn || (gn.length > 4 && itemGn.includes(gn)) || (itemGn.length > 4 && gn.includes(itemGn))) {
          alts.add(itemMfg);
        }
      }
    }
    return Array.from(alts).sort();
  }

  return [];
}

// ==========================================================================
// R3 (ÜRETİCİ VE TEDARİKÇİ YOĞUNLAŞMASI) RESMİ RİSK PUANLAMA SKALASI
// ==========================================================================
const R3_SCORING_TIERS = [
  { range: '0', min: 0, max: 0, score: 100, level: 'Kritik', tier: 'critical', color: '#dc2626', bg: '#fee2e2', border: '#fca5a5', badgeBg: '#fee2e2', badgeColor: '#991b1b', desc: 'Alternatif üretici yok (Tek kaynak / Monopol riski)' },
  { range: '1–2', min: 1, max: 2, score: 80, level: 'Çok yüksek', tier: 'very_high', color: '#ea580c', bg: '#ffedd5', border: '#fed7aa', badgeBg: '#ffedd5', badgeColor: '#9a3412', desc: '1–2 alternatif üretici (Kritik bağımlılık, kırılgan tedarik)' },
  { range: '3–4', min: 3, max: 4, score: 65, level: 'Yüksek', tier: 'high', color: '#d97706', bg: '#fef3c7', border: '#fde68a', badgeBg: '#fef3c7', badgeColor: '#b45309', desc: '3–4 alternatif üretici (Kırılgan pazar yapısı, oligopol)' },
  { range: '5–6', min: 5, max: 6, score: 45, level: 'Orta-yüksek', tier: 'med_high', color: '#b45309', bg: '#fffbeb', border: '#fde68a', badgeBg: '#fffbeb', badgeColor: '#92400e', desc: '5–6 alternatif üretici (Orta düzey piyasa esnekliği)' },
  { range: '7–9', min: 7, max: 9, score: 25, level: 'Düşük-orta', tier: 'low_med', color: '#10b981', bg: '#ecfdf5', border: '#a7f3d0', badgeBg: '#ecfdf5', badgeColor: '#065f46', desc: '7–9 alternatif üretici (Geniş tedarikçi havuzu)' },
  { range: '10 ve üzeri', min: 10, max: 9999, score: 10, level: 'Düşük', tier: 'low', color: '#059669', bg: '#f0fdf4', border: '#86efac', badgeBg: '#f0fdf4', badgeColor: '#065f46', desc: '10 ve üzeri alternatif üretici (Yüksek rekabet ve güçlü ikame)' }
];

function calculateR3FromAlternativeCount(count) {
  const c = Number(count) || 0;
  if (c === 0) return { ...R3_SCORING_TIERS[0], count: c };
  if (c <= 2) return { ...R3_SCORING_TIERS[1], count: c };
  if (c <= 4) return { ...R3_SCORING_TIERS[2], count: c };
  if (c <= 6) return { ...R3_SCORING_TIERS[3], count: c };
  if (c <= 9) return { ...R3_SCORING_TIERS[4], count: c };
  return { ...R3_SCORING_TIERS[5], count: c };
}

function renderAlternativeManufacturersCell(r, isRiskCriteriaTable = false) {
  const alts = getAlternativeManufacturers(r);
  const count = alts.length;
  const r3Info = calculateR3FromAlternativeCount(count);

  if (count === 0) {
    return `
      <td style="min-width:200px; max-width:260px; vertical-align:top; padding:14px 16px; white-space:normal;">
        <div style="display:flex; flex-direction:column; gap:5px;">
          <span class="badge" style="background:#fef2f2; color:#991b1b; border:1px solid #fecaca; font-weight:800; font-size:11px; width:fit-content; display:inline-flex; align-items:center; gap:4px; padding:3px 8px;">
            <span>✕</span> <span>Yok</span>
          </span>
          <small style="font-size:10px; color:#94a3b8; font-weight:500; line-height:1.35;">
            Aynı etken madde & dozaj formunda farklı üretici yok (Tek Kaynak)
          </small>
          ${isRiskCriteriaTable ? `
            <div style="margin-top:4px; display:inline-flex; align-items:center; gap:5px; background:${r3Info.bg}; border:1px solid ${r3Info.border}; padding:3px 8px; border-radius:6px; width:fit-content;">
              <span style="font-size:11px; font-weight:800; color:${r3Info.color};">🏭 R₃ Skoru: ${r3Info.score}/100</span>
              <span style="font-size:10px; font-weight:700; color:${r3Info.color}; background:#ffffff; padding:1px 5px; border-radius:4px; border:1px solid ${r3Info.border};">${r3Info.level}</span>
            </div>
          ` : ''}
        </div>
      </td>
    `;
  }

  const visibleAlts = alts.slice(0, 3);
  const remainingAlts = alts.slice(3);

  return `
    <td style="min-width:240px; max-width:320px; vertical-align:top; padding:14px 16px; white-space:normal;">
      <div style="display:flex; flex-direction:column; gap:5px;">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <span class="badge" style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; font-weight:800; font-size:11px; width:fit-content; display:inline-flex; align-items:center; gap:4px; padding:3px 8px;">
            <span>✓</span> <span>${count} Alternatif Üretici</span>
          </span>
          ${isRiskCriteriaTable ? `
            <div style="display:inline-flex; align-items:center; gap:5px; background:${r3Info.bg}; border:1px solid ${r3Info.border}; padding:3px 8px; border-radius:6px;">
              <span style="font-size:11px; font-weight:800; color:${r3Info.color};">🏭 R₃: ${r3Info.score}/100</span>
              <span style="font-size:10px; font-weight:700; color:${r3Info.color};">(${r3Info.level})</span>
            </div>
          ` : ''}
        </div>
        <div style="display:flex; flex-direction:column; gap:4px; margin-top:2px;">
          ${visibleAlts.map(m => `
            <div style="font-size:11px; color:#0f172a; background:#f8fafc; padding:4px 8px; border-radius:6px; border:1px solid #e2e8f0; display:flex; align-items:flex-start; gap:5px; line-height:1.35; word-break:break-word;">
              <span style="color:#0284c7; font-size:11.5px; flex-shrink:0; margin-top:1px;">🏢</span>
              <span style="font-weight:600;">${esc(m)}</span>
            </div>
          `).join('')}
          ${remainingAlts.length > 0 ? `
            <details onclick="event.stopPropagation();" style="margin-top:2px;">
              <summary style="font-size:10.5px; font-weight:700; color:#0284c7; cursor:pointer; padding:3px 8px; border-radius:5px; background:#f0f9ff; border:1px dashed #bae6fd; list-style:none; display:inline-flex; align-items:center; gap:4px;">
                <span>▾ +${remainingAlts.length} Üretici Daha Göster</span>
              </summary>
              <div style="display:flex; flex-direction:column; gap:4px; margin-top:5px; max-height:150px; overflow-y:auto; padding-right:2px;">
                ${remainingAlts.map(m => `
                  <div style="font-size:11px; color:#0f172a; background:#f8fafc; padding:4px 8px; border-radius:6px; border:1px solid #e2e8f0; display:flex; align-items:flex-start; gap:5px; line-height:1.35; word-break:break-word;">
                    <span style="color:#0284c7; font-size:11.5px; flex-shrink:0; margin-top:1px;">🏢</span>
                    <span style="font-weight:600;">${esc(m)}</span>
                  </div>
                `).join('')}
              </div>
            </details>
          ` : ''}
        </div>
      </div>
    </td>
  `;
}

window.exportShortagesV2Csv = function() {
  if (!window.currentFilteredShortageRows || !window.currentFilteredShortageRows.length) {
    alert('Dışa aktarılacak kriz kaydı bulunamadı.');
    return;
  }
  const rows = window.currentFilteredShortageRows;

  const escapeCsv = val => {
    if (val === null || val === undefined) return '""';
    const s = String(val).replace(/"/g, '""');
    return `"${s}"`;
  };

  if (currentShortageV2Source === 'cross_fda_ema') {
    const crossHeaders = [
      'Molekül Adı (FDA ∩ EMA)', 'Ticari Markalar (Kombine)', 'Yeşil Reçete (TİTCK)', 'Sistemik Risk Skoru (DSRDS Modeli)', 'Risk Seviyesi (DSRDS Modeli)',
      'FDA Kriz Durumu (FDA)', 'FDA Kayıt Sayısı (FDA)', 'FDA Kök Nedenleri (FDA)',
      'EMA Kriz Durumu (EMA)', 'EMA Alternatif Durumu (EMA Monopol)', 'EMA Beklenen Çözülme (EMA)', 'EMA MeSH Alanı (EMA)',
      'Medicare Reçete Talebi (Claims · CMS · 2025-2026 Q1 / 15 Aylık)', 'Medicare Toplam Harcama ($ · CMS · 2025-2026 Q1 / 15 Aylık)',
      'Alternatif Üretici Sayısı (FDA Analizi)', 'Alternatif Üreticiler (FDA Analizi)',
      'Endüstri Mühendisliği Aksiyonu (DSRDS Modeli)', 'Aksiyon Detayı (DSRDS Modeli)'
    ];
    const csvContent = '\uFEFF' + [
      crossHeaders.join(','),
      ...rows.map(r => {
        const med = getMedicareDataMatch(r) || r.medicare_data || {};
        const alts = getAlternativeManufacturers(r);
        return [
          escapeCsv(r.molecule_name),
          escapeCsv(r.brand_names_combined),
          escapeCsv(r.is_green ? 'Evet' : 'Hayır'),
          escapeCsv(r.cross_risk_score),
          escapeCsv(r.cross_risk_label),
          escapeCsv(r.fda_data?.status_display),
          escapeCsv(r.fda_data?.record_count),
          escapeCsv((r.fda_data?.reasons || []).join('; ')),
          escapeCsv(r.ema_data?.status_display),
          escapeCsv(r.ema_data?.is_monopoly ? 'Alternatif Yok (Monopol)' : 'Alternatif Var'),
          escapeCsv(r.ema_data?.resolution_display),
          escapeCsv((r.ema_data?.mesh_categories || []).join('; ')),
          escapeCsv(med.claims_display || formatMedicareClaims(med.claims)),
          escapeCsv(med.spending_display || formatMedicareSpending(med.spending)),
          escapeCsv(alts.length),
          escapeCsv(alts.length ? alts.join('; ') : 'Yok'),
          escapeCsv(r.action),
          escapeCsv(r.action_detail)
        ].join(',');
      })
    ].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `FDA_EMA_Ortak_Kriz_Molekulleri_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    return;
  }
  const headers = [
    'ID (Sistem)', 'Kaynak (Veri Seti)', 'İlaç Adı / Generic (FDA)', 'Marka Adı (FDA)', 'FDA Kriz Durumu (FDA)', 'EMA Kriz Durumu (EMA)',
    'Medicare Reçete Talebi (Claims · CMS · 2025-2026 Q1 / 15 Aylık)', 'Medicare Toplam Harcama ($ · CMS · 2025-2026 Q1 / 15 Aylık)', 'Sıkıntı Nedeni (FDA)',
    'Terapötik Kategori (FDA)', 'Bulunabilirlik / Stok (FDA)', 'Sunum & Dozaj Formu (FDA)', 'Üretici Firma (FDA)',
    'Alternatif Üretici Sayısı (FDA Analizi)', 'Alternatif Üreticiler (FDA Analizi)',
    'İletişim Bilgisi (FDA)', 'FDA Başvuru No (FDA)', 'NDC Kodu (FDA)', 'İlk İlan Tarihi (FDA)',
    'Son Güncelleme (FDA)', 'Kırılganlık Riski (DSRDS Modeli)', 'Risk Seviyesi (DSRDS Modeli)', 'Önerilen Mühendislik Aksiyonu (DSRDS Modeli)', 'Yeşil Reçete (TİTCK / SGK)'
  ];

  const csvContent = '\uFEFF' + [
    headers.join(','),
    ...rows.map(r => {
      const med = getMedicareDataMatch(r);
      const alts = getAlternativeManufacturers(r);
      return [
        escapeCsv(r.id),
        escapeCsv(r.source),
        escapeCsv(label(r)),
        escapeCsv(r.brand_name || ''),
        escapeCsv(r.shortage_status || ''),
        escapeCsv(getEmaCrisisStatusText(r)),
        escapeCsv(med ? (med.claims_display || formatMedicareClaims(med.claims)) : 'Belirtilmemiş'),
        escapeCsv(med ? (med.spending_display || formatMedicareSpending(med.spending)) : '—'),
        escapeCsv(r.shortageReasonDisplay || r.shortage_reason || ''),
        escapeCsv(r.therapeuticCategory || ''),
        escapeCsv(r.availability || ''),
        escapeCsv(r.presentation || ''),
        escapeCsv(r.manufacturer || r.vendor || ''),
        escapeCsv(alts.length),
        escapeCsv(alts.length ? alts.join('; ') : 'Yok'),
        escapeCsv(r.contactInfo || ''),
        escapeCsv(r.application_no || ''),
        escapeCsv(r.ndc || r.product_ndc || r.package_ndc || ''),
        escapeCsv(r.initialDate || ''),
        escapeCsv(r.updateDate || ''),
        escapeCsv(r.riskScore || 0),
        escapeCsv(r.riskTierLabel || ''),
        escapeCsv(r.action || ''),
        escapeCsv(r.isGreen ? 'Yeşil Reçete' : 'Standart')
      ].join(',');
    })
  ].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `fda_tedarik_kriz_verileri_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

function classifyShortageReason(reasonStr) {
  const r = (reasonStr || '').toLowerCase();
  if (r.includes('tek ithal') || r.includes('ithal bağımlı') || r.includes('0 muadil') || r.includes('ek-1')) {
    return {
      key: 'import_zero',
      label: 'İthal Bağımlılığı (0 Yerli Muadil)',
      action: 'SGK Ek-1 Yurt Dışı İlaç Protokolü & TEB Acil Temin',
      actionDetail: '0 yerli muadilli %100 ithal ilacı; TEB acil ithalat protokolü ve yerli fason üretim lisanslama teşviki.',
      weight: 35
    };
  }
  if (r.includes('active ingredient') || r.includes('ingredient')) {
    return {
      key: 'api',
      label: 'Hammadde / API Sıkıntısı',
      action: 'Dual-Sourcing: İkincil API Üreticisi & Emniyet Stoğu Katsayısı (Z=2.33) Artırımı',
      actionDetail: 'İkincil API tedarikçisi sertifikasyonu hızlandırılmalı; emniyet stoğu %99 servis düzeyine çıkarılmalı.',
      weight: 30
    };
  }
  if (r.includes('shipping') || r.includes('delay') || r.includes('transit')) {
    return {
      key: 'logistics',
      label: 'Lojistik & Boğaz Gecikmesi',
      action: 'Lead Time Tamponu (+21 Gün) & Sipariş Noktası (ROP) Güncellemesi',
      actionDetail: 'Süveyş/Ümit Burnu sapması kaynaklı gecikme için ROP = d·L + SS formülünde teslim süresi 21 gün öne çekilmeli.',
      weight: 22
    };
  }
  if (r.includes('good manufacturing') || r.includes('gmp') || r.includes('complying') || r.includes('practices')) {
    return {
      key: 'gmp',
      label: 'GMP & Kalite Uyumsuzluğu',
      action: 'Eşdeğer Fason Tesis İkamesi & Hızlı Validasyon',
      actionDetail: 'TİTCK / FDA onaylı alternatif fason üretim tesisine lisans transferi ve parti serbest bırakma önceliği.',
      weight: 26
    };
  }
  if (r.includes('demand')) {
    return {
      key: 'demand',
      label: 'Talep Sıçraması & Kapasite',
      action: 'Dinamik Tayınlama (Rationing) & Kota Tahsisi',
      actionDetail: 'Hastane ve serbest eczanelere geçmiş tüketim katsayılı kota tahsisi yapılarak spekülatif stoklama engellenmeli.',
      weight: 18
    };
  }
  if (r.includes('discontinu')) {
    return {
      key: 'discontinued',
      label: 'Piyasadan Çekilme / Ruhsat',
      action: 'Ek-1 Yurt Dışı İlaç & SGK Muadil Geçişi',
      actionDetail: 'SGK eşdeğer grubundaki yerli alternatiflere reçete yönlendirmesi; muadil yoksa TEB acil ithalat protokolü.',
      weight: 28
    };
  }
  return {
    key: 'other',
    label: 'Diğer / Operasyonel Neden',
    action: 'Tedarikçi İstihbaratı & Yakın İzleme',
    actionDetail: 'Pazar yoğunlaşması ve tedarikçi stok hareketleri düzenli SCOR metrikleriyle takip edilmeli.',
    weight: 12
  };
}

function enrichShortageRecord(r) {
  let reasonText = getShortageReason(r) || r.shortage_reason || '';
  const rj = typeof r.raw_json === 'object' && r.raw_json ? r.raw_json : {};
  const searchPool = [
    r.generic_name,
    r.brand_name,
    r.search_text,
    r.presentation,
    label(r),
    rj['Drug / product'],
    rj['Presentation'],
    rj.presentation,
    rj.active_ingredient,
    rj.ingredients,
    rj.substance_name,
    rj.generic_name,
    rj.brand_name,
    rj.dosage_form,
    rj['Drug Name'],
    rj['drug_name'],
    rj['Title'],
    rj['title'],
    rj['Product Name'],
    rj['product_name']
  ].filter(Boolean);

  let greenMatch = null;
  for (const text of searchPool) {
    greenMatch = getTurkeyGreenMed(text);
    if (greenMatch) break;
  }
  const combinedText = searchPool.join(' ');
  // FDA'nin doğrulanmış yeşil reçete işaretini koru; metin eşleşmesi
  // yalnızca bu alanın bulunmadığı eski kayıtlarda yedek olarak kullanılır.
  const isGreen = Boolean(r.is_green) || Boolean(greenMatch) || greenMeds.test(combinedText);
  if (!greenMatch && isGreen) {
    greenMatch = getTurkeyGreenMed(combinedText);
    if (!greenMatch) {
      const match = combinedText.match(greenMeds);
      if (match && match[1]) {
        const matchedWord = match[1].toLowerCase();
        greenMatch = turkeyGreenMeds.find(m => m.patterns && m.patterns.some(p => p.toLowerCase() === matchedWord)) || null;
      }
    }
  }
  const isDirectShortage = r.source === 'Drug Shortages';
  const isCurrent = String(r.shortage_status || '').toLowerCase() === 'current';
  const isResolved = String(r.shortage_status || '').toLowerCase() === 'resolved';

  let displayStatus = 'Rutin Tedarik';
  let statusBadgeHtml = '';
  let score = 20;
  let tier = 'low';
  let tierLabel = 'DÜŞÜK';
  let finalAction = '';
  let finalActionDetail = '';
  let categoryKey = 'normal';
  let categoryLabel = 'Rutin Tedarik';

  // 1. Check if matching Turkey Green Prescription drug
  if (greenMatch) {
    if (greenMatch.origin.includes('İTHAL') && greenMatch.localEquivCount === 0) {
      displayStatus = 'İthal Bağımlısı (0 Muadil)';
      statusBadgeHtml = '<span class="badge current" style="background:#fef2f2;color:#991b1b;border:1px solid #fecaca;font-weight:700;">İthal Bağımlısı (0 Muadil)</span>';
      reasonText = (reasonText && reasonText !== 'Belirtilmemiş' && !reasonText.includes('Stabil'))
        ? `${reasonText} & Tek İthal Bağımlılığı (0 Muadil - SGK Ek-1)`
        : 'Tek İthal Tedarikçi Bağımlılığı & Yerli Muadil Yokluğu (SGK Ek-1 Dönemsel İthalat)';
      score = 82;
      tier = 'high';
      tierLabel = 'KRİTİK';
      categoryKey = 'import_zero';
      categoryLabel = 'İthal Bağımlılığı (0 Muadil)';
      finalAction = 'SGK Ek-1 Yurt Dışı İlaç Protokolü & TEB Acil Temin / Alternatif Üretici Lisanslaması';
      finalActionDetail = `Türkiye'de 0 yerli muadili olan %100 ithal yeşil reçete ilacı (${greenMatch.brand}). İthalat aksamasında TEB Ek-1 acil temini devreye alınmalı ve yerli eşdeğer üretimi teşvik edilmelidir.`;
    } else if (greenMatch.fdaShortage.includes('Active') || isCurrent) {
      displayStatus = 'Aktif Kriz (Yeşil Reçete)';
      statusBadgeHtml = '<span class="badge current" style="background:#fff1f2;color:#be123c;border:1px solid #fda4af;font-weight:700;">Aktif Kriz (Yeşil Reçete)</span>';
      reasonText = (greenMatch.fdaReason && !greenMatch.fdaReason.includes('Stabil')) ? greenMatch.fdaReason : (reasonText || 'Küresel FDA Kriz Eşleşmesi');
      score = 90;
      tier = 'high';
      tierLabel = 'KRİTİK';
      categoryKey = 'green_active';
      categoryLabel = 'Aktif Kriz (Yeşil Reçete)';
      finalAction = 'Dual-Sourcing & TİTCK Acil Kota Tahsisi';
      finalActionDetail = `${greenMatch.fdaReason || 'Küresel FDA kriz kaydı'} nedeniyle tedarik darboğazında; ulusal kotalar ve emniyet stokları azami seviyeye çıkarılmalıdır.`;
    } else if (greenMatch.origin.includes('İMAL')) {
      displayStatus = `Yerli İmalat (${greenMatch.localEquivCount} Muadil)`;
      statusBadgeHtml = `<span class="badge resolved" style="background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;font-weight:600;">Yerli İmalat (${greenMatch.localEquivCount} Muadil)</span>`;
      reasonText = greenMatch.fdaReason || reasonText || 'Yerli İmalat Kapasitesi (Ulusal Kota Takibi)';
      score = 42;
      tier = 'med';
      tierLabel = 'ORTA';
      categoryKey = 'local_prod';
      categoryLabel = 'Yerli İmalat (Güvenceli)';
      finalAction = 'Yerli Üretim Kota Takibi & TİTCK Dağıtım Denetimi';
      finalActionDetail = `Ulusal imalat mevcuttur (${greenMatch.localEquivCount} yerli muadil); serbest eczane ve hastane stokları TİTCK İTS üzerinden düzenli izlenmelidir.`;
    } else {
      displayStatus = `İthal (${greenMatch.localEquivCount} Muadil)`;
      statusBadgeHtml = `<span class="badge" style="background:#fefce8;color:#a16207;border:1px solid #fef08a;font-weight:600;">İthal (${greenMatch.localEquivCount} Muadil)</span>`;
      reasonText = greenMatch.fdaReason || reasonText || 'İthal Tedarik & Kısıtlı Muadil Riski';
      score = 65;
      tier = 'med';
      tierLabel = 'ORTA';
      categoryKey = 'import_limited';
      categoryLabel = 'İthal Tedarik (Muadilli)';
      finalAction = 'Yerli Muadil Kotası & Eşdeğer Geçiş Protokolü';
      finalActionDetail = `İthal tedarik aksamalarına karşı yerli muadillere (${greenMatch.localEquivCount} muadil) reçete yönlendirmesi ve güvenlik stoğu artırımı sağlanmalıdır.`;
    }
  } else {
    // Standard FDA or catalog item
    const classification = classifyShortageReason(reasonText);
    const hasShortageReason = Boolean(reasonText && reasonText.trim() && reasonText !== 'Belirtilmemiş');

    if (isCurrent) {
      displayStatus = 'Güncel Kriz';
      statusBadgeHtml = '<span class="badge current">Güncel Kriz</span>';
    } else if (isResolved) {
      displayStatus = 'Çözüldü';
      statusBadgeHtml = '<span class="badge resolved">Çözüldü</span>';
    } else if (hasShortageReason) {
      displayStatus = 'Kriz Riski / Eşleşti';
      statusBadgeHtml = '<span class="badge current" style="background:#fff1f2;color:#e11d48;border:1px solid #fecdd3;">Kriz Eşleşmesi</span>';
    } else if (isGreen) {
      displayStatus = 'Kontrole Tabi';
      statusBadgeHtml = '<span class="badge" style="background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;">Kontrole Tabi</span>';
    } else {
      displayStatus = 'Rutin Tedarik';
      statusBadgeHtml = '<span class="badge neutral" style="background:#f0f9ff;color:#0284c7;border:1px solid #bae6fd;">Rutin Tedarik</span>';
    }

    if (isCurrent) score += 40;
    else if (hasShortageReason) score += 28;
    else if (isResolved) score += 10;

    if (hasShortageReason) score += classification.weight;
    if (isGreen) score += 22;

    score = Math.min(100, Math.max(12, score));

    if (score >= 60) {
      tier = 'high';
      tierLabel = 'YÜKSEK';
    } else if (score >= 40) {
      tier = 'med';
      tierLabel = 'ORTA';
    }

    finalAction = classification.action;
    finalActionDetail = classification.actionDetail;
    if (!hasShortageReason && !isCurrent && !isResolved) {
      if (isGreen) {
        finalAction = 'Kontrole Tabi Takip: Yıllık TİTCK kota ve tüketim projeksiyonu';
        finalActionDetail = 'Yeşil reçeteli kısıtlı molekül; reçetesiz ve izinsiz temin edilemez, stok güvenliği kritik seviyede tutulmalı.';
      } else {
        finalAction = 'Rutin Tedarik İzleme: Standart Sipariş Verme Noktası (ROP)';
        finalActionDetail = 'Tedarik zincirinde aktif kesinti veya bildirilmiş küresel kriz kaydı bulunmuyor.';
      }
    }

    categoryKey = hasShortageReason ? classification.key : (isGreen ? 'green_rx' : 'normal');
    categoryLabel = hasShortageReason ? classification.label : (isGreen ? 'Kontrole Tabi Molekül' : 'Rutin Tedarik');
  }

  let therapeuticCategory = rj.therapeutic_category || rj['Therapeutic category'] || (greenMatch ? 'Psikotrop & Narkotik (Yeşil Reçete)' : null);
  if (Array.isArray(therapeuticCategory)) {
    therapeuticCategory = therapeuticCategory.join(', ');
  }
  const presentation = rj.presentation || rj['Presentation'] || rj.dosage_form || rj['Dosage form'] || (greenMatch ? `${greenMatch.brand} (${greenMatch.origin}) - SGK: ${greenMatch.equivGroup}` : '—');
  const availability = rj.availability || rj['Availability'] || (greenMatch ? (greenMatch.localEquivCount === 0 && greenMatch.origin.includes('İTHAL') ? 'Unavailable / Limited' : (greenMatch.fdaShortage.includes('Active') ? 'Limited Availability' : 'Available')) : null);
  const updateDate = rj.update_date || rj['Updated'] || (r.report_year ? String(r.report_year) : (greenMatch ? '2026 (TİTCK / SGK)' : '—'));
  const initialDate = rj.initial_posting_date || rj['Initial posting date'] || null;
  const contactInfo = rj.contact_info || (greenMatch ? greenMatch.manufacturer : null);

  let availBadgeHtml = '<span style="color:var(--muted); font-size:11px;">—</span>';
  if (availability) {
    const avLow = availability.toLowerCase();
    if (avLow.includes('available') && !avLow.includes('un') && !avLow.includes('limit')) {
      availBadgeHtml = `<span class="avail-badge avail-green" title="Stok Mevcut">● ${esc(availability)}</span>`;
    } else if (avLow.includes('limit') || avLow.includes('allocat')) {
      availBadgeHtml = `<span class="avail-badge avail-amber" title="Kısıtlı Bulunabilirlik">▲ ${esc(availability)}</span>`;
    } else {
      availBadgeHtml = `<span class="avail-badge avail-red" title="Temin Edilemiyor / Kriz">✕ ${esc(availability)}</span>`;
    }
  }

  return {
    ...r,
    greenData: greenMatch,
    therapeuticCategory,
    presentation,
    availability,
    availBadgeHtml,
    updateDate,
    initialDate,
    contactInfo,
    reasonText: reasonText || (isGreen ? 'Kontrole tabi yeşil reçeteli molekül' : null),
    shortageReasonDisplay: reasonText || (isGreen ? 'Kontrole Tabi Molekül' : null),
    categoryKey,
    categoryLabel,
    action: finalAction,
    actionDetail: finalActionDetail,
    displayStatus,
    statusBadgeHtml,
    isDirectShortage,
    isCurrent,
    isResolved,
    hasShortageReason: Boolean(reasonText && reasonText.trim() && reasonText !== 'Belirtilmemiş'),
    isGreen,
    riskScore: score,
    riskTier: tier,
    riskTierLabel: tierLabel
  };
}

const crossSubstancesRegex = /\b(methylphenidate|lisdexamfetamine|atomoxetine|liraglutide|ifosfamide|methotrexate|midazolam|hydroxocobalamin|insulin|semaglutide|alteplase|docetaxel|voriconazole|arsenic trioxide|somatropin|peginterferon|cetrorelix|tazobactam|aprepitant)\b/i;

function hasCrossShortage(r) {
  if (!r) return false;
  if (r.has_cross_match) return true;
  const text = `${r.generic_name || ''} ${r.brand_name || ''} ${r.medicine_affected || ''} ${r.product_name || ''} ${r.name || ''}`;
  return crossSubstancesRegex.test(text);
}

// ==========================================================================
// V2 TEDARİK KRİZLERİ TABLOSU HÜCRE OLUŞTURUCULARI (PAYLAŞILAN FONKSİYONLAR)
// ==========================================================================
function renderReasonCell(r) {
  const rawReason = r.shortageReasonDisplay || r.shortage_reason || '';
  if (!rawReason) return '<span style="color:var(--muted); font-size:11px;">—</span>';

  const isZeroEquiv = r.greenData && r.greenData.localEquivCount === 0;
  let trDesc = getFdaReasonTr(rawReason);
  let enReason = rawReason;

  if (rawReason.includes('İthal') || rawReason.includes('Muadil') || rawReason.includes('Kota') || rawReason.includes('Kontrole')) {
    trDesc = rawReason;
    enReason = isZeroEquiv ? '0 Muadil (Monopol İthalat)' : 'TİTCK / Ek-4/A Kontrolü';
  }

  return `
    <div class="v2-reason-chip ${isZeroEquiv ? 'alert-zero' : ''}">
      <span class="v2-reason-tr">${esc(trDesc)}</span>
      ${enReason && enReason !== trDesc ? `<span class="v2-reason-en">FDA: ${esc(enReason)}</span>` : ''}
    </div>
  `;
}

function renderActionCell(r) {
  const scenarioMode = riskCriteriaDrugScoreMode === 'equal' || riskCriteriaDrugScoreMode === 'riskImpact';
  const displayScore = scenarioMode ? calculateDrugTotalRiskScore(r).score : Number(r.riskScore || 0);
  const displayTier = scenarioMode ? getCriteriaRiskTier(displayScore) : null;
  const tierClass = displayTier ? (displayScore >= 60 ? 'high' : displayScore >= 40 ? 'med' : 'low') : r.riskTier;
  const tierLabel = displayTier ? displayTier.label : r.riskTierLabel;
  return `
    <div style="display:flex; flex-direction:column; gap:6px;">
      <div><span class="risk-pill ${tierClass}">${tierLabel} (${displayScore.toFixed(2)})</span></div>
    <div class="v2-action-cell" style="width:220px; max-width:220px; box-sizing:border-box; white-space:normal; overflow-wrap:anywhere; word-break:break-word;">
        <div class="v2-action-title">
          <span>⚡</span> <span>${esc(r.action || 'Rutin Tedarik İzleme')}</span>
        </div>
        ${r.actionDetail ? `<span class="v2-action-desc">${esc(r.actionDetail)}</span>` : ''}
      </div>
    </div>
  `;
}

function renderDrugCell(r) {
  return `
    <td class="drug-cell">
      <b style="font-size:13px; color:#0f172a; line-height:1.35;">${esc(label(r))}</b>
      <small style="font-size:11px; color:#64748b; margin-top:2px;">${esc(r.brand_name || r.product_ndc || r.ndc || '—')}</small>
      ${r.greenData ? `
        <div class="green-rx-meta">
          <span class="badge" style="background:#ecfdf5; color:#065f46; border:1px solid #10b981; font-size:10.5px; width:fit-content; font-weight:700;">
            🟢 YEŞİL REÇETE (${esc(r.greenData.origin)}${r.greenData.deaSchedule ? ` · ${esc(r.greenData.deaSchedule)}` : ''}${r.greenData.name !== (r.generic_name || '').toUpperCase() ? ` · Etkin Madde: ${esc(r.greenData.name)}` : ''})
          </span>
          <div style="font-size:11px; color:#334155; margin-top:2px;">
            ${r.greenData.localEquivCount > 0 
              ? `<span style="color:#047857; font-weight:700;">● ${r.greenData.localEquivCount} Yerli Muadil (${esc(r.greenData.brand)})</span>` 
              : `<span style="color:#b91c1c; font-weight:800; background:#fee2e2; padding:1px 6px; border-radius:4px; border:1px solid #fca5a5;">⚠ 0 Yerli Muadil (${esc(r.greenData.brand)} - Monopol)</span>`}
            <span style="color:var(--muted); margin-left:4px;">· SGK: ${esc(r.greenData.equivGroup)}</span>
          </div>
          ${r.greenData.yurtDisiList && r.greenData.yurtDisiList !== 'Hayır' ? `
            <span class="badge" style="background:#fffbeb; color:#92400e; border:1px solid #fde68a; font-size:10px; width:fit-content; font-weight:700;">
              🏛️ SGK Yurt Dışı İlaç: ${esc(r.greenData.yurtDisiList)}
            </span>
          ` : ''}
        </div>
      ` : ''}
    </td>
  `;
}

function renderEmaCrisisStatusCell(r) {
  const match = getEmaCrisisMatch(r);
  if (!match) {
    return `
      <div>
        <span class="badge" style="background:#f8fafc; color:#94a3b8; border:1px solid #e2e8f0; font-size:10.5px; font-weight:600;" title="Avrupa İlaç Ajansı (EMA) kriz kataloğunda kriz kaydı bildirilmemiştir.">
          ⚪ AB'de Kriz Yok
        </span>
      </div>
    `;
  }

  const isOngoing = (match.status || '').toLowerCase().includes('ongoing');
  const isResolved = (match.status || '').toLowerCase().includes('resolved');

  const bg = isOngoing ? '#fee2e2' : (isResolved ? '#dcfce7' : '#fef3c7');
  const color = isOngoing ? '#991b1b' : (isResolved ? '#15803d' : '#92400e');
  const border = isOngoing ? '#fecaca' : (isResolved ? '#bbf7d0' : '#fde68a');
  const icon = isOngoing ? '🚨' : (isResolved ? '🟢' : '🛑');

  return `
    <div style="display:flex; flex-direction:column; gap:3px;">
      <span class="badge" style="background:${bg}; color:${color}; border:1px solid ${border}; font-weight:800; font-size:10.5px; width:fit-content; cursor:pointer;" onclick="event.stopPropagation(); setShortageV2Source('cross_fda_ema');" title="Tıkla: FDA ve EMA birleşik kriz analizini görüntüle">
        ${icon} ${esc(match.status_tr || match.status)}
      </span>
      ${match.detail ? `<small style="font-size:10px; color:#475569; line-height:1.2;">${esc(match.detail)}</small>` : ''}
    </div>
  `;
}

function renderFdaCrisisStatusCell(r) {
  const isCross = hasCrossShortage(r);
  if (isCross) {
    return `
      <div style="display:flex; flex-direction:column; gap:3px;">
        <span class="badge" style="background:#fee2e2; color:#b91c1c; border:1px solid #fecaca; font-weight:800; font-size:10.5px; width:fit-content; cursor:pointer;" onclick="event.stopPropagation(); setShortageV2Source('cross_fda_ema');" title="Bu ilaç hem FDA hem EMA kriz listesinde! Birleşik analize gitmek için tıkla.">
          ⚡ Aktif Kriz (Current)
        </span>
        <small style="font-size:10px; color:#991b1b; font-weight:700;">🇺🇸 FDA Kriz Kayıtlı</small>
      </div>
    `;
  }
  return `
    <div>
      <span class="badge" style="background:#f8fafc; color:#94a3b8; border:1px solid #e2e8f0; font-size:10.5px; font-weight:600;" title="ABD FDA kriz kataloğunda bu molekül için bildirilmiş aktif kriz kaydı bulunmuyor.">
        ⚪ ABD'de Kriz Yok
      </span>
    </div>
  `;
}

function shortageTableV2(rows, isFdaSource = true, source = currentShortageV2Source) {
  if (!rows.length) return '<p class="empty notice" style="font-size:13px; font-weight:600; padding:32px;">🔍 Seçili filtrelere veya arama kriterine uygun kriz kaydı bulunamadı. Lütfen filtreleri gevşetmeyi veya sıfırlamayı deneyin.</p>';


  const activeSource = source || currentShortageV2Source || (rows[0] && rows[0].source);
  const isCrossSource = activeSource === 'cross_fda_ema' || (rows[0] && rows[0].id && String(rows[0].id).startsWith('cross-'));
  if (isCrossSource) {
    return `
      <div class="data-table">
        <table>
          <thead>
            <tr>
              <th style="min-width:230px;" title="Veri Seti: FDA ve EMA Ortak Kriz Molekülleri">Ortak Molekül & Ticari Markalar (FDA ∩ EMA)</th>
              <th title="Veri Seti: DSRDS Transatlantik Sistemik Risk Modeli">Transatlantik Risk (DSRDS Modeli)</th>
              <th style="min-width:240px;" title="Veri Seti: ABD Gıda ve İlaç Dairesi (FDA) Kriz Kayıtları">🇺🇸 ABD FDA Kriz Verileri (FDA)</th>
              <th style="min-width:240px;" title="Veri Seti: Avrupa İlaç Ajansı (EMA) Kriz Kayıtları">🇪🇺 AB EMA Kriz Verileri (EMA)</th>
              <th style="min-width:240px; padding:12px 16px;" title="Veri Seti: FDA Kataloğu Alternatif Üretici Eşleştirmesi">Alternatif Üretici (FDA Analizi)</th>
              <th style="min-width:160px; padding:12px 14px;" title="Veri Seti: CMS Part D 15 Aylık Reçete Talebi (Claims)">
                <div style="font-weight:700;">Medicare Reçete Talebi (CMS)</div>
                <div style="font-size:10px; font-weight:600; color:#0284c7; text-transform:none; margin-top:3px; background:#e0f2fe; padding:2px 6px; border-radius:4px; width:fit-content; border:1px solid #bae6fd;">⏱ 2025 – 2026 Q1 (15 Ay)</div>
              </th>
              <th style="min-width:165px; padding:12px 14px;" title="Veri Seti: CMS Part D 15 Aylık Kamu Bütçesi Harcaması ($)">
                <div style="font-weight:700;">Medicare Harcama ($) (CMS)</div>
                <div style="font-size:10px; font-weight:600; color:#059669; text-transform:none; margin-top:3px; background:#ecfdf5; padding:2px 6px; border-radius:4px; width:fit-content; border:1px solid #a7f3d0;">⏱ 2025 – 2026 Q1 (15 Ay)</div>
              </th>
              <th title="Veri Seti: Avrupa İlaç Ajansı (EMA) Tahmini Çözülme Takvimi">Beklenen Çözülme (EMA)</th>
              <th style="min-width:260px;" title="Veri Seti: DSRDS Endüstri Mühendisliği Stratejik Karar Desteği">Küresel Endüstri Mühendisliği Aksiyonu (DSRDS Modeli)</th>
              <th title="Veri Seti: EMA Resmi Duyuru Sayfası">Resmi Bildirim (EMA)</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => {
              const ema = r.ema_data || {};
              const fda = r.fda_data || {};
              const isCrit = r.cross_risk_tier === 'CRITICAL';
              const isHigh = r.cross_risk_tier === 'HIGH';
              const badgeClass = isCrit ? 'cross-badge-critical' : (isHigh ? 'cross-badge-high' : 'cross-badge-resolved');

              return `
                <tr class="selectable">
                  <td>
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                      <b style="font-size:13.5px; color:#0f172a;">${esc(r.molecule_name)}</b>
                      ${r.is_green ? `<span class="badge" style="background:#ecfdf5; color:#065f46; border:1px solid #10b981; font-size:10px; font-weight:800;">🟢 YEŞİL REÇETE</span>` : ''}
                    </div>
                    <div style="font-size:11px; color:#64748b; margin-top:3px; line-height:1.35;">
                      <b>Markalar:</b> ${esc(r.brand_names_combined || '—')}
                    </div>
                    <div style="margin-top:4px;">
                      <span class="cross-tag-both">🌐 FDA ∩ EMA Ortak Kriz</span>
                    </div>
                  </td>
                  <td>
                    <span class="${badgeClass}">${esc(r.cross_risk_label)}</span>
                    <div style="font-size:11px; font-weight:700; color:#475569; margin-top:4px;">
                      Sistemik Risk: <span style="color:${isCrit ? '#dc2626' : (isHigh ? '#d97706' : '#16a34a')}; font-weight:800; font-size:12.5px;">${r.cross_risk_score}</span> / 100
                    </div>
                  </td>
                  <td>
                    <div class="cross-box cross-box-fda">
                      <div style="font-weight:700; color:#1e293b; display:flex; justify-content:space-between; align-items:center;">
                        <span>🇺🇸 FDA Durumu:</span>
                        <span class="badge" style="background:${(fda.status_display || '').includes('Current') ? '#fee2e2' : '#f1f5f9'}; color:${(fda.status_display || '').includes('Current') ? '#b91c1c' : '#475569'}; font-weight:800; font-size:10px;">${esc(fda.status_display || 'Belirtilmemiş')}</span>
                      </div>
                      <div style="font-size:11px; color:#475569; margin-top:3px;">
                        <b>${fda.record_count || 0}</b> FDA kriz kaydı · <b>${(fda.generics || []).length}</b> formülasyon
                      </div>
                      ${(fda.reasons && fda.reasons.length > 0) ? `
                        <div style="font-size:10.5px; color:#0369a1; margin-top:3px; font-style:italic;">
                          Neden: ${esc(fda.reasons.slice(0, 2).join('; '))}
                        </div>
                      ` : ''}
                    </div>
                  </td>
                  <td>
                    <div class="cross-box cross-box-ema">
                      <div style="font-weight:700; color:#0369a1; display:flex; justify-content:space-between; align-items:center;">
                        <span>🇪🇺 EMA Durumu:</span>
                        <span class="badge" style="background:${(ema.status_display || '').includes('ongoing') ? '#fee2e2' : '#dcfce7'}; color:${(ema.status_display || '').includes('ongoing') ? '#b91c1c' : '#15803d'}; font-weight:800; font-size:10px;">${esc(ema.status_display || 'Belirtilmemiş')}</span>
                      </div>
                      <div style="margin-top:3px;">
                        ${ema.is_monopoly 
                          ? `<span class="ema-alt-pill-no" style="font-size:10.5px; padding:2px 6px;">⚠ Alternatif Yok (Monopol)</span>` 
                          : `<span class="ema-alt-pill-yes" style="font-size:10.5px; padding:2px 6px;">✓ Alternatif Var</span>`}
                      </div>
                      ${(ema.mesh_categories && ema.mesh_categories.length > 0) ? `
                        <div style="font-size:10.5px; color:#475569; margin-top:3px;">
                          MeSH: ${esc(ema.mesh_categories.slice(0, 2).join(', '))}
                        </div>
                      ` : ''}
                    </div>
                  </td>
                  ${renderAlternativeManufacturersCell(r)}
                  ${renderMedicareCells(r)}
                  <td>
                    <div style="font-size:12px; font-weight:700; color:#0f172a;">
                      ${ema.resolution_display ? `🎯 ${esc(ema.resolution_display)}` : '<span style="color:#64748b; font-style:italic;">Belirtilmemiş</span>'}
                    </div>
                  </td>
                  <td>
                    <div class="v2-action-cell">
                      <div class="v2-action-title">
                        <span>⚡</span> <span>${esc(r.action || 'Küresel Stratejik Stok')}</span>
                      </div>
                      <span class="v2-action-desc">${esc(r.action_detail || '')}</span>
                    </div>
                  </td>
                  <td>
                    ${(ema.urls && ema.urls[0]) ? `
                      <a href="${esc(ema.urls[0])}" target="_blank" rel="noopener noreferrer" class="button" style="padding:6px 12px; font-size:11px; font-weight:700; text-decoration:none; display:inline-flex; align-items:center; gap:4px;" onclick="event.stopPropagation();">
                        EMA ↗
                      </a>
                    ` : '<span style="color:var(--muted); font-size:11px;">—</span>'}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  const isEmaSource = activeSource === 'EMA Shortages' || (rows[0] && rows[0].source === 'EMA Shortages');
  if (isEmaSource) {
    return `
      <div class="data-table">
        <table>
          <thead>
            <tr>
              <th style="min-width:210px;" title="Veri Seti: Avrupa İlaç Ajansı (EMA) İlaç ve INN Adı">İlaç Adı & Etken Madde (EMA)</th>
              <th title="Veri Seti: Avrupa İlaç Ajansı (EMA) Resmi Kriz Durumu">AB (EMA) Kriz Durumu (EMA)</th>
              <th style="min-width:145px;" title="Veri Seti: ABD FDA Veri Tabanı Eşleşmesi">FDA Kriz Durumu (FDA)</th>
              <th style="min-width:160px; padding:12px 14px;" title="Veri Seti: CMS Part D 15 Aylık Reçete Talebi (Claims)">
                <div style="font-weight:700;">Medicare Reçete Talebi (CMS)</div>
                <div style="font-size:10px; font-weight:600; color:#0284c7; text-transform:none; margin-top:3px; background:#e0f2fe; padding:2px 6px; border-radius:4px; width:fit-content; border:1px solid #bae6fd;">⏱ 2025 – 2026 Q1 (15 Ay)</div>
              </th>
              <th style="min-width:165px; padding:12px 14px;" title="Veri Seti: CMS Part D 15 Aylık Kamu Bütçesi Harcaması ($)">
                <div style="font-weight:700;">Medicare Harcama ($) (CMS)</div>
                <div style="font-size:10px; font-weight:600; color:#059669; text-transform:none; margin-top:3px; background:#ecfdf5; padding:2px 6px; border-radius:4px; width:fit-content; border:1px solid #a7f3d0;">⏱ 2025 – 2026 Q1 (15 Ay)</div>
              </th>
              <th style="min-width:180px;" title="Veri Seti: EMA MeSH (Medical Subject Headings) Sınıflandırması">Terapötik Alan (EMA / MeSH)</th>
              <th style="min-width:240px; padding:12px 16px;" title="Veri Seti: EMA İlaç Formu ve Dozaj Bilgisi">Etkilenen Form & Dozaj (EMA)</th>
              <th style="min-width:240px; padding:12px 16px;" title="Veri Seti: FDA Kataloğu Alternatif Üretici Eşleştirmesi">Alternatif Üretici (FDA Analizi)</th>
              <th title="Veri Seti: EMA Alternatif İlaç Bulunabilirlik Tespiti">Alternatif Bulunabilirliği (EMA)</th>
              <th title="Veri Seti: EMA Kriz Takvimi ve Çözülme Beklentisi">Tarihler & Beklenen Çözülme (EMA)</th>
              <th style="min-width:220px;" title="Veri Seti: DSRDS Endüstri Mühendisliği Karar Destek Algoritması">Kırılganlık / EM Aksiyonu (DSRDS Modeli)</th>
              <th title="Veri Seti: EMA Resmi Duyuru Sayfası">Resmi Bildirim (EMA)</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => {
              const raw = r.raw_json || {};
              const alt = raw.availability_of_alternatives;
              let altHtml = '<span class="ema-alt-pill-unknown">Belirtilmemiş</span>';
              if (alt === 'Yes') {
                altHtml = '<span class="ema-alt-pill-yes">✓ Alternatif Var</span>';
              } else if (alt === 'No') {
                altHtml = '<span class="ema-alt-pill-no">⚠ Alternatif Yok (Kritik)</span>';
              } else if (alt) {
                altHtml = `<span class="ema-alt-pill-unknown">${esc(alt)}</span>`;
              }
              const meshList = (raw.therapeutic_area_mesh || '').split(';').filter(Boolean);
              const forms = raw.pharmaceutical_forms_affected || '—';
              const strengths = raw.strengths_affected;

              return `
                <tr data-id="${r.id}" class="selectable" style="cursor:pointer">
                  <td>
                    <div style="font-weight:800; font-size:13.5px; color:#1e3a8a;">
                      ${esc(r.brand_name || raw.medicine_affected || '—')}
                    </div>
                    <div style="font-size:12px; color:#475569; font-weight:600; margin-top:2px;">
                      🧪 INN: ${esc(r.generic_name || raw.international_non_proprietary_name_inn_or_common_name || '—')}
                    </div>
                    <div style="margin-top:4px; display:flex; flex-wrap:wrap; gap:4px; align-items:center;">
                      <span class="ema-source-badge">🇪🇺 EMA</span>
                      ${r.isGreen ? '<span class="badge" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-size:10px; font-weight:700;">🟢 Yeşil Reçete</span>' : ''}
                      <span class="badge" style="background:#f1f5f9; color:#475569; font-size:10px;">${esc(raw.category || 'Human')}</span>
                    </div>
                  </td>
                  <td>${r.statusBadgeHtml}</td>
                  <td>${renderFdaCrisisStatusCell(r)}</td>
                  ${renderMedicareCells(r)}
                  <td>
                    ${meshList.length > 0 ? `
                      <div style="display:flex; flex-direction:column; gap:4px;">
                        ${meshList.slice(0, 2).map(m => `<span class="ema-mesh-chip" title="${esc(m)}">${esc(m)}</span>`).join('')}
                        ${meshList.length > 2 ? `<small style="font-size:10px; color:#64748b;">+${meshList.length - 2} alan daha</small>` : ''}
                      </div>
                    ` : '<span style="color:var(--muted); font-size:11px;">—</span>'}
                  </td>
                  <td style="min-width:240px; max-width:320px; vertical-align:top; padding:14px 16px; white-space:normal;">
                    <div style="font-size:12.5px; color:#1e293b; font-weight:600; line-height:1.5; word-break:break-word;">
                      ${esc(forms)}
                    </div>
                    ${strengths ? `
                      <div style="margin-top:8px; font-size:11px; color:#0369a1; background:#f0f9ff; padding:3px 8px; border-radius:5px; border:1px solid #bae6fd; display:inline-block; font-weight:600;">
                        Doz: ${esc(strengths)}
                      </div>
                    ` : ''}
                  </td>
                  ${renderAlternativeManufacturersCell(r)}
                  <td>${altHtml}</td>
                  <td style="min-width:180px; vertical-align:top; padding:14px 16px; white-space:normal;">
                    <div style="display:flex; flex-direction:column; gap:6px;">
                      <div>
                        <span style="font-size:10px; font-weight:700; color:#0f172a; text-transform:uppercase; letter-spacing:0.3px; display:block;">
                          🎯 Beklenen Çözülme:
                        </span>
                        <span style="font-size:12px; font-weight:700; color:#1e293b;">
                          ${raw.expected_resolution ? esc(raw.expected_resolution) : (raw.expected_resolution_date ? esc(raw.expected_resolution_date) : '<span style="color:#94a3b8; font-weight:400; font-style:italic;">Belirtilmemiş</span>')}
                        </span>
                      </div>
                      ${raw.start_of_shortage_date ? `
                        <div style="border-top:1px dashed #e2e8f0; padding-top:4px;">
                          <span style="font-size:10px; font-weight:700; color:#b45309; text-transform:uppercase; display:block;">
                            ⚠ Kriz Başlangıcı:
                          </span>
                          <span style="font-size:11.5px; color:#b45309; font-weight:600;">
                            ${esc(raw.start_of_shortage_date)}
                          </span>
                        </div>
                      ` : ''}
                      ${raw.last_updated_date ? `
                        <div style="border-top:1px dashed #e2e8f0; padding-top:4px;">
                          <span style="font-size:10px; font-weight:600; color:#0369a1; text-transform:uppercase; display:block;">
                            🔄 Son Revizyon:
                          </span>
                          <span style="font-size:11.5px; color:#0369a1; font-weight:600;">
                            ${esc(raw.last_updated_date)}
                          </span>
                        </div>
                      ` : ''}
                      ${raw.first_published_date ? `
                        <div style="border-top:1px dashed #e2e8f0; padding-top:4px;">
                          <span style="font-size:10px; font-weight:600; color:#64748b; text-transform:uppercase; display:block;">
                            📢 İlk İlan:
                          </span>
                          <span style="font-size:11px; color:#64748b;">
                            ${esc(raw.first_published_date)}
                          </span>
                        </div>
                      ` : ''}
                    </div>
                  </td>
                  <td>${renderActionCell(r)}</td>
                  <td>
                    ${raw.shortage_url ? `
                      <a href="${esc(raw.shortage_url)}" target="_blank" rel="noopener noreferrer" class="button" style="padding:6px 12px; font-size:11.5px; font-weight:700; text-decoration:none; display:inline-flex; align-items:center; gap:4px;" onclick="event.stopPropagation();">
                        EMA Sayfası ↗
                      </a>
                    ` : `<button class="button" style="padding:6px 12px; font-size:11.5px; font-weight:700;" onclick="event.stopPropagation(); detail('${r.id}')">İncele →</button>`}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  if (isFdaSource) {
    return `
      <div class="data-table">
        <table>
          <thead>
            <tr>
              <th style="min-width:200px;" title="Veri Seti: ABD FDA (Food and Drug Administration) Resmi Kriz Kataloğu">İlaç / Etkin Madde & Marka (FDA)</th>
              <th title="Veri Seti: ABD FDA Drug Shortages Veri Tabanı">FDA Kriz Durumu (FDA)</th>
              <th style="min-width:145px;" title="Veri Seti: Avrupa İlaç Ajansı (EMA) Resmi Kriz Kataloğu">EMA Kriz Durumu (EMA)</th>
              <th style="min-width:160px; padding:12px 14px;" title="Veri Seti: CMS (Centers for Medicare & Medicaid Services) Part D 15 Aylık Reçete Talebi (Claims)">
                <div style="font-weight:700;">Medicare Reçete Talebi (CMS)</div>
                <div style="font-size:10px; font-weight:600; color:#0284c7; text-transform:none; margin-top:3px; background:#e0f2fe; padding:2px 6px; border-radius:4px; width:fit-content; border:1px solid #bae6fd;">⏱ 2025 – 2026 Q1 (15 Ay)</div>
              </th>
              <th style="min-width:165px; padding:12px 14px;" title="Veri Seti: CMS (Centers for Medicare & Medicaid Services) Part D 15 Aylık Kamu Bütçesi Harcaması ($)">
                <div style="font-weight:700;">Medicare Harcama ($) (CMS)</div>
                <div style="font-size:10px; font-weight:600; color:#059669; text-transform:none; margin-top:3px; background:#ecfdf5; padding:2px 6px; border-radius:4px; width:fit-content; border:1px solid #a7f3d0;">⏱ 2025 – 2026 Q1 (15 Ay)</div>
              </th>
              <th title="Veri Seti: ABD FDA Drug Shortages Terapötik Sınıflandırma">Terapötik Kategori (FDA)</th>
              <th style="min-width:180px;" title="Veri Seti: ABD FDA Kriz Bildirim Gerekçesi & Kök Neden">Sıkıntı Nedeni & Kök Neden (FDA)</th>
              <th title="Veri Seti: ABD FDA Tedarik & Dağıtım Stok Bildirimi">Bulunabilirlik (Stok) (FDA)</th>
              <th style="min-width:280px; padding:12px 16px;" title="Veri Seti: ABD FDA Sunum, Dozaj Formu & NDC Kodları">Sunum & Dozaj Formu (FDA)</th>
              <th style="min-width:260px; padding:12px 16px;" title="Veri Seti: ABD FDA Üretici Firma & Tedarik İletişim Bilgisi">Üretici Firma & İletişim (FDA)</th>
              <th style="min-width:240px; padding:12px 16px;" title="Veri Seti: FDA Kataloğu Eş Zamanlı Etken Madde & Form Üretici Analizi">Alternatif Üretici (FDA Analizi)</th>
              <th style="min-width:160px; padding:12px 14px;" title="Veri Seti: ABD FDA İlk İlan ve Son Güncelleme Takvimi">Kriz Tarihleri (FDA)</th>
              <th style="min-width:220px;" title="Veri Seti: DSRDS Endüstri Mühendisliği Karar Destek Algoritması & Risk Skoru">Kırılganlık / EM Aksiyonu (DSRDS Modeli)</th>
              <th title="İşlem: Sistem Kayıt Detayı ve Çapraz Eşleşmeleri Görüntüle">İşlem (Sistem)</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr data-id="${r.id}" class="selectable" style="cursor:pointer">
                ${renderDrugCell(r)}
                <td>${r.statusBadgeHtml}</td>
                <td>${renderEmaCrisisStatusCell(r)}</td>
                ${renderMedicareCells(r)}
                <td>
                  ${r.therapeuticCategory ? `
                    <span class="category-pill">${esc(r.therapeuticCategory)}</span>
                  ` : '<span style="color:var(--muted); font-size:11px;">—</span>'}
                </td>
                <td>${renderReasonCell(r)}</td>
                <td>${r.availBadgeHtml}</td>
                <td style="min-width:280px; max-width:340px; vertical-align:top; padding:14px 16px; white-space:normal;">
                  <div style="font-size:12.5px; color:#1e293b; line-height:1.55; word-break:break-word; font-weight:500;">
                    ${esc(r.presentation)}
                  </div>
                  ${(r.ndc || r.application_no) ? `
                    <div style="margin-top:10px; display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
                      ${r.ndc ? `<code style="font-size:10.5px; color:#475569; background:#f1f5f9; padding:3px 8px; border-radius:5px; border:1px solid #e2e8f0; font-family:monospace; display:inline-flex; align-items:center; gap:3px;"><span style="color:#94a3b8;">NDC:</span> ${esc(r.ndc)}</code>` : ''}
                      ${r.application_no ? `<code style="font-size:10.5px; color:#0369a1; background:#e0f2fe; padding:3px 8px; border-radius:5px; font-weight:700; border:1px solid #bae6fd; font-family:monospace; display:inline-flex; align-items:center; gap:3px;"><span style="color:#0284c7;">FDA:</span> ${esc(r.application_no)}</code>` : ''}
                    </div>
                  ` : ''}
                </td>
                <td style="min-width:260px; max-width:320px; vertical-align:top; padding:14px 16px; white-space:normal;">
                  <div style="font-weight:700; font-size:13px; color:#0f172a; line-height:1.45; word-break:break-word; display:flex; align-items:flex-start; gap:6px;">
                    <span style="font-size:14px; flex-shrink:0; margin-top:1px;">🏢</span>
                    <span>${esc(r.manufacturer || r.vendor || '—')}</span>
                  </div>
                  ${r.contactInfo ? `
                    <div style="margin-top:10px; font-size:11.5px; color:#0369a1; background:#f0f9ff; padding:7px 11px; border-radius:7px; border:1px solid #bae6fd; line-height:1.45; word-break:break-word; box-shadow:0 1px 3px rgba(2,132,199,0.06);">
                      <div style="font-weight:700; font-size:10.5px; color:#0284c7; text-transform:uppercase; letter-spacing:0.3px; margin-bottom:3px; display:flex; align-items:center; gap:4px;">
                        <span>📞</span> <span>İletişim & Tedarik:</span>
                      </div>
                      <div style="color:#0c4a6e; font-weight:500;">
                        ${esc(r.contactInfo)}
                      </div>
                    </div>
                  ` : ''}
                </td>
                ${renderAlternativeManufacturersCell(r)}
                <td style="min-width:160px; vertical-align:top; padding:14px 16px; white-space:normal;">
                  <div style="display:flex; flex-direction:column; gap:6px;">
                    <div>
                      <span style="font-size:10px; font-weight:700; color:#0284c7; text-transform:uppercase; letter-spacing:0.3px; display:block;">
                        🔄 Son Güncelleme:
                      </span>
                      <span style="font-size:12px; font-weight:700; color:#0f172a;">
                        ${esc(r.updateDate || '—')}
                      </span>
                    </div>
                    ${r.initialDate ? `
                      <div style="border-top:1px dashed #e2e8f0; padding-top:5px;">
                        <span style="font-size:10px; font-weight:600; color:#64748b; text-transform:uppercase; letter-spacing:0.3px; display:block;">
                          📢 İlk İlan Tarihi:
                        </span>
                        <span style="font-size:11.5px; color:#475569; font-weight:600;">
                          ${esc(r.initialDate)}
                        </span>
                      </div>
                    ` : ''}
                  </div>
                </td>
                <td>${renderActionCell(r)}</td>
                <td><button class="button" style="padding:6px 12px; font-size:11.5px; font-weight:700;" onclick="event.stopPropagation(); detail('${r.id}')">İncele →</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  return `
    <div class="data-table">
      <table>
        <thead>
          <tr>
            <th style="min-width:200px;" title="Veri Seti: ABD FDA / Ulusal Katalog">İlaç / Etkin Madde & Marka (FDA)</th>
            <th title="Veri Seti: Kayıt Kaynağı">Kaynak (Veri Seti)</th>
            <th style="min-width:250px; padding:12px 16px;" title="Veri Seti: ABD FDA Üretici ve Tedarikçi Bilgisi">Üretici / Tedarikçi (FDA)</th>
            <th style="min-width:240px; padding:12px 16px;" title="Veri Seti: FDA Kataloğu Alternatif Üretici Eşleştirmesi">Alternatif Üretici (FDA Analizi)</th>
            <th title="Veri Seti: ABD FDA / NDC Kodu">NDC / Kod (FDA)</th>
            <th title="Veri Seti: ABD FDA Kriz Kataloğu">FDA Kriz Durumu (FDA)</th>
            <th style="min-width:145px;" title="Veri Seti: Avrupa İlaç Ajansı (EMA) Kriz Kataloğu">EMA Kriz Durumu (EMA)</th>
            <th style="min-width:160px; padding:12px 14px;" title="Veri Seti: CMS Part D 15 Aylık Reçete Talebi (Claims)">
              <div style="font-weight:700;">Medicare Reçete Talebi (CMS)</div>
              <div style="font-size:10px; font-weight:600; color:#0284c7; text-transform:none; margin-top:3px; background:#e0f2fe; padding:2px 6px; border-radius:4px; width:fit-content; border:1px solid #bae6fd;">⏱ 2025 – 2026 Q1 (15 Ay)</div>
            </th>
            <th style="min-width:165px; padding:12px 14px;" title="Veri Seti: CMS Part D 15 Aylık Kamu Bütçesi Harcaması ($)">
              <div style="font-weight:700;">Medicare Harcama ($) (CMS)</div>
              <div style="font-size:10px; font-weight:600; color:#059669; text-transform:none; margin-top:3px; background:#ecfdf5; padding:2px 6px; border-radius:4px; width:fit-content; border:1px solid #a7f3d0;">⏱ 2025 – 2026 Q1 (15 Ay)</div>
            </th>
            <th style="min-width:180px;" title="Veri Seti: ABD FDA Kriz Nedeni">Sıkıntı Nedeni (FDA)</th>
            <th style="min-width:220px;" title="Veri Seti: DSRDS Endüstri Mühendisliği Karar Destek Algoritması">Kırılganlık / EM Aksiyonu (DSRDS Modeli)</th>
            <th title="İşlem: Sistem Kayıt Detayı">İşlem (Sistem)</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `
            <tr data-id="${r.id}" class="selectable" style="cursor:pointer">
              ${renderDrugCell(r)}
              <td><span class="source-tag">${esc(sourceLabel(r.source))}</span></td>
              <td style="min-width:250px; max-width:320px; vertical-align:top; padding:14px 16px; white-space:normal;">
                <div style="font-weight:700; font-size:12.5px; color:#0f172a; line-height:1.45; word-break:break-word; display:flex; align-items:center; gap:6px;">
                  <span>🏢</span> <span>${esc(r.manufacturer || r.vendor || '—')}</span>
                </div>
              </td>
              ${renderAlternativeManufacturersCell(r)}
              <td><code style="font-size:11px;">${esc(r.ndc || r.product_ndc || r.package_ndc || '—')}</code></td>
              <td>${r.statusBadgeHtml}</td>
              <td>${renderEmaCrisisStatusCell(r)}</td>
              ${renderMedicareCells(r)}
              <td>${renderReasonCell(r)}</td>
              <td>${renderActionCell(r)}</td>
              <td><button class="button" style="padding:6px 12px; font-size:11.5px; font-weight:700;" onclick="event.stopPropagation(); detail('${r.id}')">İncele →</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}


async function shortagePageV2(
  query = currentShortageV2Query,
  source = currentShortageV2Source,
  status = currentShortageV2Status,
  reasonFilter = currentShortageV2Reason,
  riskFilter = currentShortageV2Risk,
  greenFilter = currentShortageV2GreenFilter,
  pageNo = currentShortageV2Page
) {
  currentShortageV2Query = query;
  currentShortageV2Source = source;
  currentShortageV2Status = status;
  currentShortageV2Reason = reasonFilter;
  currentShortageV2Risk = riskFilter;
  currentShortageV2GreenFilter = greenFilter || '';
  currentShortageV2Page = pageNo;

  const gSearch = document.querySelector('#globalSearch');
  if (gSearch && gSearch.value !== query) gSearch.value = query;

  const guide = source === 'cross_fda_ema'
    ? guideBanner(
        "ABD FDA ve Avrupa İlaç Ajansı (EMA) resmi kriz listelerinde AYNI ANDA yer alan transatlantik krizdeki moleküllerin birleşik analizidir.",
        "17 temel molekül altında toplanan 240+ kriz kaydı; hem FDA hem EMA statüsü, alternatif mevcudiyeti, CMS Medicare 15 aylık (2025–2026 Q1) reçete talep/harcama verisi ve küresel sistemik risk puanıyla tek kalemde sunulur.",
        "Hem ABD hem Avrupa pazarında açık veren moleküller, yerel distribütör sorunundan öte küresel hammadde (API) ve üretim darboğazına işaret eder."
      )
    : (source === 'EMA Shortages'
      ? guideBanner(
          "Avrupa İlaç Ajansı (EMA) Resmi Kriz Kataloğundaki 85 ilacın güncel kriz verilerini, etken maddelerini ve alternatif bulunabilirlik durumlarını sunar.",
          "EMA kriz durumları, MeSH terapötik alanları, alternatif bulunabilirlik analizleri ve CMS Medicare 15 aylık (2025–2026 Q1) reçete talep/kamu harcama büyüklüklerini içerir.",
          "Alternatif bulunabilirliği olmayan ilaçlar 'Monopol Tedarik Riski' olarak işaretlenmiş olup doğrudan resmi EMA duyuru sayfasına bağlantı içerir."
        )
      : guideBanner(
          "ABD FDA Drug Shortages veri tabanındaki 1.587 kriz kaydının tamamını resmi FDA sitesiyle birebir senkronize şekilde sunan karar destek merkezidir.",
          "FDA resmi portalındaki tüm güncel ve çözülen ilaç krizlerini, terapötik sınıflarını, stok durumlarını ve CMS Medicare 15 aylık (2025–2026 Q1) reçete talep ve bütçe büyüklüklerini tek ekranda inceler.",
          "Dilediğiniz ilacı veya NDC kodunu arayın; terapötik kategori ve stok durumu süzgeçleriyle filtreleyin veya tüm FDA kriz kayıtlarını tek ekranda listeleyin."
        ));

  const headerSub = source === 'cross_fda_ema'
    ? 'FDA ve EMA resmi veri tabanlarında ortak krizdeki 17 temel molekülün tek kalemde birleşik karar destek görünümü.'
    : (source === 'EMA Shortages'
      ? 'Avrupa İlaç Ajansı (EMA) 85 resmi kriz kaydı, MeSH tıbbi alanları, monopol analizleri ve alternatif kararları.'
      : 'FDA Drug Shortages kriz kayıtlarının tamamı, terapötik sınıflamalar ve Endüstri Mühendisliği karar destek motoru.');

  const loadingMsg = source === 'cross_fda_ema'
    ? 'Transatlantik FDA ∩ EMA ortak kriz verileri yükleniyor…'
    : (source === 'EMA Shortages'
      ? 'EMA Avrupa resmi kriz kayıtları yükleniyor…'
      : 'FDA resmi kriz kayıtları yükleniyor…');

  page.innerHTML = header('Tedarik Sıkıntısı Analizi', headerSub) + guide + `<div class="empty glass">${loadingMsg}</div>`;

  if (!v2MedicareCache) {
    fetch('medicare_spending_compact.json?v=1.0.28')
      .then(r => r.json())
      .then(d => { if (d && typeof d === 'object') v2MedicareCache = d; })
      .catch(() => {});
  }

  try {
    let overview;
    let summary;
    let data;
    let isClientRisk = Boolean(riskFilter);
    let matchedGreen = [];

    if (source === 'green_cases') {
      const [ov, sm] = await Promise.all([
        api('/api/overview'),
        api('/api/analytics/shortages')
      ]);
      overview = ov;
      summary = sm;

      const greenRows = turkeyGreenMeds.map(m => ({
        id: `green-${m.name.toLowerCase()}`,
        source: 'Yeşil Reçete (TR)',
        generic_name: m.name,
        brand_name: m.brand,
        manufacturer: m.manufacturer,
        vendor: m.manufacturer,
        ndc: m.barcode,
        product_ndc: m.barcode,
        package_ndc: m.barcode,
        application_no: m.atc,
        shortage_status: m.fdaShortage.includes('Active') ? 'Current' : (m.origin.includes('İTHAL') && m.localEquivCount === 0 ? 'İthal Bağımlısı' : 'Yerli İmalat'),
        shortage_reason: m.origin.includes('İTHAL') && m.localEquivCount === 0 
          ? 'Tek İthal Tedarikçi Bağımlılığı & Yerli Muadil Yokluğu (SGK Ek-1 Dönemsel İthalat)' 
          : (m.fdaShortage.includes('Active') ? m.fdaReason : (m.fdaReason || 'Kontrole Tabi / Ulusal Kota Takibi')),
        report_year: 2026,
        raw_json: {
          therapeutic_category: 'Psikotrop & Narkotik (Yeşil Reçete)',
          presentation: `${m.brand} (${m.origin}) - SGK: ${m.equivGroup}`,
          availability: m.origin.includes('İTHAL') && m.localEquivCount === 0 ? 'Unavailable / Limited' : (m.fdaShortage.includes('Active') ? 'Limited Availability' : 'Available'),
          update_date: '2026 (TİTCK / SGK Ek-4/A)',
          contact_info: m.manufacturer,
          atc: m.atc,
          barcode: m.barcode,
          localEquivCount: m.localEquivCount,
          origin: m.origin,
          yurtDisiList: m.yurtDisiList
        }
      }));

      let filteredGreen = greenRows;
      if (query) {
        const qLow = query.toLowerCase();
        filteredGreen = greenRows.filter(r => 
          r.generic_name.toLowerCase().includes(qLow) ||
          r.brand_name.toLowerCase().includes(qLow) ||
          r.manufacturer.toLowerCase().includes(qLow) ||
          r.ndc.toLowerCase().includes(qLow)
        );
      }
      if (currentShortageV2GreenFilter) {
        if (currentShortageV2GreenFilter === 'import_zero') {
          filteredGreen = filteredGreen.filter(r => (r.raw_json?.origin || '').includes('İTHAL') && r.raw_json?.localEquivCount === 0);
        } else if (currentShortageV2GreenFilter === 'green_active') {
          filteredGreen = filteredGreen.filter(r => r.shortage_status === 'Current');
        } else if (currentShortageV2GreenFilter === 'local_prod') {
          filteredGreen = filteredGreen.filter(r => (r.raw_json?.origin || '').includes('İMAL'));
        } else if (currentShortageV2GreenFilter !== 'green_only' && currentShortageV2GreenFilter !== 'non_green') {
          const targetCanon = (greenAliases[currentShortageV2GreenFilter.toUpperCase()] || currentShortageV2GreenFilter).toUpperCase();
          filteredGreen = filteredGreen.filter(r => r.generic_name.toUpperCase() === targetCanon || r.generic_name.toUpperCase() === currentShortageV2GreenFilter.toUpperCase());
        }
      }
      data = {
        rows: filteredGreen,
        total: filteredGreen.length,
        page: 1,
        limit: filteredGreen.length
      };
    } else if (source === 'Drug Shortages') {
      // ⚡ FDA Resmi Kriz Veri Tabanı (1.587 kayıt)
      // FDA kriz veri tabanındaki 1.587 kaydın tümü yüklenir ve önbelleğe alınır.
      // 1. Önce doğrudan public/fda_shortages_records.json dosyasından 1.587 kaydı sıfır gecikmeyle çek
      if (!v2FdaRecordsCache || v2FdaRecordsCache.length < 1500) {
        let allRows = [];
        try {
          const staticRes = await fetch('fda_shortages_records.json?v=1.0.33').then(r => r.json());
          if (Array.isArray(staticRes) && staticRes.length >= 1500) {
            allRows = staticRes;
          }
        } catch (e) {
          console.warn('FDA static fetch failed, falling back to API:', e);
        }

        const [ov, sm] = await Promise.all([
          api('/api/overview').catch(() => null),
          api('/api/analytics/shortages').catch(() => null)
        ]);
        overview = ov;
        summary = sm;

        // 2. Statik dosya eksikse veya boşsa API'den çekmeyi dene
        if (allRows.length < 1500) {
          try {
            const dt = await api('/api/records?source=Drug%20Shortages&limit=2000');
            allRows = (dt && Array.isArray(dt.rows)) ? dt.rows : [];
            const expectedTotal = Number(dt?.total || overview?.counts?.find(x => x.source === 'Drug Shortages')?.count || 1587);

            // Sunucu 100 kayıtlık sayfalama yapıyorsa, kalan sayfalar paralel getirilerek 1.587 kaydın tümü birleştirilir
            if (expectedTotal > allRows.length && allRows.length > 0) {
              const pageSize = allRows.length;
              const totalPages = Math.ceil(expectedTotal / pageSize);
              const pagePromises = [];
              for (let p = 2; p <= totalPages; p++) {
                pagePromises.push(api(`/api/records?source=Drug%20Shortages&limit=${pageSize}&page=${p}`).catch(() => null));
              }
              const pageResults = await Promise.all(pagePromises);
              for (const pr of pageResults) {
                if (pr && Array.isArray(pr.rows)) {
                  allRows = allRows.concat(pr.rows);
                }
              }
            }
          } catch (e) {
            console.warn('API fetch failed:', e);
          }
        }
        v2FdaRecordsCache = allRows;
        if (!v2EmaRecordsCache) {
          fetch('ema_medicine_shortages.json?v=1.0.31')
            .then(r => r.json())
            .then(d => { if (Array.isArray(d)) v2EmaRecordsCache = d; })
            .catch(() => {});
        }
        if (!v2MedicareCache) {
          fetch('medicare_spending_compact.json?v=1.0.31')
            .then(r => r.json())
            .then(d => { if (d && typeof d === 'object') v2MedicareCache = d; })
            .catch(() => {});
        }
      } else {
        const [ov, sm] = await Promise.all([
          api('/api/overview').catch(() => null),
          api('/api/analytics/shortages').catch(() => null)
        ]);
        overview = ov;
        summary = sm;
      }
      data = {
        rows: v2FdaRecordsCache,
        total: v2FdaRecordsCache.length,
        page: 1,
        limit: v2FdaRecordsCache.length
      };
    } else if (source === 'EMA Shortages') {
      // 🇪🇺 EMA Resmi Kriz Kataloğu (85 kayıt)
      if (!v2EmaRecordsCache || v2EmaRecordsCache.length === 0 || v2EmaRecordsCache[0]?.source !== 'EMA Shortages') {
        const [ov, sm] = await Promise.all([
          api('/api/overview').catch(() => null),
          api('/api/analytics/shortages').catch(() => null)
        ]);
        overview = ov;
        summary = sm;
        let allRows = [];
        // 1. Doğrudan public/ema_medicine_shortages.json dosyasından 85 kaydı anında çek
        try {
          const staticRes = await fetch('ema_medicine_shortages.json?v=1.0.28').then(r => r.json());
          if (Array.isArray(staticRes) && staticRes.length > 0) {
            allRows = staticRes.map((r, idx) => ({
              id: 900000 + idx + 1,
              source: 'EMA Shortages',
              generic_name: r.international_non_proprietary_name_inn_or_common_name || '',
              brand_name: r.medicine_affected || '',
              shortage_status: r.supply_shortage_status || '',
              shortage_reason: `Alternatif: ${r.availability_of_alternatives || 'Belirtilmemiş'} | Terapötik Alan: ${r.therapeutic_area_mesh || 'Genel'}`,
              search_text: `${r.medicine_affected || ''} ${r.international_non_proprietary_name_inn_or_common_name || ''} ${r.therapeutic_area_mesh || ''} ${r.pharmaceutical_forms_affected || ''} ${r.supply_shortage_status || ''}`,
              raw_json: r
            }));
          }
        } catch (e) {
          console.warn('EMA static fetch failed:', e);
        }

        // 2. Fallback: API endpointleri
        if (allRows.length === 0) {
          try {
            const apiRes = await api('/api/ema-shortages');
            if (apiRes && Array.isArray(apiRes.rows) && apiRes.rows.length > 0) {
              allRows = apiRes.rows;
            }
          } catch {}
        }
        if (allRows.length === 0) {
          try {
            const dt = await api('/api/records?source=EMA%20Shortages&limit=2000');
            if (dt && Array.isArray(dt.rows) && dt.rows.some(r => r.source === 'EMA Shortages')) {
              allRows = dt.rows.filter(r => r.source === 'EMA Shortages');
            }
          } catch {}
        }
        v2EmaRecordsCache = allRows;
      } else {
        const [ov, sm] = await Promise.all([
          api('/api/overview'),
          api('/api/analytics/shortages')
        ]);
        overview = ov;
        summary = sm;
      }
      data = {
        rows: v2EmaRecordsCache,
        total: v2EmaRecordsCache.length,
        page: 1,
        limit: v2EmaRecordsCache.length
      };
    } else if (source === 'cross_fda_ema') {
      // 🌐 Transatlantik FDA ∩ EMA Ortak Kriz (17 Molekül)
      if (!v2CrossRecordsCache || v2CrossRecordsCache.length === 0) {
        const [ov, sm] = await Promise.all([
          api('/api/overview').catch(() => null),
          api('/api/analytics/shortages').catch(() => null)
        ]);
        overview = ov;
        summary = sm;
        let allCross = [];
        try {
          const staticCross = await fetch('fda_ema_matched_shortages.json?v=1.0.28').then(r => r.json());
          if (Array.isArray(staticCross) && staticCross.length > 0) {
            allCross = staticCross;
          }
        } catch (e) {
          console.warn('Cross static fetch failed:', e);
        }
        if (allCross.length === 0) {
          try {
            const apiRes = await api('/api/cross-shortages');
            if (apiRes && Array.isArray(apiRes.rows) && apiRes.rows.length > 0) {
              allCross = apiRes.rows;
            }
          } catch {}
        }
        v2CrossRecordsCache = allCross.map(r => ({
          ...r,
          generic_name: r.molecule_name,
          brand_name: r.brand_names_combined,
          shortage_status: r.cross_risk_label,
          shortage_reason: r.action,
          riskScore: r.cross_risk_score,
          riskTier: r.cross_risk_tier === 'CRITICAL' ? 'critical' : (r.cross_risk_tier === 'HIGH' ? 'high' : 'low'),
          riskTierLabel: r.cross_risk_label,
          isGreen: r.is_green,
          search_text: `${r.molecule_name} ${r.brand_names_combined} ${(r.ema_data?.inns || []).join(' ')} ${(r.fda_data?.generics || []).join(' ')} ${(r.fda_data?.brands || []).join(' ')}`
        }));
      } else {
        const [ov, sm] = await Promise.all([
          api('/api/overview').catch(() => null),
          api('/api/analytics/shortages').catch(() => null)
        ]);
        overview = ov;
        summary = sm;
      }
      let filteredCross = v2CrossRecordsCache;
      if (query) {
        const qLow = query.toLowerCase();
        filteredCross = filteredCross.filter(r => (r.search_text || '').toLowerCase().includes(qLow));
      }
      if (currentShortageV2GreenFilter === 'green_only') {
        filteredCross = filteredCross.filter(r => r.isGreen);
      } else if (currentShortageV2GreenFilter === 'non_green') {
        filteredCross = filteredCross.filter(r => !r.isGreen);
      }
      if (riskFilter === 'high' || riskFilter === 'CRITICAL') {
        filteredCross = filteredCross.filter(r => r.cross_risk_tier === 'CRITICAL');
      } else if (riskFilter === 'med' || riskFilter === 'HIGH') {
        filteredCross = filteredCross.filter(r => r.cross_risk_tier === 'HIGH');
      }
      data = {
        rows: filteredCross,
        total: filteredCross.length,
        page: 1,
        limit: filteredCross.length
      };
    } else {
      const queryParam = query ? `&q=${encodeURIComponent(query)}` : '';
      const sourceParam = source ? `&source=${encodeURIComponent(source)}` : '';
      const statusParam = status ? `&status=${encodeURIComponent(status)}` : '';
      const mfgParam = currentShortageV2Manufacturer ? `&manufacturer=${encodeURIComponent(currentShortageV2Manufacturer)}` : '';
      const reasonParam = reasonFilter ? `&reason=${encodeURIComponent(reasonFilter)}` : '';
      const categoryParam = currentShortageV2Category ? `&category=${encodeURIComponent(currentShortageV2Category)}` : '';
      const availParam = currentShortageV2Availability ? `&availability=${encodeURIComponent(currentShortageV2Availability)}` : '';
      const greenParam = (currentShortageV2GreenFilter === 'green_only' || (currentShortageV2GreenFilter && !['non_green'].includes(currentShortageV2GreenFilter)))
        ? '&green=1'
        : (currentShortageV2GreenFilter === 'non_green' ? '&non_green=1' : '');
      
      let greenSubstanceQuery = '';
      if (currentShortageV2GreenFilter && !['green_only', 'non_green'].includes(currentShortageV2GreenFilter)) {
        if (['import_zero', 'green_active', 'local_prod'].includes(currentShortageV2GreenFilter)) {
          greenSubstanceQuery = getGreenCategoryPatterns(currentShortageV2GreenFilter).join('|');
        } else {
          greenSubstanceQuery = getGreenSubstanceQueryPattern(currentShortageV2GreenFilter);
        }
      }
      const greenSubstanceParam = greenSubstanceQuery ? `&green_substance=${encodeURIComponent(greenSubstanceQuery)}` : '';

      const hasClientFilter = Boolean(
        currentShortageV2GreenFilter ||
        riskFilter ||
        reasonFilter ||
        currentShortageV2Category ||
        currentShortageV2Availability ||
        currentShortageV2Manufacturer ||
        currentShortageV2Limit === 'all'
      );
      const limitNum = hasClientFilter ? 2000 : (Number(currentShortageV2Limit) || 25);
      const reqPage = hasClientFilter ? 1 : pageNo;

      const [ov, sm, dt] = await Promise.all([
        api('/api/overview'),
        api('/api/analytics/shortages'),
        api(`/api/records?page=${reqPage}&limit=${limitNum}${sourceParam}${queryParam}${statusParam}${mfgParam}${reasonParam}${categoryParam}${availParam}${greenParam}${greenSubstanceParam}`)
      ]);
      overview = ov;
      summary = sm;
      data = dt;

      // Smart green fallback: if user searched alprazolam, xanax, rivotril etc. and 0 rows found in source
      if (query && data.rows.length === 0) {
        const qNorm = normalizeMedText(query);
        matchedGreen = turkeyGreenMeds.filter(m => {
          const qLow = query.toLowerCase();
          return m.name.toLowerCase().includes(qLow) || 
                 m.brand.toLowerCase().includes(qLow) ||
                 (m.patterns && m.patterns.some(p => p.includes(qNorm) || qNorm.includes(p)));
        });
        if (matchedGreen.length > 0) {
          const syntheticRows = matchedGreen.map(m => ({
            id: `green-${m.name.toLowerCase()}`,
            source: 'Yeşil Reçete (TR)',
            generic_name: m.name,
            brand_name: m.brand,
            manufacturer: m.manufacturer,
            vendor: m.manufacturer,
            ndc: m.barcode,
            product_ndc: m.barcode,
            package_ndc: m.barcode,
            application_no: m.atc,
            shortage_status: m.fdaShortage.includes('Active') ? 'Current' : (m.origin.includes('İTHAL') && m.localEquivCount === 0 ? 'İthal Bağımlısı' : 'Yerli İmalat'),
            shortage_reason: m.origin.includes('İTHAL') && m.localEquivCount === 0 
              ? 'Tek İthal Tedarikçi Bağımlılığı & Yerli Muadil Yokluğu (SGK Ek-1 Dönemsel İthalat)' 
              : (m.fdaShortage.includes('Active') ? m.fdaReason : (m.fdaReason || 'Kontrole Tabi / Ulusal Kota Takibi')),
            report_year: 2026,
            raw_json: {
              therapeutic_category: 'Psikotrop & Narkotik (Yeşil Reçete)',
              presentation: `${m.brand} (${m.origin}) - SGK: ${m.equivGroup}`,
              availability: m.origin.includes('İTHAL') && m.localEquivCount === 0 ? 'Unavailable / Limited' : (m.fdaShortage.includes('Active') ? 'Limited Availability' : 'Available'),
              update_date: '2026 (TİTCK / SGK Ek-4/A)',
              contact_info: m.manufacturer
            }
          }));
          data.rows = syntheticRows;
          data.total = syntheticRows.length;
        }
      }
    }

    const count = Object.fromEntries(
      overview?.counts
        ? overview.counts.map(x => [x.source, x.count])
        : [
            ['Drug Shortages', v2FdaRecordsCache?.length || 1587],
            ['EMA Shortages', v2EmaRecordsCache?.length || 85],
            ['FDA Drugs', 0],
            ['NDC Products', 0],
            ['NDC Packages', 0],
            ['CMS Medicare Part D', 0],
            ['VA Contracts', 0]
          ]
    );
    const totalAllDrugs = Object.values(count).reduce((a, b) => a + Number(b), 0);
    const enriched = data.rows.map(enrichShortageRecord);

    let filtered = enriched;
    if (query) {
      const qLow = query.toLowerCase();
      filtered = filtered.filter(r => {
        const gn = (r.generic_name || '').toLowerCase();
        const bn = (r.brand_name || '').toLowerCase();
        const mf = (r.manufacturer || r.vendor || '').toLowerCase();
        const nd = (r.ndc || r.product_ndc || r.package_ndc || '').toLowerCase();
        const pr = (r.presentation || '').toLowerCase();
        const tc = (r.therapeuticCategory || '').toLowerCase();
        const sr = (r.shortage_reason || '').toLowerCase();
        const st = (r.search_text || '').toLowerCase();
        const rt = (r.reasonText || '').toLowerCase();
        const gName = (r.greenData?.name || '').toLowerCase();
        const gBrand = (r.greenData?.brand || '').toLowerCase();
        return gn.includes(qLow) || bn.includes(qLow) || mf.includes(qLow) || nd.includes(qLow) ||
               pr.includes(qLow) || tc.includes(qLow) || sr.includes(qLow) || st.includes(qLow) ||
               rt.includes(qLow) || gName.includes(qLow) || gBrand.includes(qLow);
      });
    }
    if (status) {
      const sLow = status.toLowerCase();
      filtered = filtered.filter(r => (r.shortage_status || '').toLowerCase() === sLow);
    }
    if (reasonFilter) {
      if (reasonFilter === 'green_cases' || reasonFilter === 'green_rx') {
        filtered = filtered.filter(r => r.isGreen);
      } else if (reasonFilter === 'no_alt') {
        filtered = filtered.filter(r => (r.raw_json?.availability_of_alternatives || '').toLowerCase() === 'no' || (r.shortage_reason || '').includes('Alternatif: No'));
      } else {
        filtered = filtered.filter(r => {
          if (r.categoryKey === reasonFilter) return true;
          const normFilter = reasonFilter.toLowerCase();
          const normDisplay = (r.shortageReasonDisplay || '').toLowerCase();
          const normReason = (r.shortage_reason || '').toLowerCase();
          const normText = (r.reasonText || '').toLowerCase();
          return normDisplay.includes(normFilter) || normReason.includes(normFilter) || normText.includes(normFilter);
        });
      }
    }
    if (currentShortageV2Category) {
      filtered = filtered.filter(r => (r.therapeuticCategory || '').toLowerCase().includes(currentShortageV2Category.toLowerCase()));
    }
    if (currentShortageV2Availability) {
      filtered = filtered.filter(r => (r.availability || '').toLowerCase().includes(currentShortageV2Availability.toLowerCase()));
    }
    if (currentShortageV2Manufacturer) {
      const normMfg = currentShortageV2Manufacturer.toLowerCase();
      filtered = filtered.filter(r => (r.manufacturer || r.vendor || '').toLowerCase().includes(normMfg));
    }
    if (riskFilter) {
      if (riskFilter === 'high') filtered = filtered.filter(r => r.riskScore >= 60);
      else if (riskFilter === 'med') filtered = filtered.filter(r => r.riskScore >= 40 && r.riskScore < 60);
      else if (riskFilter === 'low') filtered = filtered.filter(r => r.riskScore < 40);
    }
    if (currentShortageV2GreenFilter) {
      if (currentShortageV2GreenFilter === 'green_only') {
        filtered = filtered.filter(r => r.isGreen);
      } else if (currentShortageV2GreenFilter === 'non_green') {
        filtered = filtered.filter(r => !r.isGreen);
      } else if (currentShortageV2GreenFilter === 'import_zero') {
        filtered = filtered.filter(r => r.isGreen && (r.greenData?.origin || '').includes('İTHAL') && r.greenData?.localEquivCount === 0);
      } else if (currentShortageV2GreenFilter === 'green_active') {
        filtered = filtered.filter(r => r.isGreen && (r.greenData?.fdaShortage || '').includes('Active'));
      } else if (currentShortageV2GreenFilter === 'local_prod') {
        filtered = filtered.filter(r => r.isGreen && (r.greenData?.origin || '').includes('İMAL'));
      } else {
        const pats = getGreenSubstancePatterns(currentShortageV2GreenFilter);
        const targetCanon = (greenAliases[currentShortageV2GreenFilter.toUpperCase()] || currentShortageV2GreenFilter).toUpperCase();
        filtered = filtered.filter(r => {
          if (!r.isGreen) return false;
          if (r.greenData) {
            const mName = (r.greenData.name || '').toUpperCase();
            if (mName === targetCanon) return true;
            if (r.greenData.patterns && r.greenData.patterns.some(p => pats.includes(p.toLowerCase()))) return true;
          }
          const rText = `${r.generic_name || ''} ${r.brand_name || ''} ${r.search_text || ''} ${r.presentation || ''}`.toLowerCase();
          return pats.some(p => rText.includes(p.toLowerCase()));
        });
      }
    }

    // Prioritization: Yeşil Reçete active ingredients prioritized at the top, sorted by risk score
    filtered.sort((a, b) => {
      if (source === 'green_cases') {
        return (b.riskScore || 0) - (a.riskScore || 0);
      }
      if (query || reasonFilter === 'green_cases' || reasonFilter === 'green_rx' || currentShortageV2GreenFilter) {
        if (a.isGreen !== b.isGreen) return a.isGreen ? -1 : 1;
      }
      return (b.riskScore || 0) - (a.riskScore || 0);
    });

    // 🎯 FİLTRELENMİŞ KESİN TOPLAM İLAÇ SAYISI:
    const hasAnyClientFilter = Boolean(
      currentShortageV2GreenFilter ||
      riskFilter ||
      reasonFilter ||
      currentShortageV2Category ||
      currentShortageV2Availability ||
      currentShortageV2Manufacturer ||
      currentShortageV2Limit === 'all' ||
      query
    );
    const totalFound = (source === 'Drug Shortages' || source === 'EMA Shortages' || source === 'cross_fda_ema' || source === 'green_cases' || hasAnyClientFilter)
      ? filtered.length
      : (data.total || filtered.length);
    data.total = totalFound;

    // CSV dışa aktarımı için filtrelenmiş kayıtların tamamı (sayfalanmamış liste) saklanır
    window.currentFilteredShortageRows = filtered;

    // Sayfalama (Pagination) hesaplaması:
    const pageSize = currentShortageV2Limit === 'all' ? Math.max(totalFound, 1) : (Number(currentShortageV2Limit) || 25);
    const totalPages = Math.max(1, Math.ceil(totalFound / pageSize));
    let currentPage = Math.min(Math.max(1, pageNo), totalPages);
    currentShortageV2Page = currentPage;
    data.page = currentPage;
    data.limit = pageSize;

    const startIdx = (currentPage - 1) * pageSize;
    const paginatedRows = (source === 'Drug Shortages' || source === 'EMA Shortages' || source === 'cross_fda_ema' || source === 'green_cases' || hasAnyClientFilter)
      ? filtered.slice(startIdx, startIdx + pageSize)
      : filtered;

    const activeFilters = [];
    if (query) {
      activeFilters.push({
        label: 'Arama Sözcüğü',
        value: `"${query}"`,
        icon: '🔎',
        style: 'background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe;',
        onRemove: `clearGlobalSearch()`
      });
    }
    if (currentShortageV2GreenFilter) {
      activeFilters.push({
        label: 'Yeşil Reçete',
        value: getGreenFilterLabel(currentShortageV2GreenFilter),
        icon: '🟢',
        style: 'background:#ecfdf5; color:#047857; border:1px solid #a7f3d0;',
        onRemove: `setShortageV2GreenFilter('')`
      });
    }
    if (source && source !== 'Drug Shortages') {
      activeFilters.push({
        label: 'Veri Kaynağı',
        value: source === 'green_cases' ? `Türkiye Yeşil Molekül Portföyü (${turkeyGreenMeds.length})` : (sourceNames[source] || source),
        icon: '🏛️',
        style: 'background:#f8fafc; color:#334155; border:1px solid #cbd5e1;',
        onRemove: `setShortageV2Source('Drug Shortages')`
      });
    }
    if (status) {
      activeFilters.push({
        label: 'FDA Kriz Durumu',
        value: status,
        icon: '⚡',
        style: 'background:#fff1f2; color:#be123c; border:1px solid #fda4af;',
        onRemove: `setShortageV2Status('')`
      });
    }
    if (currentShortageV2Manufacturer) {
      activeFilters.push({
        label: 'Üretici Firma',
        value: currentShortageV2Manufacturer,
        icon: '🏭',
        style: 'background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd;',
        onRemove: `setShortageV2Manufacturer('')`
      });
    }
    if (currentShortageV2Category) {
      activeFilters.push({
        label: 'Terapötik Kategori',
        value: currentShortageV2Category,
        icon: '📑',
        style: 'background:#f5f3ff; color:#6d28d9; border:1px solid #ddd6fe;',
        onRemove: `setShortageV2Category('')`
      });
    }
    if (currentShortageV2Availability) {
      activeFilters.push({
        label: 'Stok Durumu',
        value: currentShortageV2Availability,
        icon: '📦',
        style: 'background:#f0fdf4; color:#15803d; border:1px solid #bbf7d0;',
        onRemove: `setShortageV2Availability('')`
      });
    }
    if (reasonFilter) {
      activeFilters.push({
        label: 'Sıkıntı Nedeni',
        value: reasonFilter,
        icon: '📋',
        style: 'background:#fffbeb; color:#b45309; border:1px solid #fde68a;',
        onRemove: `setShortageV2Reason('')`
      });
    }
    if (riskFilter) {
      const riskLabels = { high: 'Yüksek (Risk ≥ 60)', med: 'Orta (Risk 40–59,9)', low: 'Düşük (Risk < 40)' };
      activeFilters.push({
        label: 'Risk Seviyesi',
        value: riskLabels[riskFilter] || riskFilter,
        icon: '⚠️',
        style: 'background:#fef2f2; color:#b91c1c; border:1px solid #fecaca;',
        onRemove: `setShortageV2Risk('')`
      });
    }

    // Master yeşil reçete paneli FDA'nin işaretli 400 kayıtlık veri kümesini kullanır.
    const greenPortfolioRecords = getV2Green400Records();
    const greenPortfolioCount = greenPortfolioRecords.length || 400;
    const greenImportZeroCount = greenPortfolioRecords.filter(r =>
      (r.greenData?.origin || '').includes('İTHAL') && r.greenData?.localEquivCount === 0 ||
      String(r.shortage_reason || '').includes('Tek İthal Bağımlılığı') || /unavailable/i.test(r.availability || '')
    ).length;
    const greenActiveCount = greenPortfolioRecords.filter(r => String(r.shortage_status || '').toLowerCase() === 'current').length;
    const greenOtherCount = greenPortfolioRecords.filter(r => String(r.shortage_status || '').toLowerCase() !== 'current').length;

    // Anlık filtrelenmiş analitik metrikler
    const filteredCriticalCount = filtered.filter(r => r.riskScore >= 60).length;
    const filteredCurrentCrisisCount = filtered.filter(r => (r.shortage_status || '').toLowerCase() === 'current').length;
    const filteredGreenCount = filtered.filter(r => r.isGreen).length;
    const filteredZeroEquivCount = filtered.filter(r => r.isGreen && (r.greenData?.localEquivCount === 0 || (r.shortage_status || '').includes('0 Muadil'))).length;

    const currentCount = Number(overview?.currentShortages || (v2FdaRecordsCache ? v2FdaRecordsCache.filter(r => (r.shortage_status || '').toLowerCase() === 'current').length : 1141));
    const totalShortages = Number(count['Drug Shortages'] || (v2FdaRecordsCache?.length || 1587));
    const discontinuedCount = Number(summary?.status?.find(s => s.label === 'To Be Discontinued')?.value || (v2FdaRecordsCache ? v2FdaRecordsCache.filter(r => (r.shortage_status || '').toLowerCase().includes('discontinued')).length : 427));
    const resolvedCount = Number(summary?.status?.find(s => s.label === 'Resolved')?.value || (v2FdaRecordsCache ? v2FdaRecordsCache.filter(r => (r.shortage_status || '').toLowerCase() === 'resolved').length : 19));
    const totalCompanies = Number(summary?.totalCompanies || 142);
    const isFdaSource = source === 'Drug Shortages';
    const isEmaSource = source === 'EMA Shortages';
    const isCrossSource = source === 'cross_fda_ema';

    const filteredOngoingEma = filtered.filter(r => (r.shortage_status || '').toLowerCase().includes('ongoing')).length;
    const filteredResolvedEma = filtered.filter(r => (r.shortage_status || '').toLowerCase().includes('resolved')).length;
    const filteredDiscontinuedEma = filtered.filter(r => (r.shortage_status || '').toLowerCase().includes('discontinued')).length;
    const filteredNoAltEma = filtered.filter(r => (r.raw_json?.availability_of_alternatives || '').toLowerCase() === 'no').length;

    page.innerHTML = header('Tedarik Sıkıntısı Analizi', headerSub) + guide + `
      <!-- 🔍 FİLTRELEME VE TOTAL BULUNAN İLAÇ SONUÇLARI BİLGİ KARTI (BAŞTA GÖSTERİM) -->
      <div class="glass panel v2-results-summary-card" style="display:none;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px;">
          <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap;">
            <div style="width:48px; height:48px; border-radius:14px; background:linear-gradient(135deg, #0284c7, #0369a1); color:#fff; display:flex; align-items:center; justify-content:center; font-size:24px; box-shadow:0 4px 12px rgba(2,132,199,0.28);">
              🔍
            </div>
            <div>
              <div style="font-size:11.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.6px; color:#0369a1; display:flex; align-items:center; gap:6px;">
                <span>Tedarik Kriz Karar Destek Süzgeci</span>
                <span class="badge" style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; font-size:10px; padding:1px 8px; font-weight:700;">Canlı Senkronize</span>
              </div>
              <h3 style="margin:4px 0 0; font-size:21px; font-family:Outfit; color:#0f172a; font-weight:800;">
                Filtreleme sonucunda toplam <span style="color:#0284c7; font-size:26px; font-weight:800; background:#fff; padding:2px 14px; border-radius:10px; border:2px solid #38bdf8; box-shadow:0 2px 8px rgba(2,132,199,0.14); display:inline-block;">${totalFound.toLocaleString('tr-TR')}</span> ${isCrossSource ? 'ortak molekül' : 'ilaç'} bulundu.
              </h3>
              <div style="font-size:12.5px; color:#475569; margin-top:5px; font-weight:500;">
                ${isCrossSource
                  ? (activeFilters.length > 0 
                      ? 'FDA ve EMA veritabanlarında ortak krizdeki 17 temel molekül içinden seçili kriterlere uyan kayıtlar listeleniyor.' 
                      : 'ABD FDA ve AB EMA resmi kriz veri tabanlarında ortak krizdeki 17 temel molekül tek kalemde birleşik olarak listeleniyor.')
                  : (isFdaSource 
                  ? (activeFilters.length > 0 
                      ? `1.587 FDA kriz kaydı içinden seçili kriterlere uyan kayıtlar listeleniyor.` 
                      : 'FDA Drug Shortages veri tabanındaki 1.587 kriz kaydının tamamı eksiksiz listeleniyor.')
                  : (isEmaSource
                      ? (activeFilters.length > 0 
                          ? `85 EMA Avrupa Birliği kriz kaydı içinden seçili kriterlere uyan kayıtlar listeleniyor.` 
                          : 'Avrupa İlaç Ajansı (EMA) resmi ilaç tedarik sıkıntısı portalındaki 85 kriz kaydının tamamı eksiksiz listeleniyor.')
                      : (source === 'green_cases' ? `Türkiye ${turkeyGreenMeds.length} ulusal yeşil reçete molekülü listeleniyor.` : `${sourceNames[source] || source || 'Birleşik Katalog'} kayıtları listeleniyor.`)))}
              </div>
            </div>
          </div>

          <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
            <div style="text-align:right;">
              <div style="font-size:11px; color:#64748b; font-weight:600;">Görüntülenen İlaçlar</div>
              <div style="font-size:14px; font-weight:800; color:#0f172a;">
                ${totalFound === 0 ? '0' : `${((currentPage - 1) * pageSize) + 1}–${Math.min(currentPage * pageSize, totalFound)}`} / ${totalFound.toLocaleString('tr-TR')}
              </div>
            </div>
            ${activeFilters.length > 0 ? `
              <button class="button secondary" onclick="resetAllShortageV2Filters()" style="padding:7px 16px; font-size:11.5px; color:#be123c; border-color:#fecdd3; display:inline-flex; align-items:center; gap:6px; font-weight:700;" title="Tüm filtreleri temizleyip varsayılan görünüme dön">
                ✕ Filtreleri Sıfırla (${activeFilters.length})
              </button>
            ` : ''}
          </div>
        </div>

        <!-- Anlık Analitik Metrik Hapları -->
        <div class="v2-metric-pills-row">
          <span class="v2-metric-pill pill-total" title="Toplam filtrelenen ilaç sayısı">
            📊 <b>${totalFound.toLocaleString('tr-TR')}</b> ${isCrossSource ? 'Ortak Molekül Grubu' : 'Toplam İlaç'}
          </span>
          ${isCrossSource ? `
            <span class="v2-metric-pill pill-critical" onclick="setShortageV2Risk('CRITICAL')" title="Tıkla: Hem FDA hem EMA'da çift taraflı aktif krizdeki molekülleri listele">
              🚨 <b>${filtered.filter(r => r.cross_risk_tier === 'CRITICAL').length}</b> Çift Taraflı Aktif Kriz (Risk 95)
            </span>
            <span class="v2-metric-pill pill-zero" onclick="setShortageV2Risk('HIGH')" title="Tıkla: Kısmi aktif krizdeki molekülleri listele">
              ⚡ <b>${filtered.filter(r => r.cross_risk_tier === 'HIGH').length}</b> Kısmi Aktif Kriz (Risk 80-85)
            </span>
            <span class="v2-metric-pill pill-resolved" onclick="setShortageV2Risk('RESOLVED')" title="Tıkla: Çözülen veya stabil krizleri listele" style="background:#f0fdf4; color:#16a34a; border-color:#bbf7d0;">
              🟢 <b>${filtered.filter(r => r.cross_risk_tier === 'RESOLVED').length}</b> Çözülen / Stabil (Risk 60)
            </span>
            <span class="v2-metric-pill pill-green" onclick="setShortageV2GreenFilter('green_only')" title="Tıkla: Ortak krizdeki yeşil reçeteli molekülleri listele">
              🧪 <b>${filtered.filter(r => r.is_green || r.isGreen).length}</b> Yeşil Reçeteli (ADHD, Midazolam)
            </span>
          ` : (isEmaSource ? `
            <span class="v2-metric-pill pill-critical" onclick="setShortageV2Status('Shortage ongoing')" title="Tıkla: Sadece Devam Eden Krizleri listele">
              🔴 <b>${filteredOngoingEma.toLocaleString('tr-TR')}</b> Devam Eden Kriz
            </span>
            <span class="v2-metric-pill pill-zero" onclick="setShortageV2Reason('no_alt')" title="Tıkla: Alternatifi Olmayan (Kritik Monopol) krizleri listele">
              ⚠ <b>${filteredNoAltEma.toLocaleString('tr-TR')}</b> Alternatif Yok (Monopol)
            </span>
            <span class="v2-metric-pill pill-resolved" onclick="setShortageV2Status('Shortage resolved')" title="Tıkla: Çözülen krizleri listele" style="background:#f0fdf4; color:#16a34a; border-color:#bbf7d0;">
              🟢 <b>${filteredResolvedEma.toLocaleString('tr-TR')}</b> Çözüldü
            </span>
            <span class="v2-metric-pill pill-green" onclick="setShortageV2GreenFilter('green_only')" title="Tıkla: Kontrole tabi / yeşil reçeteli ilaçları listele">
              🧪 <b>${filteredGreenCount.toLocaleString('tr-TR')}</b> Yeşil Reçeteli (${filteredGreenCount})
            </span>
          ` : `
            <span class="v2-metric-pill pill-critical" onclick="setShortageV2Risk('high')" title="Tıkla: Sadece Yüksek Riskli (Risk ≥ 60) ilaçları listele">
              🚨 <b>${filteredCriticalCount.toLocaleString('tr-TR')}</b> Yüksek Kırılganlık (Risk ≥ 60)
            </span>
            <span class="v2-metric-pill pill-active" onclick="setShortageV2Status('Current')" title="Tıkla: Devam eden aktif FDA krizlerini listele">
              ⚡ <b>${filteredCurrentCrisisCount.toLocaleString('tr-TR')}</b> Aktif Kriz (Devam Eden)
            </span>
            <span class="v2-metric-pill pill-green" onclick="setShortageV2GreenFilter('green_only')" title="Tıkla: Yeşil reçeteli kontrole tabi ilaçları listele">
              🟢 <b>${filteredGreenCount.toLocaleString('tr-TR')}</b> Kontrole Tabi (Yeşil Reçete)
            </span>
            ${filteredZeroEquivCount > 0 ? `
              <span class="v2-metric-pill pill-zero" onclick="setShortageV2GreenFilter('import_zero')" title="Tıkla: 0 yerli muadilli monopol ithal ilaçları listele">
                ⚠ <b>${filteredZeroEquivCount.toLocaleString('tr-TR')}</b> 0 Yerli Muadil (Monopol)
              </span>
            ` : ''}
          `)}
        </div>

        <!-- Dahil Edilen Filtrelerin Ayrıntılı Listesi -->
        <div style="margin-top:14px; padding-top:12px; border-top:1px solid rgba(2, 132, 199, 0.15); display:flex; align-items:center; flex-wrap:wrap; gap:8px;">
          <span style="font-size:12px; font-weight:700; color:#334155; display:inline-flex; align-items:center; gap:4px;">
            <span>🎯 Dahil Edilen Filtreler (${activeFilters.length}):</span>
          </span>
          ${activeFilters.length === 0 ? `
            <span style="font-size:12px; color:#64748b; font-style:italic;">Filtre uygulanmadı — Seçili kaynak (${isFdaSource ? 'FDA Drug Shortages' : (source || 'Birleşik Katalog')}) kapsamındaki tüm 1.587 kayıt eksiksiz listeleniyor.</span>
          ` : activeFilters.map(f => `
            <span class="v2-active-filter-tag">
              ${f.icon} <b>${f.label}:</b> <span>${esc(f.value)}</span>
              <span class="v2-filter-remove-btn" onclick="${f.onRemove}" title="${f.label} filtresini kaldır">✕</span>
            </span>
          `).join('')}
        </div>
      </div>

      <!-- 🟢 TÜM YEŞİL REÇETELİLER MASTER FİLTRE & BİLGİ BANDI -->
      <div class="glass panel green-master-banner">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px;">
          <div style="flex:1; min-width:290px;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span style="font-size:22px;">🟢</span>
              <h2 style="margin:0; font-size:16px; font-family:Outfit; color:#065f46; font-weight:800;">
                Resmi Yeşil Reçete & DEA Kontrollü İlaçlar İzleme Sistemi (${greenPortfolioCount} İlaç)
              </h2>
              <span class="badge" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-size:11px; font-weight:700;">
                DEA Schedule II-V & TİTCK Ek-4/A
              </span>
            </div>
            <div style="font-size:12.5px; color:#334155; margin-top:6px; line-height:1.5;">
              Kritik merkezi sinir sistemi, anestezi ve psikotrop molekülleri (Fentanyl, Morphine, Oxycodone, Ketamine, Xanax, Contramal, Lyrica, Ritalin vb.) ile İsviçre kontrol listesi benzodiazepinleri ve müstahzarları tek merkezden izlenmektedir.
            </div>
          </div>
          <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
            <button class="button" onclick="toggleShortageV2GreenOnly()" style="background:${currentShortageV2GreenFilter === 'green_only' ? '#047857' : '#059669'}; border-color:#047857; color:#fff; font-weight:700; padding:10px 20px; font-size:12.5px; display:inline-flex; align-items:center; gap:8px; box-shadow:0 3px 10px rgba(16,185,129,0.35); border-radius:10px; cursor:pointer;" title="Tıkla: Tüm yeşil reçeteli ilaçları ve kombinasyonları filtrele">
              ${currentShortageV2GreenFilter === 'green_only' ? '✓ TÜM YEŞİL REÇETELİLER SEÇİLİ (Filtreyi Kaldır)' : '🟢 TÜM YEŞİL REÇETELİLERİ FİLTRELE (Tek Tıkla Süz) →'}
            </button>
            ${currentShortageV2GreenFilter ? `
              <button class="button secondary" onclick="setShortageV2GreenFilter('')" style="padding:9px 14px; font-size:12px; color:#e11d48; border-color:#fecdd3; font-weight:700;">
                ✕ Yeşil Filtreyi Sıfırla
              </button>
            ` : ''}
          </div>
        </div>

        <!-- 3 Hızlı Yeşil Reçete Kategori Kartı -->
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap:10px; margin-top:14px;">
          <div class="green-stat-card ${currentShortageV2GreenFilter === 'import_zero' ? 'active' : ''}" style="border-left:4px solid #e11d48;" onclick="setShortageV2GreenFilter('import_zero')" title="Tıkla: İthal bağımlısı (0 muadil) yeşil reçeteleri filtrele">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:11.5px; font-weight:700; color:#991b1b;">🔴 İthal Bağımlısı (0 Muadil)</span>
              <span class="badge" style="background:#fee2e2; color:#991b1b; font-size:10px; font-weight:800;">Yüksek Kırılganlık</span>
            </div>
            <div style="font-size:20px; font-weight:800; color:#0f172a; margin-top:4px;">${greenImportZeroCount} İlaç</div>
            <div style="font-size:11px; color:#64748b; margin-top:3px; line-height:1.35;">Alprazolam (Xanax), Klonazepam, Tianeptin vb.</div>
          </div>
          <div class="green-stat-card ${currentShortageV2GreenFilter === 'green_active' ? 'active' : ''}" style="border-left:4px solid #f59e0b;" onclick="setShortageV2GreenFilter('green_active')" title="Tıkla: Aktif FDA krizindeki yeşil reçeteleri filtrele">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:11.5px; font-weight:700; color:#b45309;">⚡ Aktif Küresel Kriz (FDA)</span>
              <span class="badge" style="background:#fef3c7; color:#b45309; font-size:10px; font-weight:800;">Küresel Darboğaz</span>
            </div>
            <div style="font-size:20px; font-weight:800; color:#0f172a; margin-top:4px;">${greenActiveCount} İlaç</div>
            <div style="font-size:11px; color:#64748b; margin-top:3px; line-height:1.35;">Lorazepam (Ativan), Midazolam, Fentanyl vb.</div>
          </div>
          <div class="green-stat-card ${currentShortageV2GreenFilter === 'local_prod' ? 'active' : ''}" style="border-left:4px solid #10b981;" onclick="setShortageV2GreenFilter('local_prod')" title="Tıkla: Yerli imalat güvencesindeki yeşil reçeteleri filtrele">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:11.5px; font-weight:700; color:#047857;">🟢 Diğer Yeşil Reçete Kayıtları</span>
              <span class="badge" style="background:#d1fae5; color:#047857; font-size:10px; font-weight:800;">Aktif Olmayan</span>
            </div>
            <div style="font-size:20px; font-weight:800; color:#0f172a; margin-top:4px;">${greenOtherCount} İlaç</div>
            <div style="font-size:11px; color:#64748b; margin-top:3px; line-height:1.35;">Aktif FDA krizi dışındaki yeşil reçete kayıtları.</div>
          </div>
        </div>
      </div>

      <!-- FDA Resmi Veri Portalı Senkronizasyon Kartı -->
      <div class="glass panel fda-sync-banner">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div>
            <div style="display:flex; align-items:center; gap:8px;">
              <span style="font-size:18px;">🏛️</span>
              <h2 style="margin:0; font-size:15px; font-family:Outfit; color:#0f172a; font-weight:700;">ABD FDA Resmi Drug Shortages Portalı Veri Tabanı</h2>
              <span class="badge" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-size:11px; font-weight:700;">✓ Tüm 1.587 Kriz Kaydı Entegre</span>
            </div>
            <div style="font-size:12px; color:#475569; margin-top:4px; line-height:1.4;">
              FDA'nın resmi veri tabanındaki (${totalShortages.toLocaleString('tr-TR')} kriz kaydı) tüm Terapötik Sınıflar, Dozaj/Sunum Formları, Stok Durumu ve İletişim verileriyle bu ekrana tam entegre olarak listelenmektedir.
            </div>
          </div>
          <a href="https://www.accessdata.fda.gov/scripts/drugshortages/" target="_blank" rel="noopener noreferrer" class="button" style="padding:8px 16px; font-size:11.5px; text-decoration:none; display:inline-flex; align-items:center; gap:6px; font-weight:700;">
            FDA Resmi Portalı ↗
          </a>
        </div>
      </div>

      <section class="grid stats" style="grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));">
        <article class="glass stat" onclick="setShortageV2Status('')" style="cursor:pointer;" title="Tüm FDA Kriz Kayıtlarını Göster">
          <span class="stat-label">FDA Kriz Veri Tabanı</span>
          <strong>${totalShortages.toLocaleString('tr-TR')}</strong>
          <small>FDA Drug Shortages (Tüm Kayıtlar)</small>
          <span class="trend red">⚡</span>
        </article>
        <article class="glass stat" onclick="setShortageV2Status('Current')" style="cursor:pointer;" title="Sadece Aktif/Güncel Krizleri Filtrele">
          <span class="stat-label">Aktif FDA Tedarik Krizi</span>
          <strong style="color:#b91c1c;">${currentCount.toLocaleString('tr-TR')}</strong>
          <small>Devam eden küresel krizler</small>
          <span class="trend red">⚠</span>
        </article>
        <article class="glass stat" onclick="setShortageV2Status('To Be Discontinued')" style="cursor:pointer;" title="Üretimi Sonlandırılan İlaçları Filtrele">
          <span class="stat-label">Üretimi Sonlandırılıyor</span>
          <strong style="color:#d97706;">${discontinuedCount.toLocaleString('tr-TR')}</strong>
          <small>Piyasadan çekilme / terk</small>
          <span class="trend" style="background:#fef3c7; color:#b45309;">🛑</span>
        </article>
        <article class="glass stat" onclick="setShortageV2Status('Resolved')" style="cursor:pointer;" title="Çözülen Kriz Kayıtlarını Filtrele">
          <span class="stat-label">Çözülen Krizler</span>
          <strong style="color:#047857;">${resolvedCount.toLocaleString('tr-TR')}</strong>
          <small>Tedariki yeniden sağlananlar</small>
          <span class="trend" style="background:#ecfdf5; color:#047857;">✓</span>
        </article>
        <article class="glass stat">
          <span class="stat-label">Krizdeki Üretici Firmalar</span>
          <strong>${totalCompanies.toLocaleString('tr-TR')}</strong>
          <small>Etkilenen ilaç üreticisi</small>
          <span class="trend">🏭</span>
        </article>
        <article class="glass stat" onclick="setShortageV2Source('')" style="cursor:pointer;" title="Birleşik Kataloğu Aç">
          <span class="stat-label">Katalogdaki Tüm İlaçlar</span>
          <strong>${totalAllDrugs.toLocaleString('tr-TR')}</strong>
          <small>6 Veri Kaynağı (Birleşik Katalog)</small>
          <span class="trend">🌐</span>
        </article>
      </section>

      <section class="grid main-grid">
        <article class="glass panel" style="display:none;">
          <div class="panel-head">
            <h2>Öne Çıkan Sıkıntı Nedenleri & FDA Sonuçları</h2>
            <span class="source-tag">FDA Kriz Kayıtları (${summary.reasons.length} Kök Neden)</span>
          </div>
          ${chart(summary.reasons)}

          <div style="margin-top:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <span style="font-size:12.5px; font-weight:700; color:var(--ink); font-family:Outfit;">
                📋 FDA Veri Tabanı Kriz Nedenleri Sonuç Dağılımı (Filtrelemek İçin Tıklayın)
              </span>
              ${reasonFilter ? `
                <button class="button secondary" onclick="setShortageV2Reason('')" style="padding:3px 10px; font-size:11px; color:#e11d48; border-color:#fecdd3; font-weight:700;">
                  ✕ Filtreyi Temizle
                </button>
              ` : ''}
            </div>

            <div class="reason-results-list">
              ${(() => {
                const totalReasonsSum = summary.reasons.reduce((acc, curr) => acc + Number(curr.value || 0), 0) || 1;
                return summary.reasons.map(r => {
                  const isSelected = reasonFilter === r.label;
                  const desc = getFdaReasonTr(r.label);
                  const pct = Math.round((Number(r.value) / totalReasonsSum) * 100);
                  return `
                    <div class="reason-result-item ${isSelected ? 'active' : ''}" onclick="setShortageV2Reason('${esc(r.label)}')" title="Tıkla: Bu nedene ait ilaçları listele">
                      <div class="reason-result-info">
                        <div class="reason-result-title">
                          <span class="reason-tr">${esc(desc)}</span>
                          <span class="reason-en">FDA: ${esc(r.label)}</span>
                        </div>
                      </div>
                      <div class="reason-result-stats">
                        <span class="reason-count">${Number(r.value).toLocaleString('tr-TR')} kayıt</span>
                        <span class="reason-pct">%${pct}</span>
                        <span class="reason-badge-btn">${isSelected ? '✓ Seçili' : 'Filtrele →'}</span>
                      </div>
                    </div>
                  `;
                }).join('');
              })()}
            </div>
          </div>

          <!-- 🇹🇷 Türkiye Yeşil Reçete & Ulusal Tedarik Kriz Dağılımı Paneli -->
          <div style="margin-top:16px; padding:16px; border-radius:14px; background:linear-gradient(135deg, rgba(16, 185, 129, 0.08), rgba(2, 132, 199, 0.08)); border:1px solid rgba(16, 185, 129, 0.25);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
              <div style="display:flex; align-items:center; gap:8px;">
                <span style="font-size:18px;">🇹🇷</span>
                <b style="font-size:13.5px; color:#065f46; font-family:Outfit;">Yeşil Reçeteli İlaç & Tedarik Kriz Dağılımı (${greenPortfolioCount} İlaç)</b>
              </div>
              <button class="button" style="padding:5px 14px; font-size:11.5px; font-weight:700;" onclick="setShortageV2GreenFilter('green_only')">
                🟢 ${greenPortfolioCount} Yeşil Reçeteli İlacı Listele →
              </button>
            </div>
            <div style="font-size:12px; color:#334155; margin-bottom:12px; line-height:1.45;">
              FDA'nin <b>400 yeşil reçeteli ilaç kaydı</b> üzerinden; ithal bağımlılığı, aktif kriz ve aktif olmayan kayıtlar aynı veri kümesinden hesaplanır.
            </div>
            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap:10px;">
              <div class="green-stat-card ${currentShortageV2GreenFilter === 'import_zero' ? 'active' : ''}" style="border-left:4px solid #e11d48;" onclick="setShortageV2GreenFilter('import_zero')" title="Tıkla: İthal bağımlısı (0 muadil) yeşil reçeteleri filtrele">
                <div style="font-size:11.5px; font-weight:700; color:#991b1b;">🔴 İthal Bağımlısı (0 Muadil)</div>
                <div style="font-size:20px; font-weight:800; color:#0f172a; margin-top:2px;">${greenImportZeroCount} İlaç</div>
                <div style="font-size:11px; color:#64748b; margin-top:2px;">Alprazolam (Xanax), Klonazepam, Tianeptin, vb.</div>
              </div>
              <div class="green-stat-card ${currentShortageV2GreenFilter === 'green_active' ? 'active' : ''}" style="border-left:4px solid #f59e0b;" onclick="setShortageV2GreenFilter('green_active')" title="Tıkla: Aktif FDA krizindeki yeşil reçeteleri filtrele">
                <div style="font-size:11.5px; font-weight:700; color:#b45309;">⚡ Aktif Küresel Kriz (FDA)</div>
                <div style="font-size:20px; font-weight:800; color:#0f172a; margin-top:2px;">${greenActiveCount} İlaç</div>
                <div style="font-size:11px; color:#64748b; margin-top:2px;">Klonazepam (Rivotril), Lorazepam (Ativan), Midazolam, vb.</div>
              </div>
              <div class="green-stat-card" style="border-left:4px solid #10b981;" title="400 kayıtlık veri kümesindeki aktif olmayan yeşil reçete kayıtları">
                <div style="font-size:11.5px; font-weight:700; color:#047857;">🟢 Diğer Yeşil Reçete Kayıtları</div>
                <div style="font-size:20px; font-weight:800; color:#0f172a; margin-top:2px;">${greenOtherCount} İlaç</div>
                <div style="font-size:11px; color:#64748b; margin-top:2px;">Aktif FDA krizi dışındaki yeşil reçete kayıtları.</div>
              </div>
            </div>
          </div>

          <div class="notice" style="margin-top:14px; font-size:12px; line-height:1.45;">
            💡 <b>Kök Neden Analizi & Karar Desteği:</b> Yukarıdaki neden sonuçlarından herhangi birine tıklayarak tablodaki ilaçları doğrudan o kök nedene göre filtreleyebilir; ilgili endüstri mühendisliği aksiyonunu (ikincil API, ROP tamponu, dinamik tayınlama) denetleyebilirsiniz.
          </div>
        </article>

        <article class="glass panel" style="display:none;">
          <div class="panel-head">
            <h2>FDA Kriz Durumu Dağılımı</h2>
            <span class="source-tag">Eski Sistem Durum Analizi (${summary.status.length} Sınıf)</span>
          </div>
          ${chart(summary.status.map(s => ({
            label: s.label === 'Current' ? 'Güncel (1.141)' : (s.label === 'To Be Discontinued' ? 'Sonlandırılıyor (427)' : (s.label === 'Resolved' ? 'Çözüldü (19)' : s.label)),
            value: s.value
          })))}

          <div class="status-stat-grid" style="margin-top:12px;">
            <div class="status-stat-item ${status === 'Current' ? 'active' : ''}" onclick="setShortageV2Status('Current')">
              <div style="font-size:11.5px; font-weight:700; color:#b91c1c;">● Güncel (Aktif Kriz)</div>
              <div style="font-size:17px; font-weight:800; color:#0f172a; margin-top:2px;">${currentCount.toLocaleString('tr-TR')}</div>
              <small style="color:var(--muted); font-size:10.5px;">Kriz süreci devam ediyor</small>
            </div>
            <div class="status-stat-item ${status === 'To Be Discontinued' ? 'active' : ''}" onclick="setShortageV2Status('To Be Discontinued')">
              <div style="font-size:11.5px; font-weight:700; color:#d97706;">● Sonlandırılıyor</div>
              <div style="font-size:17px; font-weight:800; color:#0f172a; margin-top:2px;">${discontinuedCount.toLocaleString('tr-TR')}</div>
              <small style="color:var(--muted); font-size:10.5px;">Üretici piyasadan çekiliyor</small>
            </div>
            <div class="status-stat-item ${status === 'Resolved' ? 'active' : ''}" onclick="setShortageV2Status('Resolved')">
              <div style="font-size:11.5px; font-weight:700; color:#047857;">● Çözüldü</div>
              <div style="font-size:17px; font-weight:800; color:#0f172a; margin-top:2px;">${resolvedCount.toLocaleString('tr-TR')}</div>
              <small style="color:var(--muted); font-size:10.5px;">Stok dengesi sağlandı</small>
            </div>
          </div>

          <!-- 🏭 En Çok Tedarik Sıkıntısı Bildirilen Üretici Firmalar -->
          <div class="top-companies-container" style="margin-top:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <span style="font-size:12.5px; font-weight:700; color:var(--ink); font-family:Outfit;">
                🏭 En Çok Kriz Bildiren Üreticiler (Filtrelemek İçin Tıklayın)
              </span>
              ${currentShortageV2Manufacturer ? `
                <button class="button secondary" onclick="setShortageV2Manufacturer('')" style="padding:2px 8px; font-size:11px; color:#e11d48; font-weight:700;">✕ Sıfırla</button>
              ` : ''}
            </div>
            <div style="font-size:11.5px; color:var(--muted); margin-bottom:8px;">
              FDA kriz veri tabanında en yoğun bildirim yapan ilk 10 uluslararası ilaç firması:
            </div>
            <div class="top-companies-grid">
              ${(summary.topCompanies && summary.topCompanies.length ? summary.topCompanies : [
                { label: 'Pfizer Inc.', value: 104 },
                { label: 'Teva Pharmaceuticals USA, Inc.', value: 76 },
                { label: 'Hikma Pharmaceuticals USA Inc.', value: 68 },
                { label: 'Fresenius Kabi USA, LLC', value: 64 },
                { label: 'Hospira, Inc.', value: 48 },
                { label: 'Sandoz Inc.', value: 42 },
                { label: 'Aurobindo Pharma USA', value: 39 },
                { label: 'Amneal Pharmaceuticals', value: 33 },
                { label: 'Mylan Pharmaceuticals Inc.', value: 29 },
                { label: 'Sun Pharmaceutical Industries', value: 24 }
              ]).map(c => {
                const isSelected = currentShortageV2Manufacturer && c.label.toLowerCase().includes(currentShortageV2Manufacturer.toLowerCase());
                return `
                  <button class="company-pill-btn ${isSelected ? 'active' : ''}" onclick="setShortageV2Manufacturer('${esc(c.label)}')" title="Tıkla: ${esc(c.label)} krizlerini listele">
                    <span>${esc(c.label)}</span>
                    <b>${Number(c.value).toLocaleString('tr-TR')}</b>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <!-- 📊 Endüstri Mühendisliği Karar Destek & Müdahale Matrisi (IE Matrix) -->
          <div style="margin-top:18px;">
            <div class="panel-head" style="margin-bottom:6px;">
              <h2>Endüstri Mühendisliği Müdahale Matrisi</h2>
              <span class="source-tag">Karar Destek Çerçevesi</span>
            </div>
            <div style="font-size:11.5px; color:var(--muted); margin-bottom:10px;">
              Krizin kök nedenine göre uygulanan stok optimizasyonu, tampon süresi ve operasyonel mühendislik kararları (Filtrelemek için karta tıklayın):
            </div>
            <div class="ie-matrix-grid">
              <div class="ie-matrix-card ${reasonFilter === 'api' ? 'active' : ''}" onclick="setShortageV2Reason('api')" title="Tıkla: Hammadde/API sıkıntısı olan ilaçları filtrele">
                <div class="ie-card-head">
                  <b>🚨 Hammadde / API Darboğazı</b>
                  <span class="badge" style="background:#fee2e2; color:#991b1b; font-size:9.5px; font-weight:800;">Tedarik Riski</span>
                </div>
                <div class="ie-card-formula">Emniyet Stoğu: SS = Z · σ_L · D (Z=2.33, %99 Servis Düzeyi)</div>
                <div class="ie-card-desc">İkincil API üreticisi akreditasyonu hızlandırılır; emniyet stoğu ve sipariş partisi azamiye çıkarılır.</div>
                <div class="ie-card-action">⚡ Dual-Sourcing & İkincil Kaynak Akreditasyonu →</div>
              </div>

              <div class="ie-matrix-card ${reasonFilter === 'logistics' ? 'active' : ''}" onclick="setShortageV2Reason('logistics')" title="Tıkla: Lojistik/Boğaz gecikmesi yaşayan ilaçları filtrele">
                <div class="ie-card-head">
                  <b>🚢 Lojistik & Boğaz Gecikmesi</b>
                  <span class="badge" style="background:#fef3c7; color:#b45309; font-size:9.5px; font-weight:800;">Transit Gecikmesi</span>
                </div>
                <div class="ie-card-formula">Sipariş Noktası: ROP = d · (L + 21 Gün) + SS</div>
                <div class="ie-card-desc">Süveyş ve boğaz sapmaları kaynaklı teslim süresi uzamasına karşı ROP öne çekilir; acil hava koridoru açılır.</div>
                <div class="ie-card-action">⚡ Lead Time Tamponu (+21 Gün) & ROP Güncellemesi →</div>
              </div>

              <div class="ie-matrix-card ${reasonFilter === 'gmp' ? 'active' : ''}" onclick="setShortageV2Reason('gmp')" title="Tıkla: GMP/Kalite kaynaklı krizleri filtrele">
                <div class="ie-card-head">
                  <b>⚙️ GMP & Kalite Uyumsuzluğu</b>
                  <span class="badge" style="background:#f3e8ff; color:#7e22ce; font-size:9.5px; font-weight:800;">Üretim Kesintisi</span>
                </div>
                <div class="ie-card-formula">Eşdeğer Fason Tesis Transferi & Hızlı Parti Salımı</div>
                <div class="ie-card-desc">Hattı duran tesisteki lisans, onaylı alternatif fason üreticiye aktarılır; analitik parti salımı hızlandırılır.</div>
                <div class="ie-card-action">⚡ Fason Tesis İkamesi & Validasyon Hızlandırma →</div>
              </div>

              <div class="ie-matrix-card ${reasonFilter === 'demand' ? 'active' : ''}" onclick="setShortageV2Reason('demand')" title="Tıkla: Talep sıçraması kaynaklı krizleri filtrele">
                <div class="ie-card-head">
                  <b>📈 Talep Sıçraması & Kapasite</b>
                  <span class="badge" style="background:#e0f2fe; color:#0369a1; font-size:9.5px; font-weight:800;">Kapasite Aşımı</span>
                </div>
                <div class="ie-card-formula">Dinamik Tayınlama Kotası: Q_i = Q_toplam · (T_i / ΣT)</div>
                <div class="ie-card-desc">Hastanelerin ve eczanelerin geçmiş tüketim verilerine göre kotalı dağıtım uygulanarak panik stoklaması önlenir.</div>
                <div class="ie-card-action">⚡ Dinamik Tayınlama & Spekülatif Stok Blokajı →</div>
              </div>

              <div class="ie-matrix-card ${reasonFilter === 'discontinued' ? 'active' : ''}" onclick="setShortageV2Reason('discontinued')" title="Tıkla: Piyasadan çekilen/terk edilen ilaçları filtrele">
                <div class="ie-card-head">
                  <b>🛑 Piyasadan Çekilme / Terk</b>
                  <span class="badge" style="background:#f1f5f9; color:#475569; font-size:9.5px; font-weight:800;">Pazar Terki</span>
                </div>
                <div class="ie-card-formula">Eşdeğer Geçiş Protokolü + TEB Ek-1 İthalat</div>
                <div class="ie-card-desc">Reçeteler yerli eşdeğer ilaçlara yönlendirilir; yerli muadili yoksa TEB Ek-1 acil ithalat protokolü açılır.</div>
                <div class="ie-card-action">⚡ SGK Eşdeğer Grubu Muadili & TEB Acil Temin →</div>
              </div>
            </div>
          </div>
        </article>
      </section>

      <section class="glass panel" style="margin-top:18px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <h2 style="margin:0; font-size:15px; font-family:Outfit;">${source === 'cross_fda_ema' ? '🌐 Küresel Çapraz Kriz: FDA ∩ EMA Ortak Moleküller (Tek Kalemde Birleşik Analiz)' : (source === 'EMA Shortages' ? '🇪🇺 EMA Avrupa Kriz Kataloğu & Süzgeçler' : '⚡ FDA Kriz Veri Kapsamı & Gelişmiş Süzgeçler')}</h2>
          <button class="button secondary" id="resetShortageV2Filters" style="padding:6px 14px; font-size:11px;">Filtreleri Sıfırla</button>
        </div>

        <!-- Hızlı Veri Kaynağı Kapsam Sekmeleri -->
        <div class="tabs" style="margin-bottom:14px;">
          <button class="tab ${source === 'cross_fda_ema' ? 'active' : ''}" onclick="setShortageV2Source('cross_fda_ema'); setShortageV2GreenFilter('');" style="${source === 'cross_fda_ema' ? 'background:linear-gradient(135deg,#0284c7,#0369a1); color:#fff; font-weight:800;' : 'border-color:#38bdf8; color:#0369a1; font-weight:700;'}">🌐 Küresel Çapraz Kriz (FDA ∩ EMA Ortak · 17 Molekül)</button>
          <button class="tab ${source === 'Drug Shortages' && !currentShortageV2GreenFilter ? 'active' : ''}" onclick="setShortageV2Source('Drug Shortages'); setShortageV2GreenFilter('');">⚡ FDA Resmi Kriz Veri Tabanı (Tüm FDA Sitesi · ${totalShortages.toLocaleString('tr-TR')})</button>
          <button class="tab ${source === 'EMA Shortages' ? 'active' : ''}" onclick="setShortageV2Source('EMA Shortages'); setShortageV2GreenFilter('');">🇪🇺 EMA Resmi Kriz Kataloğu (Avrupa İlaç Ajansı · 85)</button>
          <button class="tab ${currentShortageV2GreenFilter === 'green_only' ? 'active' : ''}" onclick="setShortageV2GreenFilter('green_only')">🟢 Tüm Yeşil Reçeteliler (400 İlaç)</button>
          <button class="tab ${source === 'green_cases' ? 'active' : ''}" onclick="setShortageV2Source('green_cases'); setShortageV2GreenFilter('');">🇹🇷 Türkiye ${turkeyGreenMeds.length} Ulusal Yeşil Molekül Portföyü</button>
          <button class="tab ${source === '' && !currentShortageV2GreenFilter ? 'active' : ''}" onclick="setShortageV2Source(''); setShortageV2GreenFilter('');">🌐 Birleşik İlaç Kataloğu (${totalAllDrugs.toLocaleString('tr-TR')})</button>
          <button class="tab ${source === 'FDA Drugs' ? 'active' : ''}" onclick="setShortageV2Source('FDA Drugs'); setShortageV2GreenFilter('');">FDA Ruhsatlı İlaçlar (${Number(count['FDA Drugs'] || 0).toLocaleString('tr-TR')})</button>
          <button class="tab ${source === 'NDC Products' ? 'active' : ''}" onclick="setShortageV2Source('NDC Products'); setShortageV2GreenFilter('');">NDC Ürün Kataloğu (${Number(count['NDC Products'] || 0).toLocaleString('tr-TR')})</button>
          <button class="tab ${source === 'VA Contracts' ? 'active' : ''}" onclick="setShortageV2Source('VA Contracts'); setShortageV2GreenFilter('');">VA Tedarik Sözleşmeleri (${Number(count['VA Contracts'] || 0).toLocaleString('tr-TR')})</button>
          <button class="tab ${source === 'CMS Medicare Part D' ? 'active' : ''}" onclick="setShortageV2Source('CMS Medicare Part D'); setShortageV2GreenFilter('');">CMS Talep Verileri (${Number(count['CMS Medicare Part D'] || 0).toLocaleString('tr-TR')})</button>
        </div>

        <div class="controls" style="margin-bottom:0; display:grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap:12px;">
          <label style="font-size:12px; font-weight:700; color:#047857; display:flex; flex-direction:column; gap:4px;">
            🟢 Yeşil Reçete Filtresi:
            <select id="shortageV2GreenFilter" style="border:1.5px solid #10b981; background:#f0fdf4; font-weight:600; color:#065f46;">
              <option value="">Tüm İlaçlar (Standart + Yeşil Reçete)</option>
              <option value="green_only" ${currentShortageV2GreenFilter === 'green_only' ? 'selected' : ''}>🟢 Tüm Yeşil Reçeteliler (400 İlaç)</option>
              <option value="non_green" ${currentShortageV2GreenFilter === 'non_green' ? 'selected' : ''}>⚪ Standart İlaçlar (Yeşil Olmayanlar)</option>
              <optgroup label="🚨 DEA Schedule II (Narkotikler & Uyarıcılar - 11 Madde)">
                ${turkeyGreenMeds.filter(m => m.deaSchedule === 'Schedule II').map(m => `
                  <option value="${m.name}" ${currentShortageV2GreenFilter.toUpperCase() === m.name ? 'selected' : ''}>
                    No ${m.no}: ${m.name} (${m.brand.split('/')[0].trim()})
                  </option>
                `).join('')}
              </optgroup>
              <optgroup label="⚡ DEA Schedule III & IV & V (Sedatifler, Anksiyolitikler & Diğerleri - 12 Madde)">
                ${turkeyGreenMeds.filter(m => ['Schedule III', 'Schedule IV', 'Schedule V'].includes(m.deaSchedule)).map(m => `
                  <option value="${m.name}" ${currentShortageV2GreenFilter.toUpperCase() === m.name ? 'selected' : ''}>
                    No ${m.no}: ${m.name} (${m.brand.split('/')[0].trim()})
                  </option>
                `).join('')}
              </optgroup>
              <optgroup label="🇹🇷 TİTCK / Ek-4/A Kontrole Tabi İlave Moleküller (5 Madde)">
                ${turkeyGreenMeds.filter(m => m.deaSchedule === 'TİTCK / Ek-4/A').map(m => `
                  <option value="${m.name}" ${currentShortageV2GreenFilter.toUpperCase() === m.name ? 'selected' : ''}>
                    No ${m.no}: ${m.name} (${m.brand.split('/')[0].trim()})
                  </option>
                `).join('')}
              </optgroup>
              <optgroup label="🇨🇭 İsviçre Kontrol Listesi & İlave Benzodiazepinler (11 Madde)">
                ${turkeyGreenMeds.filter(m => (m.deaSchedule || '').includes('İsviçre')).map(m => `
                  <option value="${m.name}" ${currentShortageV2GreenFilter.toUpperCase() === m.name ? 'selected' : ''}>
                    No ${m.no}: ${m.name} (${m.brand.split('/')[0].trim()})
                  </option>
                `).join('')}
              </optgroup>
              <optgroup label="⚡ Tedarik Kırılganlığı (Yeşil Reçete)">
                <option value="import_zero" ${currentShortageV2GreenFilter === 'import_zero' ? 'selected' : ''}>🔴 İthal Bağımlısı (0 Muadil - SGK Ek-1)</option>
                <option value="green_active" ${currentShortageV2GreenFilter === 'green_active' ? 'selected' : ''}>⚡ Aktif FDA Krizindeki Yeşil Reçeteler</option>
                <option value="local_prod" ${currentShortageV2GreenFilter === 'local_prod' ? 'selected' : ''}>🟢 Yerli İmalat (Güvenceli)</option>
              </optgroup>
            </select>
          </label>
          <label style="font-size:12px; font-weight:600; color:var(--muted); display:flex; flex-direction:column; gap:4px;">
            Veri Kapsamı / Kaynak:
            <select id="shortageV2SourceSelect">
              <option value="cross_fda_ema" ${source === 'cross_fda_ema' ? 'selected' : ''}>🌐 Küresel Çapraz Kriz: FDA ∩ EMA Ortak (17 Molekül)</option>
              <option value="Drug Shortages" ${source === 'Drug Shortages' ? 'selected' : ''}>⚡ FDA Kriz Veri Tabanı (Tüm FDA Sitesi · ${totalShortages.toLocaleString('tr-TR')})</option>
              <option value="EMA Shortages" ${source === 'EMA Shortages' ? 'selected' : ''}>🇪🇺 EMA Kriz Kataloğu (Avrupa İlaç Ajansı · 85)</option>
              <option value="green_cases" ${source === 'green_cases' ? 'selected' : ''}>🟢 Yeşil Reçeteli İlaçlar (${turkeyGreenMeds.length} Ulusal Molekül)</option>
              <option value="" ${source === '' ? 'selected' : ''}>🌐 Birleşik İlaç Kataloğu (${totalAllDrugs.toLocaleString('tr-TR')})</option>
              ${Object.entries(sourceNames).filter(([k]) => !['Drug Shortages', 'EMA Shortages'].includes(k)).map(([k, v]) => `<option value="${k}" ${k === source ? 'selected' : ''}>${v} (${Number(count[k] || 0).toLocaleString('tr-TR')})</option>`).join('')}
            </select>
          </label>
          <label style="font-size:12px; font-weight:600; color:var(--muted); display:flex; flex-direction:column; gap:4px;">
            ${isEmaSource ? 'AB (EMA) Kriz Durumu:' : 'FDA Kriz Durumu:'}
            <select id="shortageV2Status">
              <option value="">Tüm Durumlar</option>
              ${isEmaSource ? `
                <option value="Shortage ongoing" ${status === 'Shortage ongoing' ? 'selected' : ''}>Devam Eden Kriz (Ongoing - 27)</option>
                <option value="Shortage resolved" ${status === 'Shortage resolved' ? 'selected' : ''}>Çözüldü (Resolved - 53)</option>
                <option value="Medicine discontinued" ${status === 'Medicine discontinued' ? 'selected' : ''}>Piyasadan Çekildi (5)</option>
              ` : `
                <option value="Current" ${status === 'Current' ? 'selected' : ''}>Güncel (Devam Eden - 1.141)</option>
                <option value="To Be Discontinued" ${status === 'To Be Discontinued' ? 'selected' : ''}>Üretim Sonlandırılıyor (427)</option>
                <option value="Resolved" ${status === 'Resolved' ? 'selected' : ''}>Çözüldü (19)</option>
              `}
            </select>
          </label>
          <label style="font-size:12px; font-weight:600; color:var(--muted); display:flex; flex-direction:column; gap:4px;">
            Terapötik Kategori (FDA):
            <select id="shortageV2Category">
              <option value="">Tüm Terapötik Sınıflar (${fdaTherapeuticCategories.length})</option>
              ${fdaTherapeuticCategories.map(cat => `<option value="${cat}" ${currentShortageV2Category === cat ? 'selected' : ''}>${cat}</option>`).join('')}
            </select>
          </label>
          <label style="font-size:12px; font-weight:600; color:var(--muted); display:flex; flex-direction:column; gap:4px;">
            Bulunabilirlik (Stok):
            <select id="shortageV2Availability">
              <option value="">Tüm Stok Durumları</option>
              <option value="Available" ${currentShortageV2Availability === 'Available' ? 'selected' : ''}>Available (Stok Mevcut)</option>
              <option value="Limited Availability" ${currentShortageV2Availability === 'Limited Availability' ? 'selected' : ''}>Limited Availability (Kısıtlı)</option>
              <option value="Unavailable" ${currentShortageV2Availability === 'Unavailable' ? 'selected' : ''}>Unavailable (Temin Edilemiyor)</option>
            </select>
          </label>
          <label style="font-size:12px; font-weight:600; color:var(--muted); display:flex; flex-direction:column; gap:4px;">
            Üretici / Firma Adı:
            <input type="text" id="shortageV2Manufacturer" placeholder="Firma adında ara (Pfizer, Teva...)" value="${esc(currentShortageV2Manufacturer)}" style="padding:6px 10px; border-radius:8px; border:1px solid var(--border); font-size:12px; background:var(--card);">
          </label>
          <label style="font-size:12px; font-weight:600; color:var(--muted); display:flex; flex-direction:column; gap:4px;">
            Sıkıntı Nedeni / Sınıfı:
            <select id="shortageV2Reason">
              <option value="">Tüm Sıkıntı Nedenleri (Tümü)</option>
              <optgroup label="📋 FDA Veri Tabanı Kriz Nedenleri (Sonuçlar)">
                ${summary.reasons.map(r => `
                  <option value="${esc(r.label)}" ${reasonFilter === r.label ? 'selected' : ''}>
                    ${esc(r.label)} (${Number(r.value).toLocaleString('tr-TR')} kayıt)
                  </option>
                `).join('')}
              </optgroup>
              <optgroup label="⚙️ Endüstri Mühendisliği Kök Neden Sınıfları">
                <option value="green_cases" ${reasonFilter === 'green_cases' ? 'selected' : ''}>🟢 Yeşil Reçeteli İlaçlar (${turkeyGreenMeds.length} Molekül)</option>
                <option value="import_zero" ${reasonFilter === 'import_zero' ? 'selected' : ''}>İthal Bağımlılığı (0 Muadil - SGK Ek-1)</option>
                <option value="green_active" ${reasonFilter === 'green_active' ? 'selected' : ''}>Aktif Kriz (Yeşil Reçete)</option>
                <option value="local_prod" ${reasonFilter === 'local_prod' ? 'selected' : ''}>Yerli İmalat (Güvenceli)</option>
                <option value="api" ${reasonFilter === 'api' ? 'selected' : ''}>Hammadde / API Sıkıntısı</option>
                <option value="logistics" ${reasonFilter === 'logistics' ? 'selected' : ''}>Lojistik & Boğaz Gecikmesi</option>
                <option value="gmp" ${reasonFilter === 'gmp' ? 'selected' : ''}>GMP & Kalite Uyumsuzluğu</option>
                <option value="demand" ${reasonFilter === 'demand' ? 'selected' : ''}>Talep Sıçraması & Kapasite</option>
                <option value="discontinued" ${reasonFilter === 'discontinued' ? 'selected' : ''}>Piyasadan Çekilme / Ruhsat</option>
                <option value="green_rx" ${reasonFilter === 'green_rx' ? 'selected' : ''}>Kontrole Tabi (Yeşil Reçete)</option>
                <option value="normal" ${reasonFilter === 'normal' ? 'selected' : ''}>Rutin Tedarik (Normal)</option>
              </optgroup>
            </select>
          </label>
          <label style="font-size:12px; font-weight:600; color:var(--muted); display:flex; flex-direction:column; gap:4px;">
            Kritiklik Seviyesi:
            <select id="shortageV2Risk">
              <option value="">Tüm Risk Seviyeleri</option>
              <option value="high" ${riskFilter === 'high' ? 'selected' : ''}>Yüksek (Risk ≥ 60)</option>
              <option value="med" ${riskFilter === 'med' ? 'selected' : ''}>Orta (Risk 40-59,9)</option>
              <option value="low" ${riskFilter === 'low' ? 'selected' : ''}>Düşük (Risk &lt; 40)</option>
            </select>
          </label>
          <label style="font-size:12px; font-weight:600; color:var(--muted); display:flex; flex-direction:column; gap:4px;">
            Sayfa Başına Kayıt:
            <select id="shortageV2Limit">
              <option value="25" ${currentShortageV2Limit === 25 ? 'selected' : ''}>25 Kayıt</option>
              <option value="50" ${currentShortageV2Limit === 50 ? 'selected' : ''}>50 Kayıt</option>
              <option value="100" ${currentShortageV2Limit === 100 ? 'selected' : ''}>100 Kayıt</option>
              <option value="250" ${currentShortageV2Limit === 250 ? 'selected' : ''}>250 Kayıt</option>
              <option value="all" ${currentShortageV2Limit === 'all' ? 'selected' : ''}>Tümü (${isFdaSource ? totalShortages.toLocaleString('tr-TR') : '2.000'} Kayıt)</option>
            </select>
          </label>
        </div>

        ${activeFilters.length > 0 ? `
          <div style="margin-top:14px; margin-bottom:14px; padding:12px 16px; border-radius:12px; background:rgba(2, 132, 199, 0.08); border:1px solid rgba(2, 132, 199, 0.25); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <div style="display:flex; align-items:center; flex-wrap:wrap; gap:8px; font-size:12px; color:#0369a1;">
              <b>🔍 Aktif Süzgeçler (${activeFilters.length}):</b>
              <span class="badge" style="background:#0284c7; color:#fff; font-weight:700; font-size:11px; padding:3px 8px; border-radius:6px;">
                Filtrelenen Toplam: ${totalFound.toLocaleString('tr-TR')} İlaç
              </span>
              ${activeFilters.map(f => `
                <span class="badge" style="font-size:11px; padding:3px 8px; ${f.style || 'background:#fff; color:#0f172a; border:1px solid #cbd5e1;'} cursor:pointer;" onclick="${f.onRemove}" title="Tıkla: ${f.label} filtresini kaldır">
                  ${f.icon} <b>${f.label}:</b> ${esc(f.value)} ✕
                </span>
              `).join('')}
            </div>
            <button class="button secondary" onclick="resetAllShortageV2Filters()" style="padding:5px 12px; font-size:11px; color:#be123c; border-color:#fecdd3; font-weight:600;">✕ Filtreleri Temizle</button>
          </div>
        ` : ''}

        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:22px; flex-wrap:wrap; gap:10px;">
          <div>
            <h2 style="margin:0;">
              ${source === 'green_cases' ? `🟢 Türkiye Yeşil Reçete & Ulusal Tedarik Kriz Portföyü (${turkeyGreenMeds.length} Molekül)` : (isFdaSource ? 'FDA Resmi Kriz Veri Tabanı' : (source ? esc(sourceNames[source] || source) : 'Birleşik İlaç Kataloğu'))} Kayıtları · <span style="color:#0284c7; font-weight:800; background:#e0f2fe; padding:2px 10px; border-radius:8px; border:1px solid #bae6fd;">${totalFound.toLocaleString('tr-TR')} İlaç Bulundu</span>
              ${query ? `<small style="font-size:12px; color:var(--muted); font-weight:normal;">("${esc(query)}" için filtrelendi)</small>` : ''}
              ${currentShortageV2Manufacturer ? `<small style="font-size:12px; color:#0284c7; font-weight:normal;">(Firma: "${esc(currentShortageV2Manufacturer)}")</small>` : ''}
            </h2>
            <span style="font-size:11px; color:var(--muted);">${source === 'green_cases' ? `T.C. Sağlık Bakanlığı TİTCK ve SGK Ek-4/A kapsamındaki ${turkeyGreenMeds.length} ulusal psikotrop ilaç ve kriz durumları listelenmektedir` : (isFdaSource ? 'FDA resmi sitesindeki tüm alanlar listelenmektedir · Satıra tıklayarak çapraz profili açabilirsiniz' : 'Satıra tıklayarak 6 kaynaklı çapraz ilaç profilini açabilirsiniz')}</span>
          </div>
          <button class="button csv-export-btn" onclick="exportShortagesV2Csv()" title="Görüntülenen kriz kayıtlarını Excel/CSV olarak indir">
            📥 Süzülmüş Kriz Kayıtlarını Dışa Aktar (CSV · ${totalFound.toLocaleString('tr-TR')} İlaç)
          </button>
        </div>

        ${shortageTableV2(paginatedRows, isFdaSource, source)}

        <!-- Sayfalama (Pagination) -->
        <div class="pagination" style="margin-top:16px;">
          <span>Filtrelenen <b>${totalFound.toLocaleString('tr-TR')}</b> ilaçtan <b>${totalFound === 0 ? 0 : (currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, totalFound)}</b> arası gösteriliyor (Sayfa ${currentPage} / ${totalPages})</span>
          <div>
            <button class="button secondary" id="shortageV2Prev" ${currentPage <= 1 ? 'disabled' : ''}>← Önceki</button>
            <button class="button secondary" id="shortageV2Next" ${currentPage >= totalPages ? 'disabled' : ''}>Sonraki →</button>
          </div>
        </div>
      </section>
    `;

    document.querySelector('#shortageV2GreenFilter')?.addEventListener('change', e => {
      setShortageV2GreenFilter(e.target.value);
    });
    document.querySelector('#shortageV2SourceSelect')?.addEventListener('change', e => {
      currentShortageV2Source = e.target.value;
      currentShortageV2Page = 1;
      shortagePageV2();
    });
    document.querySelector('#shortageV2Status')?.addEventListener('change', e => {
      currentShortageV2Status = e.target.value;
      currentShortageV2Page = 1;
      shortagePageV2();
    });
    document.querySelector('#shortageV2Manufacturer')?.addEventListener('change', e => {
      currentShortageV2Manufacturer = e.target.value.trim();
      currentShortageV2Page = 1;
      shortagePageV2();
    });
    document.querySelector('#shortageV2Category')?.addEventListener('change', e => {
      currentShortageV2Category = e.target.value;
      currentShortageV2Page = 1;
      shortagePageV2();
    });
    document.querySelector('#shortageV2Availability')?.addEventListener('change', e => {
      currentShortageV2Availability = e.target.value;
      currentShortageV2Page = 1;
      shortagePageV2();
    });
    document.querySelector('#shortageV2Reason')?.addEventListener('change', e => {
      currentShortageV2Reason = e.target.value;
      currentShortageV2Page = 1;
      shortagePageV2();
    });
    document.querySelector('#shortageV2Risk')?.addEventListener('change', e => {
      currentShortageV2Risk = e.target.value;
      shortagePageV2();
    });
    document.querySelector('#shortageV2Limit')?.addEventListener('change', e => {
      currentShortageV2Limit = e.target.value === 'all' ? 'all' : Number(e.target.value);
      currentShortageV2Page = 1;
      shortagePageV2();
    });
    document.querySelector('#clearActiveShortageV2Filters')?.addEventListener('click', () => {
      currentShortageV2Status = '';
      currentShortageV2Manufacturer = '';
      currentShortageV2Category = '';
      currentShortageV2Availability = '';
      currentShortageV2Reason = '';
      currentShortageV2GreenFilter = '';
      currentShortageV2Page = 1;
      shortagePageV2();
    });
    document.querySelector('#shortageV2Prev')?.addEventListener('click', () => {
      if (currentShortageV2Page > 1) {
        currentShortageV2Page--;
        shortagePageV2();
      }
    });
    document.querySelector('#shortageV2Next')?.addEventListener('click', () => {
      if (currentShortageV2Page < totalPages) {
        currentShortageV2Page++;
        shortagePageV2();
      }
    });
    document.querySelector('#resetShortageV2Filters')?.addEventListener('click', () => {
      resetAllShortageV2Filters();
    });

    bindDetails();
  } catch (error) {
    page.innerHTML = header('Tedarik Sıkıntısı Analizi', '') + guide + dbMessage(error);
  }
}

async function supplierPage(query = '') {
  currentSupplierQuery = query;
  const guide = guideBanner(
    "İlaç tedarik zincirindeki üretici, dağıtıcı ve yetkili tedarikçilerin pazar yoğunlaşmasını analiz eden tedarikçi istihbarat ekranıdır.",
    "Pazarda tek tedarikçiye bağımlılık (monopoly risk) olup olmadığını ve en büyük tedarikçi firmaların sözleşme hacimlerini gösterir.",
    "Tedarikçi bazlı sözleşme sayılarını inceleyin; tek kaynaktan temin edilen riskli ilaçları tespit etmek için firma adına göre filtreleme yapın."
  );

  page.innerHTML = header('Tedarikçi Analizi', 'Yalnızca VA sözleşme kaynaklarında tedarikçi veya ilaç adına göre arama yapın.') + guide + '<div class="empty glass">Kayıtlar yükleniyor…</div>';
  try {
    const [summary, data] = await Promise.all([api('/api/analytics/suppliers'), api(`/api/records?source=VA%20Contracts&limit=100${query ? `&q=${encodeURIComponent(query)}` : ''}`)]);
    page.innerHTML = header('Tedarikçi Analizi', 'Yalnızca VA sözleşme kaynaklarında tedarikçi veya ilaç adına göre arama yapın.') + guide + `
      <section class="glass panel">
        <section class="grid main-grid"><article><h2>En Yoğun Tedarikçiler</h2>${chart(summary.vendors)}</article><article><h2>Arama Kapsamı</h2><div class="notice">FSS, National Contract ve Big 4 değerleri VA tedarik/sözleşme fiyatlarıdır; genel piyasa fiyatı değildir.</div></article></section>
        <h2 style="margin-top:22px">Eşleşen Tedarikçi Sözleşmeleri · ${data.total.toLocaleString('tr-TR')}</h2>
        ${scopedTable(data.rows, 'Bu tedarikçi veya ilaç için sözleşme kaydı bulunamadı.')}
      </section>`;
    bindDetails();
  } catch (error) { page.innerHTML = header('Tedarikçi Analizi', '') + guide + dbMessage(error); }
}

async function demandPage(query = '') {
  currentDemandQuery = query;
  const guide = guideBanner(
    "CMS Medicare Part D reçete talep verileri ile VA kamu satın alma sözleşme fiyatlarını birleştiren maliyet ve hacim analiz modülüdür.",
    "Bir ilacın piyasadaki talep hacmini (reçete sayısı) ve kamu sözleşmelerindeki birim maliyetlerini (FSS ve Big 4 fiyatları) gösterir.",
    "Yıllara göre talep eğilimini izleyin; ilgilendiğiniz ilacı aratarak kamu maliyetini ve bütçe büyüklüğünü değerlendirin."
  );

  page.innerHTML = header('Talep & Maliyet Analizi', 'CMS Medicare Part D kullanımı bir talep göstergesidir; VA değerleri sözleşme fiyatlarıdır.') + guide + '<div class="empty glass">Kayıtlar yükleniyor…</div>';
  try {
    const [trend, cms, va] = await Promise.all([api('/api/analytics/demand'), fetchAllRecords('CMS Medicare Part D', query), fetchAllRecords('VA Contracts', query)]);
    currentDemandCmsRows = cms.rows;
    currentDemandCmsPage = 1;
    page.innerHTML = header('Talep & Maliyet Analizi', 'CMS Medicare Part D kullanımı bir talep göstergesidir; VA değerleri sözleşme fiyatlarıdır.') + guide + `
      <section class="glass panel demand-glass">
        <h2>CMS Medicare Part D · Yıllara Göre Talep Yoğunluğu</h2>${chart(trend.years)}
        <section style="display:flex; flex-direction:column; gap:20px; margin-top:20px">
          <article><h2>CMS Reçete Talebi ve Harcama Verileri · ${cms.total.toLocaleString('tr-TR')}</h2><div id="cmsDemandTableWrap">${cmsDemandTable(cms.rows, 'Bu aramayla CMS Medicare Part D kaydı bulunamadı.', currentDemandCmsPage)}</div></article>
          <article><h2>Kamu Sözleşme Fiyatı Eşleşmeleri · ${va.total.toLocaleString('tr-TR')}</h2>${scopedTable(va.rows, 'Bu aramayla sözleşme kaydı bulunamadı.')}</article>
        </section>
      </section>`;
    bindDetails();
    document.querySelector('#cmsDemandPrev')?.addEventListener('click', () => { currentDemandCmsPage--; document.querySelector('#cmsDemandTableWrap').innerHTML = cmsDemandTable(currentDemandCmsRows, 'Bu aramayla CMS Medicare Part D kaydı bulunamadı.', currentDemandCmsPage); bindDetails(); });
    document.querySelector('#cmsDemandNext')?.addEventListener('click', () => { currentDemandCmsPage++; document.querySelector('#cmsDemandTableWrap').innerHTML = cmsDemandTable(currentDemandCmsRows, 'Bu aramayla CMS Medicare Part D kaydı bulunamadı.', currentDemandCmsPage); bindDetails(); });
  } catch (error) { page.innerHTML = header('Talep & Maliyet Analizi', '') + guide + dbMessage(error); }
}

async function comparison() {
  state.query = '';
  const guide = guideBanner(
    "İki ilacı 10 farklı mühendislik ve tedarik kriteri üzerinden yan yana kıyaslayan karar destek modülüdür.",
    "İki ilacın üreticilerini, tedarik sıkıntısı geçmişlerini, fiyatlarını ve alternatif bulunabilirliklerini doğrudan karşılaştırır.",
    "Sol ve sağ kutulardan birer ilaç aratıp seçin; 'Seçilenleri Karşılaştır' butonuna basarak çok kriterli karşılaştırma matrisini inceleyin."
  );

  page.innerHTML = header('İlaç Karşılaştırma', 'İki ilacı kaynaklar arası ölçülerle yan yana karşılaştırın.') + guide + `
    <section class="glass panel">
      <div class="comparison-grid">
        <article>
          <h2>1. İlaç Seçimi</h2>
          <div class="controls" style="margin-bottom:15px"><input id="comp1Query" placeholder="İlaç adı, marka veya NDC ara"><button id="comp1Search" class="button">Ara</button></div>
          <div id="comp1Results" class="data-table" style="max-height: 300px; overflow: auto;"><p class="empty notice">Arama yapın, ardından listeden ilacı seçin.</p></div>
        </article>
        <article>
          <h2>2. İlaç Seçimi</h2>
          <div class="controls" style="margin-bottom:15px"><input id="comp2Query" placeholder="İlaç adı, marka veya NDC ara"><button id="comp2Search" class="button">Ara</button></div>
          <div id="comp2Results" class="data-table" style="max-height: 300px; overflow: auto;"><p class="empty notice">Arama yapın, ardından listeden ilacı seçin.</p></div>
        </article>
      </div>
      <div style="text-align: center; margin-top: 20px;">
        <button id="compareGo" class="button" style="padding: 12px 30px; font-size: 14px;">Seçilenleri Karşılaştır</button>
      </div>
    </section>`;

  const doSearch = async (num) => {
    const q = document.querySelector(`#comp${num}Query`).value.trim();
    if (!q) return;
    const d = await api(`/api/records?q=${encodeURIComponent(q)}&limit=15`);
    document.querySelector(`#comp${num}Results`).innerHTML = d.rows.length ? `<table><thead><tr><th></th><th>İlaç</th></tr></thead><tbody>${d.rows.map(r => `<tr><td><input type="radio" name="comp${num}Radio" value="${r.id}"></td><td>${esc(label(r))}</td></tr>`).join('')}</tbody></table>` : '<p class="empty notice">Kayıt bulunamadı.</p>';
  };

  document.querySelector('#comp1Search').onclick = () => doSearch(1);
  document.querySelector('#comp2Search').onclick = () => doSearch(2);
  document.querySelector('#comp1Query').onkeydown = e => { if (e.key === 'Enter') doSearch(1); };
  document.querySelector('#comp2Query').onkeydown = e => { if (e.key === 'Enter') doSearch(2); };

  document.querySelector('#compareGo').onclick = () => {
    const id1 = document.querySelector('input[name="comp1Radio"]:checked')?.value;
    const id2 = document.querySelector('input[name="comp2Radio"]:checked')?.value;
    if (!id1 || !id2) return alert('Lütfen her iki taraftan da birer ilaç seçin.');
    compareSelected([id1, id2]);
  };
}

async function compareSelected(ids) {
  if (ids.length < 2 || ids.length > 5) return alert('2 ile 5 kayıt seçin.');
  const records = await Promise.all(ids.map(id => api(`/api/records/${id}`)));
  const criteria = [['Kaynak', 'source'], ['Jenerik ad', 'generic_name'], ['Marka adı', 'brand_name'], ['Üretici', 'manufacturer'], ['Tedarikçi', 'vendor'], ['NDC', 'ndc'], ['Başvuru numarası', 'application_no'], ['Tedarik sıkıntısı', 'shortage_status'], ['Neden', 'shortage_reason'], ['Eşleşen kaynak kaydı', 'related']];
  const desktopHtml = `<table class="desktop-compare-table"><thead><tr><th>Ölçüt</th>${records.map(x => `<th>${esc(label(x.record))}</th>`).join('')}</tr></thead><tbody>${criteria.map(([n, key]) => `<tr><td><b>${n}</b></td>${records.map(x => `<td>${key === 'related' ? x.related.length : esc(x.record[key])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  page.innerHTML = header('İlaç Karşılaştırma', 'Seçili ilaç kayıtlarının kaynak bazlı karşılaştırması.') + `<section class="data-table panel glass">${desktopHtml}</section>`;
}

function eda() {
  const guide = guideBanner(
    "Sistemin dayandığı endüstri mühendisliği terminolojisini, veri kataloglarını ve kaynakların birbirine nasıl bağlandığını açıklayan bilgi merkezidir.",
    "NDC kod yapısını, ATC taksonomisini, CMS metriklerini ve çapraz tablo ilişkilerinin kurallarını şematize eder.",
    "Terim kartlarını inceleyin; DrugFlow veri modelinin mantıksal mimarisini öğrenmek için referans olarak kullanın."
  );

  page.innerHTML = header('Keşifsel Veri Analizi & Terminoloji', 'Sistemi kullanmadan önce temel terminolojiyi ve kaynakların kapsadığı alanları inceleyin.') + guide + `
    <section class="grid main-grid">
      <article class="glass panel">
        <h2>Temel Tanımlar & Tanımlayıcılar</h2>
        <div class="detail-grid">
          ${field('WHO ATC Kodu', 'Dünya Sağlık Örgütü anatomik kimyasal kodu; küresel ilaç eşleştirmenin altın standardıdır.', 'WHO')}
          ${field('Barkod / GTIN', 'Türkiye SGK Ek-4/A kutu takip kodu; 869/868 ile başlar.', 'SGK / GS1')}
          ${field('İmal / İthal', 'SGK Ek-4/A yerli üretim ve yabancı ithalat sınıflandırması.', 'SGK')}
          ${field('Eşdeğer Grubu Kodu', 'SGK tarafından birbiri yerine verilebilecek biyoeşdeğer ilaç havuzudur.', 'SGK')}
          ${field('GTİP / HS 3004', 'Dış ticarette perakende ilaç ürün grubu gümrük kodu.', 'TÜİK / BM')}
          ${field('IMF PortWatch', 'Deniz boğazlarındaki gemi trafiğini ve rota tıkanmalarını izleyen sistem.', 'IMF')}
        </div>
      </article>
      <article class="glass panel">
        <h2>Veri Kaynakları Nasıl Birbirine Bağlanır?</h2>
        <div class="notice">
          <b>Entegrasyon Kuralı:</b> Türkiye ilaçları (SGK Ek-4/A) uluslararası kriz veritabanlarına (FDA / EMA) <b>WHO ATC Kodu</b> ve <b>Etkin Madde (INN)</b> üzerinden bağlanır. Ülke bazlı bağımlılıklar ise <b>TÜİK GTİP 3004</b> ve <b>IMF PortWatch Boğaz İndeksleri</b> üzerinden ağırlıklandırılır.
        </div>
      </article>
    </section>
  `;
}

function sources() { eda(); }

function goToDrug(name) {
  state.query = name;
  state.page = 1;
  location.hash = '#explorer';
}

function bindDetails() {
  document.querySelectorAll('tr.selectable').forEach(row => {
    row.onclick = () => detail(row.dataset.id);
  });
}

// ==========================================================================
// ==========================================================================
// 6.7 RİSK ANALİZ KRİTERLERİ & AĞIRLIKLANDIRMA SİSTEMİ (DSRDS - 8 ANA KRİTER)
// ==========================================================================
const defaultRiskCriteriaData = [
  {
    id: 1,
    symbol: 'R₁',
    code: 'R1',
    name: 'Önceki kıtlıklar ve kıtlığın devamlılığı',
    nameEn: 'Previous shortages and persistence',
    weight: 18,
    weightDec: 0.18,
    score: 30.4,
    icon: '⏳',
    color: '#e11d48',
    colorBg: '#fff1f2',
    colorBorder: '#fda4af',
    colorGradient: 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)',
    subCriteria: [
      { id: 1, code: 'S_D', name: 'Kıtlık kayıt süresi göstergesi (İlk İlan – Son Güncelleme)', weight: 100, score: 30.4, dataStatus: 'available' }
    ]
  },
  {
    id: 2,
    symbol: 'R₂',
    code: 'R2',
    name: 'Talep–stok dengesizliği',
    nameEn: 'Demand–stock imbalance',
    weight: 18,
    weightDec: 0.18,
    score: 46.9,
    icon: '⚖️',
    color: '#ea580c',
    colorBg: '#fff7ed',
    colorBorder: '#fdba74',
    colorGradient: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
    subCriteria: [
      { id: 1, code: 'S_D', name: 'Talep düzeyi puanı (15 Aylık Medicare Reçete Sayısı Q_i)', weight: 30, score: 57.8, formula: '100 * ln(1+Q_i) / ln(1+Q_max)' },
      { id: 2, code: 'S_A', name: 'Bulunabilirlik risk puanı (FDA Availability)', weight: 40, score: 43.2, formula: 'Available: 20, Limited: 60, Unavail/Lim: 80, Unavail: 100' },
      { id: 3, code: 'S_N', name: 'Talep artışı / kapasite yetersizliği puanı (Sıkıntı Nedeni)', weight: 30, score: 40.8, formula: 'Talep/Kapasite Nedeni: 100, Diğer Nedenler: 20' }
    ]
  },
  {
    id: 3,
    symbol: 'R₃',
    code: 'R3',
    name: 'Üretici ve tedarikçi yoğunlaşması',
    nameEn: 'Manufacturer/supplier concentration',
    weight: 15,
    weightDec: 0.15,
    score: 50,
    icon: '🏭',
    color: '#7c3aed',
    colorBg: '#f5f3ff',
    colorBorder: '#c4b5fd',
    colorGradient: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
    subCriteria: []
  },
  {
    id: 4,
    symbol: 'R₄',
    code: 'R4',
    name: 'Üretim, hammadde ve kalite kesintileri',
    nameEn: 'Production, raw-material and quality interruptions',
    weight: 15,
    weightDec: 0.15,
    score: 50.0,
    icon: '🧪',
    color: '#db2777',
    colorBg: '#fdf2f8',
    colorBorder: '#f9a8d4',
    colorGradient: 'linear-gradient(135deg, #ec4899 0%, #db2777 100%)',
    subCriteria: [
      { id: 1, code: 'S_4_1', name: 'Hammadde / API sıkıntısı (Aktif veya inaktif girdi temin kesintisi)', weight: 35, score: 50.0, dataStatus: 'available' },
      { id: 2, code: 'S_4_2', name: 'GMP / kalite uyumsuzluğu (İyi Üretim Uygulamaları ve kalite kısıtları)', weight: 30, score: 50.0, dataStatus: 'available' },
      { id: 3, code: 'S_4_3', name: 'Ruhsat / piyasadan çekilme / üretim durdurma (Ruhsat askısı veya terk)', weight: 35, score: 50.0, dataStatus: 'available' }
    ]
  },
  {
    id: 5,
    symbol: 'R₅',
    code: 'R5',
    name: 'Tedarik süresi ve lojistik riskleri',
    nameEn: 'Lead time and logistics',
    weight: 10,
    weightDec: 0.10,
    score: 72.5,
    icon: '🚢',
    color: '#0284c7',
    colorBg: '#f0f9ff',
    colorBorder: '#7dd3fc',
    colorGradient: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)',
    subCriteria: [
      { id: 1, code: 'S_L', name: 'Tedarik süresi göstergesi (Siparişten teslimata geçen süre)', weight: 35, score: 87.3, dataStatus: 'available' },
      { id: 2, code: 'S_V', name: 'Tedarik süresindeki değişkenlik (Teslimat sürelerindeki belirsizlik/sapma)', weight: 25, score: 62.3, dataStatus: 'available' },
      { id: 3, code: 'S_G', name: 'Lojistik gecikme riski (Sevkiyat ve dağıtım kaynaklı aksamalar)', weight: 25, score: 51.0, dataStatus: 'available' },
      { id: 4, code: 'S_B', name: 'Tedarik zinciri bağımlılığı (Tek ülke/güzergâh coğrafi bağımlılığı)', weight: 15, score: 90.5, dataStatus: 'available' }
    ]
  },
  {
    id: 6,
    symbol: 'R₆',
    code: 'R6',
    name: 'İlişkili terapötik gruptaki kıtlıklar',
    nameEn: 'Related therapeutic-group shortages',
    weight: 10,
    weightDec: 0.10,
    score: 50,
    icon: '💊',
    color: '#059669',
    colorBg: '#ecfdf5',
    colorBorder: '#6ee7b7',
    colorGradient: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
    subCriteria: []
  },
  {
    id: 7,
    symbol: 'R₇',
    code: 'R7',
    name: 'Ürün özellikleri ve ikame edilebilirlik',
    nameEn: 'Product characteristics and substitutability',
    weight: 7,
    weightDec: 0.07,
    score: 41.2,
    icon: '🔄',
    color: '#4f46e5',
    colorBg: '#eef2ff',
    colorBorder: '#a5b4fc',
    colorGradient: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
    subCriteria: [
      { id: 1, code: 'S_F', name: 'Dozaj formu ikame riski (Tablet, kapsül, XR/ER, enjeksiyon vb.)', weight: 50, score: 41.9, dataStatus: 'available' },
      { id: 2, code: 'S_D', name: 'Doz ve konsantrasyon özgüllüğü (Doz, mg/mL konsantrasyonu, koruyucusuz sunum)', weight: 30, score: 37.8, dataStatus: 'available' },
      { id: 3, code: 'S_U', name: 'Uygulama yolunun özgüllüğü (Oral, intravenöz, intramüsküler, rektal vb.)', weight: 20, score: 44.8, dataStatus: 'available' }
    ]
  },
  {
    id: 8,
    symbol: 'R₈',
    code: 'R8',
    name: 'Finansal, düzenleyici ve bilgi akışı riskleri',
    nameEn: 'Financial, regulatory and information-flow risks',
    weight: 7,
    weightDec: 0.07,
    score: 52.2,
    icon: '🏛️',
    color: '#d97706',
    colorBg: '#fffbeb',
    colorBorder: '#fcd34d',
    colorGradient: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
    subCriteria: [
      { id: 1, code: 'S_F', name: 'Finansal riskler (Üretici finansal kısıtları, kur baskısı, ekonomik sürdürülebilirlik)', weight: 35, score: 73.1, dataStatus: 'available' },
      { id: 2, code: 'S_R', name: 'Düzenleyici riskler (Ruhsat onay gecikmeleri, mevzuat kotaları, bürokrasi)', weight: 25, score: 61.4, dataStatus: 'available' },
      { id: 3, code: 'S_B', name: 'Bilgi akışı ve veri güvenilirliği (Veri güncelliği, iletişim şeffaflığı, belirsizlik uyarısı)', weight: 40, score: 28.2, dataStatus: 'available' }
    ]
  }
];

let riskCriteriaState = {
  currentOpenCriterionId: null, // null: 8 Buton & Ana Denklem; 1-8: Kriterin İçi
  criteria: JSON.parse(JSON.stringify(defaultRiskCriteriaData))
};

function calculateOverallRiskScores() {
  const criteria = riskCriteriaState.criteria;
  const totalWeightPercent = criteria.reduce((sum, c) => sum + (Number(c.weight) || 0), 0);
  const totalWeightDecimal = totalWeightPercent / 100;
  // R_total = sum( w_dec_i * R_i ) / sum(w_dec_i)
  const weightedSum = criteria.reduce((sum, c) => {
    const wDec = (Number(c.weight) || 0) / 100;
    return sum + (wDec * (Number(c.score) || 0));
  }, 0);
  const rTotal = totalWeightDecimal > 0 ? (weightedSum / totalWeightDecimal) : 0;
  return {
    totalWeightPercent,
    totalWeightDecimal,
    weightedSum,
    rTotal,
    isBalanced: totalWeightPercent === 100
  };
}

function getCriteriaRiskTier(score) {
  if (score >= 60) return { label: 'YÜKSEK RİSK', color: '#ea580c', bg: '#ffedd5', border: '#fed7aa' };
  if (score >= 40) return { label: 'ORTA RİSK', color: '#b45309', bg: '#fef3c7', border: '#fde68a' };
  return { label: 'DÜŞÜK RİSK', color: '#16a34a', bg: '#dcfce7', border: '#86efac' };
}

function enterCriterion(id) {
  riskCriteriaState.currentOpenCriterionId = Number(id);
  riskCriteriaPage();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function leaveCriterion() {
  if (riskCriteriaDrugScoreMode === 'equal' || riskCriteriaDrugScoreMode === 'riskImpact') {
    equalOpenCriterionId = null;
    riskCriteriaEqualPage();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  riskCriteriaState.currentOpenCriterionId = null;
  riskCriteriaPage();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateMainCriterionWeight(id, val) {
  const crit = riskCriteriaState.criteria.find(c => c.id === Number(id));
  if (crit) {
    crit.weight = Math.max(0, Math.min(100, Number(val) || 0));
    crit.weightDec = crit.weight / 100;
    riskCriteriaPage();
  }
}

function updateMainCriterionScore(id, val) {
  const crit = riskCriteriaState.criteria.find(c => c.id === Number(id));
  if (crit) {
    crit.score = Math.max(0, Math.min(100, Number(val) || 0));
    riskCriteriaPage();
  }
}

function addSubCriterion(critId) {
  const crit = riskCriteriaState.criteria.find(c => c.id === Number(critId));
  if (!crit) return;
  const count = crit.subCriteria.length + 1;
  crit.subCriteria.push({
    id: Date.now() + Math.floor(Math.random() * 1000),
    name: `Alt Gösterge S_{${crit.id},${count}}`,
    weight: 0, // a_ij
    score: 50  // S_ij
  });
  distributeSubWeightsEqually(critId, false);
  riskCriteriaPage();
}

function removeSubCriterion(critId, subId) {
  const crit = riskCriteriaState.criteria.find(c => c.id === Number(critId));
  if (!crit) return;
  crit.subCriteria = crit.subCriteria.filter(s => s.id !== Number(subId));
  if (crit.subCriteria.length > 0) {
    distributeSubWeightsEqually(critId, false);
  }
  riskCriteriaPage();
}

function updateSubCriterionName(critId, subId, name) {
  const crit = riskCriteriaState.criteria.find(c => c.id === Number(critId));
  if (!crit) return;
  const sub = crit.subCriteria.find(s => s.id === Number(subId));
  if (sub) {
    sub.name = String(name || '');
  }
}

function updateSubCriterionWeight(critId, subId, weight) {
  const crit = riskCriteriaState.criteria.find(c => c.id === Number(critId));
  if (!crit) return;
  const sub = crit.subCriteria.find(s => s.id === Number(subId));
  if (sub) {
    sub.weight = Math.max(0, Math.min(100, Number(weight) || 0));
    (riskCriteriaDrugScoreMode === 'equal' || riskCriteriaDrugScoreMode === 'riskImpact') ? (location.hash === '#riskcriteriaohal' ? riskCriteriaOhalPage() : riskCriteriaEqualPage()) : riskCriteriaPage();
  }
}

function updateSubCriterionScore(critId, subId, score) {
  const crit = riskCriteriaState.criteria.find(c => c.id === Number(critId));
  if (!crit) return;
  const sub = crit.subCriteria.find(s => s.id === Number(subId));
  if (sub) {
    sub.score = Math.max(0, Math.min(100, Number(score) || 0));
    (riskCriteriaDrugScoreMode === 'equal' || riskCriteriaDrugScoreMode === 'riskImpact') ? (location.hash === '#riskcriteriaohal' ? riskCriteriaOhalPage() : riskCriteriaEqualPage()) : riskCriteriaPage();
  }
}

function distributeSubWeightsEqually(critId, reRender = true) {
  const crit = riskCriteriaState.criteria.find(c => c.id === Number(critId));
  if (!crit || crit.subCriteria.length === 0) return;
  const n = crit.subCriteria.length;
  const baseWeight = Math.floor(100 / n);
  const remainder = 100 - (baseWeight * n);
  crit.subCriteria.forEach((s, idx) => {
    s.weight = idx === 0 ? baseWeight + remainder : baseWeight;
  });
  if (reRender) riskCriteriaPage();
}

function applySubScoreToMainCriterion(critId) {
  const crit = riskCriteriaState.criteria.find(c => c.id === Number(critId));
  if (!crit) return;
  if (crit.subCriteria.length === 0) {
    alert('Bu kriterde henüz alt gösterge tanımlanmadı. Önce "+ Yeni Alt Gösterge Ekle" butonuna basarak alt gösterge ekleyin.');
    return;
  }
  // R_i = [ sum( a_ij * S_ij ) ] / [ sum( a_ij ) ]
  const totalSubW = crit.subCriteria.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
  let computedScore = 0;
  if (totalSubW > 0) {
    const weightedSum = crit.subCriteria.reduce((sum, s) => sum + ((Number(s.weight) || 0) * (Number(s.score) || 0)), 0);
    computedScore = weightedSum / totalSubW;
  } else {
    computedScore = crit.subCriteria.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / crit.subCriteria.length;
  }
  crit.score = Math.round(computedScore * 10) / 10;
  if (typeof alert === 'function') {
    alert(`✓ "${crit.name}" kriteri için S_D tabanlı risk puanı (${crit.symbol} = ${crit.score}/100) ana denkleme başarıyla aktarıldı.`);
  }
  (riskCriteriaDrugScoreMode === 'equal' || riskCriteriaDrugScoreMode === 'riskImpact') ? (location.hash === '#riskcriteriaohal' ? riskCriteriaOhalPage() : riskCriteriaEqualPage()) : riskCriteriaPage();
}

function clearSubCriteriaOfCriterion(critId) {
  const crit = riskCriteriaState.criteria.find(c => c.id === Number(critId));
  if (!crit) return;
  if (confirm(`"${crit.name}" (${crit.symbol}) kriterinin içindeki tüm alt göstergeleri silip içini tamamen boşaltmak istediğinize emin misiniz?`)) {
    crit.subCriteria = [];
    (riskCriteriaDrugScoreMode === 'equal' || riskCriteriaDrugScoreMode === 'riskImpact') ? (location.hash === '#riskcriteriaohal' ? riskCriteriaOhalPage() : riskCriteriaEqualPage()) : riskCriteriaPage();
  }
}

function resetAllCriteriaWeightsToDefault() {
  defaultRiskCriteriaData.forEach(def => {
    const current = riskCriteriaState.criteria.find(c => c.id === def.id);
    if (current) {
      current.weight = def.weight;
      current.weightDec = def.weightDec;
    }
  });
  riskCriteriaPage();
}

function setAllCriteriaScoresValue(val) {
  riskCriteriaState.criteria.forEach(c => {
    c.score = val;
  });
  riskCriteriaPage();
}

function exportRiskCriteriaMatrixCSV() {
  const headers = ['Değişken (R_i)', 'Anlamı / Kriter Adı (TR)', 'İngilizce Adı (EN)', 'Ağırlık Yüzdesi (%)', 'Ağırlık Ondalık (w_i)', 'Mevcut Risk Puanı (R_i, 0-100)', 'Ağırlıklı Katkı (w_i * R_i)'];
  const rows = riskCriteriaState.criteria.map(c => {
    const wDec = (c.weight / 100).toFixed(2);
    const contrib = ((c.weight / 100) * c.score).toFixed(2);
    return [
      c.code,
      `"${(c.name || '').replace(/"/g, '""')}"`,
      `"${(c.nameEn || '').replace(/"/g, '""')}"`,
      `%${c.weight}`,
      wDec,
      c.score,
      contrib
    ].join(';');
  });

  const { totalWeightPercent, totalWeightDecimal, rTotal } = calculateOverallRiskScores();
  const summaryRow = ['R_total', 'TOPLAM İLAÇ KITLIĞI RİSK PUANI', '', `%${totalWeightPercent}`, totalWeightDecimal.toFixed(2), Math.round(rTotal), rTotal.toFixed(2)];

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows, summaryRow.join(';')].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dsrds_risk_denklemi_kriterleri_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ==========================================================================
// 400 YEŞİL REÇETELİ İLAÇ (V2 KAPSAMI) - RİSK ANALİZ VERİ KÜMESİ SİSTEMİ
// ==========================================================================
let riskCriteriaDrugQuery = '';
let riskCriteriaDrugRiskFilter = '';
let riskCriteriaDrugStatusFilter = '';
let riskCriteriaDrugPage = 1;
let riskCriteriaDrugPageSize = 25;
let riskCriteriaSelectedDrugId = null;
let riskCriteriaFdaLoading = false;
let riskCriteriaDrugSort = 'desc';

async function ensureV2FdaDataLoaded() {
  if (!v2FdaRecordsCache || v2FdaRecordsCache.length < 1500) {
    try {
      const staticRes = await fetch('fda_shortages_records.json?v=1.0.33').then(r => r.json());
      if (Array.isArray(staticRes) && staticRes.length >= 1500) {
        v2FdaRecordsCache = staticRes;
      }
    } catch (e) {
      console.warn('FDA static fetch failed, falling back to API:', e);
      try {
        const dt = await api('/api/records?source=Drug%20Shortages&limit=2000');
        if (dt && Array.isArray(dt.rows)) v2FdaRecordsCache = dt.rows;
      } catch {}
    }
  }
  if (!v2MedicareCache) {
    try {
      const medData = await fetch('medicare_spending_compact.json?v=1.0.31').then(r => r.json());
      if (medData && typeof medData === 'object') v2MedicareCache = medData;
    } catch {}
  }
}

// ==========================================================================
// R1 (ÖNCEKİ KITLIKLAR VE SÜREKLİLİK) HESAPLAMA & S_D NORMALİZASYON SİSTEMİ
// Alt Kriter: S_D (%100, hesaplanabilir)
// D_i = Son Güncelleme - İlk İlan (gün)
// S_D = 100 * (D_i / D_max), D_max = 5378 gün (~14.7 yıl)
// R_1 = S_D
// ==========================================================================
let r1DrugFilterState = {
  query: '',
  tierFilter: 'all',
  page: 1,
  pageSize: 15
};

function calculateDrugR1Duration(r, customDMax = null) {
  const initDateStr = r.initialDate || (r.raw_json && (r.raw_json.initial_posting_date || r.raw_json['Initial posting date'])) || '';
  const updateDateStr = r.updateDate || (r.raw_json && (r.raw_json.update_date || r.raw_json['Update date'])) || '';
  
  const initTime = Date.parse(initDateStr);
  const updateTime = Date.parse(updateDateStr);
  const hasValidDates = !isNaN(initTime) && !isNaN(updateTime);
  
  const diffDays = hasValidDates ? Math.max(0, Math.round((updateTime - initTime) / (1000 * 60 * 60 * 24))) : 0;
  const dMax = customDMax || 5378;
  const sdScore = dMax > 0 ? Math.min(100, Math.max(0, Math.round((100 * diffDays / dMax) * 10) / 10)) : 0;
  
  let level = 'Düşük';
  let tierKey = 'dusuk';
  let color = '#16a34a';
  let bg = '#dcfce7';
  let border = '#86efac';
  let badgeBg = '#dcfce7';
  let badgeColor = '#166534';
  
  if (sdScore >= 80) {
    level = 'Kritik'; tierKey = 'kritik';
    color = '#dc2626'; bg = '#fee2e2'; border = '#fca5a5'; badgeBg = '#fee2e2'; badgeColor = '#991b1b';
  } else if (sdScore >= 60) {
    level = 'Çok Yüksek'; tierKey = 'cokYuksek';
    color = '#ea580c'; bg = '#ffedd5'; border = '#fed7aa'; badgeBg = '#ffedd5'; badgeColor = '#9a3412';
  } else if (sdScore >= 40) {
    level = 'Yüksek'; tierKey = 'yuksek';
    color = '#d97706'; bg = '#fef3c7'; border = '#fde68a'; badgeBg = '#fef3c7'; badgeColor = '#92400e';
  } else if (sdScore >= 20) {
    level = 'Orta'; tierKey = 'orta';
    color = '#0284c7'; bg = '#e0f2fe'; border = '#bae6fd'; badgeBg = '#e0f2fe'; badgeColor = '#075985';
  }
  
  const years = (diffDays / 365.25).toFixed(1);
  return {
    initDateStr,
    updateDateStr,
    hasValidDates,
    diffDays,
    years,
    sdScore,
    dMax,
    level,
    tierKey,
    color,
    bg,
    border,
    badgeBg,
    badgeColor
  };
}

function getR1DistributionStats() {
  const records = getV2Green400Records();
  let maxDays = 0;
  let maxDrug = null;
  let sumDays = 0;
  let sumSd = 0;
  
  records.forEach(r => {
    const res = calculateDrugR1Duration(r, 1);
    if (res.diffDays > maxDays) {
      maxDays = res.diffDays;
      maxDrug = r;
    }
    sumDays += res.diffDays;
  });
  
  const dMax = maxDays || 5378;
  
  const tiers = [
    { key: 'kritik', label: 'Kritik (80–100 Puan)', minScore: 80, maxScore: 100, count: 0, color: '#dc2626', bg: '#fee2e2', border: '#fca5a5', yearsRange: '≥ 11.8 Yıl' },
    { key: 'cokYuksek', label: 'Çok Yüksek (60–79.9 Puan)', minScore: 60, maxScore: 79.9, count: 0, color: '#ea580c', bg: '#ffedd5', border: '#fed7aa', yearsRange: '8.8 – 11.8 Yıl' },
    { key: 'yuksek', label: 'Yüksek (40–59.9 Puan)', minScore: 40, maxScore: 59.9, count: 0, color: '#d97706', bg: '#fef3c7', border: '#fde68a', yearsRange: '5.9 – 8.8 Yıl' },
    { key: 'orta', label: 'Orta (20–39.9 Puan)', minScore: 20, maxScore: 39.9, count: 0, color: '#0284c7', bg: '#e0f2fe', border: '#bae6fd', yearsRange: '2.9 – 5.9 Yıl' },
    { key: 'dusuk', label: 'Düşük (< 20 Puan)', minScore: 0, maxScore: 19.9, count: 0, color: '#16a34a', bg: '#dcfce7', border: '#86efac', yearsRange: '< 2.9 Yıl' }
  ];
  
  records.forEach(r => {
    const res = calculateDrugR1Duration(r, dMax);
    sumSd += res.sdScore;
    if (res.sdScore >= 80) tiers[0].count++;
    else if (res.sdScore >= 60) tiers[1].count++;
    else if (res.sdScore >= 40) tiers[2].count++;
    else if (res.sdScore >= 20) tiers[3].count++;
    else tiers[4].count++;
  });
  
  const total = records.length;
  const avgDays = total > 0 ? Math.round(sumDays / total) : 0;
  const avgSd = total > 0 ? Math.round((sumSd / total) * 10) / 10 : 0;
  
  return {
    total,
    dMax,
    maxDrug,
    avgDays,
    avgYears: (avgDays / 365.25).toFixed(1),
    avgSd,
    tiers
  };
}

function handleR1DrugSearch(val) {
  r1DrugFilterState.query = val;
  r1DrugFilterState.page = 1;
  riskCriteriaPage();
}

function handleR1TierFilter(tier) {
  r1DrugFilterState.tierFilter = tier;
  r1DrugFilterState.page = 1;
  riskCriteriaPage();
}

function handleR1DrugPage(p) {
  r1DrugFilterState.page = Math.max(1, p);
  riskCriteriaPage();
}

function applySingleDrugR1ToCriterion(drugId) {
  const records = getV2Green400Records();
  const d = records.find(r => String(r.id) === String(drugId));
  if (!d) return;

  const res = calculateDrugR1Duration(d);
  const c1 = riskCriteriaState.criteria.find(item => item.id === 1);
  if (c1) {
    c1.score = res.sdScore;
    if (c1.subCriteria && c1.subCriteria.length > 0) {
      const subD = c1.subCriteria.find(s => s.code === 'S_D' || s.id === 1);
      if (subD) subD.score = res.sdScore;
    }
  }
  riskCriteriaSelectedDrugId = d.id;
  riskCriteriaPage();

  const drugName = d.generic_name || d.brand_name || 'Seçilen İlaç';
  if (typeof alert === 'function') {
    alert(`✓ "${drugName}" ilacının kıtlık kayıt süresi (${res.diffDays} gün / ${res.years} yıl) baz alınarak S_D = R₁ puanı ${res.sdScore}/100 (${res.level}) olarak atandı!`);
  }
}

function applyCollectiveR1ToCriterion() {
  const stats = getR1DistributionStats();
  const c1 = riskCriteriaState.criteria.find(item => item.id === 1);
  if (c1) {
    c1.score = stats.avgSd;
    if (c1.subCriteria && c1.subCriteria.length > 0) {
      const subD = c1.subCriteria.find(s => s.code === 'S_D' || s.id === 1);
      if (subD) subD.score = stats.avgSd;
    }
  }
  riskCriteriaPage();
  if (typeof alert === 'function') {
    alert(`✓ 400 yeşil reçeteli ilacın ortalama kayıt süresi göstergesi (S_D = R₁: ${stats.avgSd}/100, ortalama ${stats.avgDays} gün) R₁ kriterine aktarıldı!`);
  }
}

// ==========================================================================
// R2 (TALEP–STOK DENGESİZLİĞİ) RESMİ 3 ALT BİLEŞENLİ HESAPLAMA SİSTEMİ
// S_D: Talep düzeyi puanı (%30, 15 aylık Medicare reçete sayısı log normalizasyonu)
//      S_D = 100 * ln(1 + Q_i) / ln(1 + Q_max), Q_max = 10,757,524 (Clonazepam)
// S_A: Bulunabilirlik risk puanı (%40, FDA Availability)
//      Available: 20, Limited Availability: 60, Unavailable / Limited: 80, Unavailable: 100
// S_N: Talep artışı / kapasite yetersizliği puanı (%30, Sıkıntı Nedeni)
//      Bu neden açıkça belirtilmiş: 100, Başka bir neden belirtilmiş: 20 (taban), Boş/belirsiz: 0
// R_2 = 0.30 * S_D + 0.40 * S_A + 0.30 * S_N
// ==========================================================================
let r2DrugFilterState = {
  query: '',
  tierFilter: 'all',
  page: 1,
  pageSize: 15
};

function calculateDrugR2Score(r, customMaxQ = null) {
  // 1. S_D: 15 aylık Medicare reçete sayısı log normalizasyonu
  const m = getMedicareDataMatch(r);
  const rawClaims = (m && m.claims !== undefined && m.claims !== null) ? Number(m.claims) : null;
  const isMissingClaims = (rawClaims === null || isNaN(rawClaims) || rawClaims <= 0);
  const claims = (!isMissingClaims && rawClaims > 0) ? rawClaims : 0;
  const maxQ = customMaxQ || 10757524;
  const lnMaxQ = Math.log(1 + maxQ);
  const sdScore = (lnMaxQ > 0 && claims > 0) ? Math.min(100, Math.max(0, Math.round((100 * Math.log(1 + claims) / lnMaxQ) * 10) / 10)) : 0;

  // 2. S_A: FDA bulunabilirlik durumu
  const av = (r.availability || '').toLowerCase().trim();
  let saScore = 20;
  let saLabel = 'Available';
  let saLevel = 'Düşük';
  if (av === 'unavailable') {
    saScore = 100; saLabel = 'Unavailable'; saLevel = 'Kritik';
  } else if (av.includes('unavailable') || av.includes('limited / unavailable') || av.includes('unavailable / limited')) {
    saScore = 80; saLabel = 'Unavailable / Limited'; saLevel = 'Yüksek';
  } else if (av.includes('limited')) {
    saScore = 60; saLabel = 'Limited Availability'; saLevel = 'Orta-Yüksek';
  } else {
    saScore = 20; saLabel = 'Available'; saLevel = 'Düşük';
  }

  // 3. S_N: Talep artışı / kapasite yetersizliği sıkıntı nedeni
  const rz = (r.shortage_reason || r.reasonText || '').toLowerCase().trim();
  let snScore = 20;
  let snLabel = 'Başka Sıkıntı Nedeni (Taban)';
  let snStatus = 'other';
  if (!rz) {
    snScore = 0; snLabel = 'Eksik Veri'; snStatus = 'empty';
  } else if (rz.includes('talep') || rz.includes('demand') || rz.includes('kapasite') || rz.includes('capacity')) {
    snScore = 100; snLabel = 'Talep Artışı / Kapasite Yetersizliği'; snStatus = 'demand';
  } else {
    snScore = 20; snLabel = 'Başka Sıkıntı Nedeni'; snStatus = 'other';
  }

  // 4. Nihai R_2 = 0.30 * S_D + 0.40 * S_A + 0.30 * S_N
  const rawScore = (0.30 * sdScore) + (0.40 * saScore) + (0.30 * snScore);
  const score = Math.min(100, Math.max(0, Math.round(rawScore * 10) / 10));

  let level = 'Düşük';
  let tierKey = 'dusuk';
  let color = '#16a34a';
  let bg = '#dcfce7';
  let border = '#86efac';
  let badgeBg = '#dcfce7';
  let badgeColor = '#166534';

  if (score >= 80) {
    level = 'Kritik'; tierKey = 'kritik';
    color = '#dc2626'; bg = '#fee2e2'; border = '#fca5a5'; badgeBg = '#fee2e2'; badgeColor = '#991b1b';
  } else if (score >= 60) {
    level = 'Çok Yüksek'; tierKey = 'cokYuksek';
    color = '#ea580c'; bg = '#ffedd5'; border = '#fed7aa'; badgeBg = '#ffedd5'; badgeColor = '#9a3412';
  } else if (score >= 40) {
    level = 'Yüksek'; tierKey = 'yuksek';
    color = '#d97706'; bg = '#fef3c7'; border = '#fde68a'; badgeBg = '#fef3c7'; badgeColor = '#92400e';
  } else if (score >= 20) {
    level = 'Orta'; tierKey = 'orta';
    color = '#0284c7'; bg = '#e0f2fe'; border = '#bae6fd'; badgeBg = '#e0f2fe'; badgeColor = '#075985';
  }

  return {
    claims,
    rawClaims,
    isMissingClaims,
    hasClaimsData: !isMissingClaims,
    claimsDisplay: isMissingClaims ? 'Eksik Veri' : formatMedicareClaims(claims),
    sdScore,
    sdLabel: isMissingClaims ? 'Eksik Veri (0)' : `${sdScore}/100`,
    sdStatus: isMissingClaims ? 'missing' : 'available',
    saScore,
    saLabel,
    saLevel,
    snScore,
    snLabel,
    snStatus,
    rawScore,
    score,
    level,
    tierKey,
    color,
    bg,
    border,
    badgeBg,
    badgeColor
  };
}

function getR2DistributionStats() {
  const records = getV2Green400Records();
  let maxQ = 0;
  let maxQDrug = null;
  let sumSd = 0;
  let sumSa = 0;
  let sumSn = 0;
  let sumR2 = 0;
  let missingClaimsCount = 0;
  let availableClaimsCount = 0;

  records.forEach(r => {
    const m = getMedicareDataMatch(r);
    const q = (m && m.claims) ? Number(m.claims) : 0;
    if (q > maxQ) {
      maxQ = q;
      maxQDrug = r;
    }
  });

  const safeMaxQ = maxQ || 10757524;

  const tiers = [
    { key: 'kritik', label: 'Kritik Risk (80–100 Puan)', minScore: 80, maxScore: 100, count: 0, color: '#dc2626', bg: '#fee2e2', border: '#fca5a5' },
    { key: 'cokYuksek', label: 'Çok Yüksek (60–79.9 Puan)', minScore: 60, maxScore: 79.9, count: 0, color: '#ea580c', bg: '#ffedd5', border: '#fed7aa' },
    { key: 'yuksek', label: 'Yüksek (40–59.9 Puan)', minScore: 40, maxScore: 59.9, count: 0, color: '#d97706', bg: '#fef3c7', border: '#fde68a' },
    { key: 'orta', label: 'Orta (20–39.9 Puan)', minScore: 20, maxScore: 39.9, count: 0, color: '#0284c7', bg: '#e0f2fe', border: '#bae6fd' },
    { key: 'dusuk', label: 'Düşük (< 20 Puan)', minScore: 0, maxScore: 19.9, count: 0, color: '#16a34a', bg: '#dcfce7', border: '#86efac' }
  ];

  let demandReasonCount = 0;
  let otherReasonCount = 0;
  let availableCount = 0;
  let limitedCount = 0;
  let unavailLimitedCount = 0;
  let unavailableCount = 0;

  records.forEach(r => {
    const res = calculateDrugR2Score(r, safeMaxQ);
    sumSd += res.sdScore;
    sumSa += res.saScore;
    sumSn += res.snScore;
    sumR2 += res.score;

    if (res.isMissingClaims) missingClaimsCount++;
    else availableClaimsCount++;

    if (res.score >= 80) tiers[0].count++;
    else if (res.score >= 60) tiers[1].count++;
    else if (res.score >= 40) tiers[2].count++;
    else if (res.score >= 20) tiers[3].count++;
    else tiers[4].count++;

    if (res.snStatus === 'demand') demandReasonCount++;
    else otherReasonCount++;

    if (res.saScore === 100) unavailableCount++;
    else if (res.saScore === 80) unavailLimitedCount++;
    else if (res.saScore === 60) limitedCount++;
    else availableCount++;
  });

  const total = records.length;
  const avgSd = total > 0 ? Math.round((sumSd / total) * 10) / 10 : 0;
  const avgSa = total > 0 ? Math.round((sumSa / total) * 10) / 10 : 0;
  const avgSn = total > 0 ? Math.round((sumSn / total) * 10) / 10 : 0;
  const avgR2 = total > 0 ? Math.round((sumR2 / total) * 10) / 10 : 0;

  return {
    total,
    maxQ: safeMaxQ,
    maxQDrug,
    avgSd,
    avgSa,
    avgSn,
    avgR2,
    tiers,
    missingClaimsCount,
    availableClaimsCount,
    demandReasonCount,
    otherReasonCount,
    availableCount,
    limitedCount,
    unavailLimitedCount,
    unavailableCount
  };
}

function handleR2DrugSearch(val) {
  r2DrugFilterState.query = val;
  r2DrugFilterState.page = 1;
  riskCriteriaPage();
}

function handleR2TierFilter(tier) {
  r2DrugFilterState.tierFilter = tier;
  r2DrugFilterState.page = 1;
  riskCriteriaPage();
}

function handleR2DrugPage(p) {
  r2DrugFilterState.page = Math.max(1, p);
  riskCriteriaPage();
}

function applySingleDrugR2ToCriterion(drugId) {
  const records = getV2Green400Records();
  const d = records.find(r => String(r.id) === String(drugId));
  if (!d) return;

  const res = calculateDrugR2Score(d);
  const c2 = riskCriteriaState.criteria.find(item => item.id === 2);
  if (c2) {
    c2.score = res.score;
    if (c2.subCriteria && c2.subCriteria.length >= 3) {
      c2.subCriteria[0].score = res.sdScore;
      c2.subCriteria[0].dataStatus = res.isMissingClaims ? 'insufficient' : 'available';
      c2.subCriteria[1].score = res.saScore;
      c2.subCriteria[2].score = res.snScore;
    }
  }
  riskCriteriaSelectedDrugId = d.id;
  riskCriteriaPage();

  const drugName = d.generic_name || d.brand_name || 'Seçilen İlaç';
  const sdMsg = res.isMissingClaims ? 'S_D: 0 (⚠️ Reçete Miktarı Eksik Veri)' : `S_D: ${res.sdScore}`;
  if (typeof alert === 'function') {
    alert(`✓ "${drugName}" ilacının talep–stok parametreleri (${sdMsg}, S_A: ${res.saScore}, S_N: ${res.snScore}) baz alınarak R₂ Puanı ${res.score}/100 (${res.level}) olarak atandı ve ana denkleme aktarıldı.`);
  }
}

function applyCollectiveR2ToCriterion() {
  const stats = getR2DistributionStats();
  const c2 = riskCriteriaState.criteria.find(item => item.id === 2);
  if (c2) {
    c2.score = stats.avgR2;
    if (c2.subCriteria && c2.subCriteria.length >= 3) {
      c2.subCriteria[0].score = stats.avgSd;
      c2.subCriteria[1].score = stats.avgSa;
      c2.subCriteria[2].score = stats.avgSn;
    }
  }
  riskCriteriaPage();
  if (typeof alert === 'function') {
    alert(`✓ 400 yeşil reçeteli ilacın ağırlıklı ortalama talep–stok dengesizliği risk puanı (R₂: ${stats.avgR2}/100 · S_D: ${stats.avgSd}, S_A: ${stats.avgSa}, S_N: ${stats.avgSn}) ana denkleme başarıyla aktarıldı!`);
  }
}

// ==========================================================================
// R3 (ÜRETİCİ VE TEDARİKÇİ YOĞUNLAŞMASI) ÖZEL HESAPLAMA & DAĞILIM SİSTEMİ
// ==========================================================================
let r3DrugFilterState = {
  query: '',
  tierFilter: 'all',
  page: 1,
  pageSize: 15
};

function getR3DistributionStats() {
  const records = getV2Green400Records();
  const tiers = R3_SCORING_TIERS.map(t => ({
    ...t,
    count: 0,
    percent: 0,
    weightedSum: 0
  }));
  let totalScoreSum = 0;

  records.forEach(r => {
    const alts = getAlternativeManufacturers(r);
    const c = alts ? alts.length : 0;
    const r3 = calculateR3FromAlternativeCount(c);
    totalScoreSum += r3.score;

    const t = tiers.find(item => {
      if (item.max === 9999) return c >= item.min;
      return c >= item.min && c <= item.max;
    });
    if (t) t.count++;
  });

  const total = records.length;
  const weightedAvg = total > 0 ? (totalScoreSum / total) : 0;
  tiers.forEach(t => {
    t.percent = total > 0 ? ((t.count / total) * 100) : 0;
    t.weightedSum = t.count * t.score;
  });

  return {
    total,
    tiers,
    totalScoreSum,
    weightedAvg,
    roundedAvg: Math.round(weightedAvg * 10) / 10
  };
}

function handleR3DrugSearch(val) {
  r3DrugFilterState.query = val;
  r3DrugFilterState.page = 1;
  riskCriteriaPage();
}

function handleR3TierFilter(tier) {
  r3DrugFilterState.tierFilter = tier;
  r3DrugFilterState.page = 1;
  riskCriteriaPage();
}

function handleR3DrugPage(p) {
  r3DrugFilterState.page = Math.max(1, p);
  riskCriteriaPage();
}

function applySingleDrugR3ToCriterion(drugId) {
  const records = getV2Green400Records();
  const d = records.find(r => String(r.id) === String(drugId));
  if (!d) return;

  const alts = getAlternativeManufacturers(d);
  const count = alts ? alts.length : 0;
  const r3 = calculateR3FromAlternativeCount(count);

  const c3 = riskCriteriaState.criteria.find(item => item.id === 3);
  if (c3) {
    c3.score = r3.score;
  }
  riskCriteriaSelectedDrugId = d.id;
  riskCriteriaPage();

  const drugName = d.generic_name || d.brand_name || 'Seçilen İlaç';
  if (typeof alert === 'function') {
    alert(`✓ "${drugName}" ilacının alternatif üretici sayısı (${count}) baz alınarak R₃ Puanı ${r3.score}/100 (${r3.level}) olarak atandı ve ana denkleme aktarıldı.`);
  }
}

function applyCollectiveR3ToCriterion() {
  const stats = getR3DistributionStats();
  const c3 = riskCriteriaState.criteria.find(item => item.id === 3);
  if (c3) {
    c3.score = stats.roundedAvg;
  }
  riskCriteriaPage();
  if (typeof alert === 'function') {
    alert(`✓ 400 yeşil reçeteli ilacın alternatif üretici dağılımına dayalı ağırlıklı ortalama R₃ Puanı (${stats.roundedAvg}/100) ana denkleme başarıyla aktarıldı!`);
  }
}

// ==========================================================================
// R4 (ÜRETİM, HAMMADDE VE KALİTE KESİNTİLERİ) ÖZEL HESAPLAMA & DAĞILIM SİSTEMİ
// Kapsam İçi (Hammadde/API, GMP/Kalite, Ruhsat/Çekilme/Üretim): 100 Puan
// Kapsam Dışı Diğer Neden (Lojistik, Talep, Diğer): 20 Puan
// Boş / Belirsiz / Sınıflandırılamayan: 0 Puan (⚠️ Eksik Veri Uyarısı)
// ==========================================================================
function calculateDrugR4Score(r) {
  const raw = (r.shortage_reason || r.reasonText || '').trim();
  const low = raw.toLowerCase();

  // 1. Eksik Veri Kontrolü (Boş, Belirtilmemiş veya tanımsız)
  if (!raw || low.includes('belirtilmemiş') || low === 'unknown' || low === 'boş' || low === '—' || low === '-') {
    return {
      score: 0,
      rawScore: 0,
      status: 'missing', // 'in_scope' | 'other' | 'missing'
      isMissing: true,
      categoryKey: 'missing',
      categoryTitle: 'Eksik / Belirsiz Veri',
      badgeLabel: '⚠️ Eksik Veri',
      reasonDisplay: raw || 'Belirtilmemiş (Kriz Nedeni Eksik)',
      level: 'Eksik Veri',
      tierKey: 'missing',
      color: '#b45309',
      bg: '#fffbeb',
      border: '#fde68a',
      badgeBg: '#fef3c7',
      badgeColor: '#92400e'
    };
  }

  // 2. Kapsama Giren Nedenler (100 Puan)
  // a) Hammadde / API Sıkıntısı
  const isApi = low.includes('active ingredient') || low.includes('inactive ingredient') || low.includes('api delay') || low.includes('api sıkıntısı') || low.includes('hammadde');
  // b) GMP / Kalite Uyumsuzluğu
  const isGmp = low.includes('good manufacturing practice') || low.includes('gmp') || low.includes('quality') || low.includes('kalite');
  // c) Ruhsat / Piyasadan Çekilme / Üretim Kesintisi (Discontinuation, Regulatory, Manufacturing delay)
  const isRegDiscon = low.includes('discontinu') || low.includes('regulatory') || low.includes('manufacturing delay') || low.includes('piyasadan çekilme') || low.includes('ruhsat') || low.includes('üretim');

  if (isApi || isGmp || isRegDiscon) {
    let subCat = 'Hammadde / API Sıkıntısı';
    let subKey = 'api';
    if (isGmp) {
      subCat = 'GMP / Kalite Uyumsuzluğu';
      subKey = 'gmp';
    } else if (isRegDiscon && !isApi) {
      if (low.includes('manufacturing delay') || low.includes('üretim')) {
        subCat = 'Üretim Kesintisi / Gecikmesi';
        subKey = 'mfg_delay';
      } else if (low.includes('regulatory') || low.includes('ruhsat')) {
        subCat = 'Ruhsat Gecikmesi';
        subKey = 'regulatory';
      } else {
        subCat = 'Ruhsat / Piyasadan Çekilme';
        subKey = 'discontinuation';
      }
    }

    return {
      score: 100,
      rawScore: 100,
      status: 'in_scope',
      isMissing: false,
      categoryKey: subKey,
      categoryTitle: subCat,
      badgeLabel: subCat,
      reasonDisplay: raw,
      level: 'Kritik Risk (100 Puan)',
      tierKey: 'in_scope',
      color: '#be123c',
      bg: '#fff1f2',
      border: '#fecdd3',
      badgeBg: '#fee2e2',
      badgeColor: '#9f1239'
    };
  }

  // 3. Başka bir sıkıntı nedeni belirtilmiş ve R4 kapsamına girmediği biliniyor (20 Puan)
  let otherCat = 'Kapsam Dışı Diğer Neden';
  let otherKey = 'other';
  if (low.includes('shipping') || low.includes('lojistik') || low.includes('nakliye')) {
    otherCat = 'Sevkiyat / Lojistik Gecikmesi (R₅ Kapsamı)';
    otherKey = 'shipping';
  } else if (low.includes('demand') || low.includes('talep')) {
    otherCat = 'Talep Artışı Şoku (R₂ Kapsamı)';
    otherKey = 'demand';
  }

  return {
    score: 20,
    rawScore: 20,
    status: 'other',
    isMissing: false,
    categoryKey: otherKey,
    categoryTitle: otherCat,
    badgeLabel: otherCat,
    reasonDisplay: raw,
    level: 'Düşük-Orta Taban Risk (20 Puan)',
    tierKey: 'other',
    color: '#0369a1',
    bg: '#f0f9ff',
    border: '#bae6fd',
    badgeBg: '#e0f2fe',
    badgeColor: '#0369a1'
  };
}

let r4DrugFilterState = {
  query: '',
  scopeFilter: 'all', // 'all', 'in_scope', 'other', 'missing'
  page: 1,
  pageSize: 15
};

function getR4DistributionStats() {
  const records = getV2Green400Records();
  let inScopeCount = 0;
  let otherCount = 0;
  let missingCount = 0;
  let scoreSum = 0;

  const subCounts = {
    api: 0,
    mfg_delay: 0,
    reg_discon: 0,
    gmp: 0,
    shipping: 0,
    demand: 0,
    other: 0,
    missing: 0
  };

  records.forEach(r => {
    const res = calculateDrugR4Score(r);
    scoreSum += res.score;
    if (res.status === 'in_scope') {
      inScopeCount++;
      if (res.categoryKey === 'api') subCounts.api++;
      else if (res.categoryKey === 'mfg_delay') subCounts.mfg_delay++;
      else if (res.categoryKey === 'gmp') subCounts.gmp++;
      else subCounts.reg_discon++;
    } else if (res.status === 'other') {
      otherCount++;
      if (res.categoryKey === 'shipping') subCounts.shipping++;
      else if (res.categoryKey === 'demand') subCounts.demand++;
      else subCounts.other++;
    } else {
      missingCount++;
      subCounts.missing++;
    }
  });

  const total = records.length || 400;
  const rawAvg = total > 0 ? (scoreSum / total) : 50.0;
  const avgR4 = Math.round(rawAvg * 10) / 10;

  return {
    total,
    inScopeCount,
    otherCount,
    missingCount,
    avgR4,
    subCounts,
    tiers: [
      { key: 'in_scope', label: 'R₄ Kapsamında (100 Puan)', count: inScopeCount, color: '#be123c', bg: '#fee2e2', border: '#fca5a5' },
      { key: 'other', label: 'Kapsam Dışı Nedenler (20 Puan)', count: otherCount, color: '#0369a1', bg: '#e0f2fe', border: '#bae6fd' },
      { key: 'missing', label: '⚠️ Eksik / Belirsiz Veri', count: missingCount, color: '#b45309', bg: '#fef3c7', border: '#fde68a' }
    ]
  };
}

function handleR4DrugSearch(q) {
  r4DrugFilterState.query = q || '';
  r4DrugFilterState.page = 1;
  riskCriteriaPage();
}

function handleR4ScopeFilter(scope) {
  r4DrugFilterState.scopeFilter = scope;
  r4DrugFilterState.page = 1;
  riskCriteriaPage();
}

function handleR4DrugPage(p) {
  r4DrugFilterState.page = Math.max(1, p);
  riskCriteriaPage();
}

function applySingleDrugR4ToCriterion(drugId) {
  const records = getV2Green400Records();
  const d = records.find(r => String(r.id) === String(drugId));
  if (!d) return;

  const res = calculateDrugR4Score(d);
  const c4 = riskCriteriaState.criteria.find(item => item.id === 4);
  if (c4) {
    c4.score = res.score;
    if (c4.subCriteria && c4.subCriteria.length >= 3) {
      if (res.isMissing) {
        c4.subCriteria[0].score = 0;
        c4.subCriteria[0].dataStatus = 'insufficient';
        c4.subCriteria[1].score = 0;
        c4.subCriteria[1].dataStatus = 'insufficient';
        c4.subCriteria[2].score = 0;
        c4.subCriteria[2].dataStatus = 'insufficient';
      } else if (res.status === 'in_scope') {
        c4.subCriteria[0].score = (res.categoryKey === 'api') ? 100 : 20;
        c4.subCriteria[0].dataStatus = 'available';
        c4.subCriteria[1].score = (res.categoryKey === 'gmp') ? 100 : 20;
        c4.subCriteria[1].dataStatus = 'available';
        c4.subCriteria[2].score = (res.categoryKey === 'mfg_delay' || res.categoryKey === 'regulatory' || res.categoryKey === 'discontinuation') ? 100 : 20;
        c4.subCriteria[2].dataStatus = 'available';
      } else {
        c4.subCriteria[0].score = 20;
        c4.subCriteria[0].dataStatus = 'available';
        c4.subCriteria[1].score = 20;
        c4.subCriteria[1].dataStatus = 'available';
        c4.subCriteria[2].score = 20;
        c4.subCriteria[2].dataStatus = 'available';
      }
    }
  }
  riskCriteriaSelectedDrugId = d.id;
  riskCriteriaPage();

  const drugName = d.generic_name || d.brand_name || 'Seçilen İlaç';
  const statusNote = res.isMissing ? '⚠️ Kriz Nedeni Eksik Veri (0 Puan)' : `${res.categoryTitle} (${res.score} Puan)`;
  if (typeof alert === 'function') {
    alert(`✓ "${drugName}" ilacının kriz gerekçesi (${statusNote}) baz alınarak R₄ Puanı ${res.score}/100 (${res.level}) olarak atandı ve ana denkleme aktarıldı.`);
  }
}

function applyCollectiveR4ToCriterion() {
  const stats = getR4DistributionStats();
  const c4 = riskCriteriaState.criteria.find(item => item.id === 4);
  if (c4) {
    c4.score = stats.avgR4;
    if (c4.subCriteria && c4.subCriteria.length >= 3) {
      c4.subCriteria[0].score = stats.avgR4;
      c4.subCriteria[0].dataStatus = 'available';
      c4.subCriteria[1].score = stats.avgR4;
      c4.subCriteria[1].dataStatus = 'available';
      c4.subCriteria[2].score = stats.avgR4;
      c4.subCriteria[2].dataStatus = 'available';
    }
  }
  riskCriteriaPage();
  if (typeof alert === 'function') {
    alert(`✓ 400 yeşil reçeteli ilacın üretim/hammadde/kalite kriz gerekçelerine dayalı ağırlıklı ortalama R₄ Puanı (${stats.avgR4}/100) ana denkleme başarıyla aktarıldı!`);
  }
}

// ==========================================================================
// R5 (TEDARİK SÜRESİ VE LOJİSTİK RİSKLERİ) ÖZEL HESAPLAMA & DAĞILIM SİSTEMİ
// Alt Bileşenler:
// S_L: Tedarik Süresi (%35)
// S_V: Tedarik Süresindeki Değişkenlik (%25)
// S_G: Lojistik Gecikme Riski (%25)
// S_B: Tedarik Zinciri Bağımlılığı (%15)
// Formül: R_5 = 0.35 S_L + 0.25 S_V + 0.25 S_G + 0.15 S_B
// ==========================================================================
function calculateDrugR5Score(r) {
  const isImport = (r.greenData && r.greenData.origin && r.greenData.origin.includes('İTHAL')) || false;
  const isZeroLocal = Boolean(r.greenData && r.greenData.localEquivCount === 0);
  const presLow = (r.presentation || '').toLowerCase();
  const isSterileOrCold = presLow.includes('injection') || presLow.includes('enjeksiyon') || presLow.includes('ampul') || presLow.includes('vial') || presLow.includes('solution') || presLow.includes('infusion') || presLow.includes('şırınga') || presLow.includes('syringe');

  const reasonRaw = (r.shortage_reason || r.reasonText || '').trim();
  const reasonLow = reasonRaw.toLowerCase();
  const isMissingReason = !reasonRaw || reasonLow.includes('belirtilmemiş') || reasonLow === 'unknown' || reasonLow === 'boş';
  const hasShippingDelay = reasonLow.includes('shipping') || reasonLow.includes('sevkiyat') || reasonLow.includes('nakliye') || reasonLow.includes('lojistik');

  const availLow = (r.availability || '').toLowerCase();
  const isUnavailable = availLow.includes('unavailable') || availLow.includes('limited');

  // 1. S_L: Tedarik Süresi (Lead Time) Puanı (%35)
  let sL = 50;
  let sLLabel = 'Standart Tedarik Süresi (30–45 Gün)';
  if (isImport && isSterileOrCold) {
    sL = 95;
    sLLabel = 'Uluslararası & Soğuk Zincir / Steril (90–120+ Gün)';
  } else if (isImport) {
    sL = 85;
    sLLabel = 'Uluslararası İthalat / SGK Ek-1 (60–90 Gün)';
  } else if (isSterileOrCold) {
    sL = 60;
    sLLabel = 'Yerli Steril / Soğuk Zincir (20–40 Gün)';
  } else {
    sL = 30;
    sLLabel = 'Yerli İmalat / Hızlı Dağıtım (7–15 Gün)';
  }

  // 2. S_V: Tedarik Süresindeki Değişkenlik (%25)
  let sV = 50;
  let sVLabel = 'Orta Düzey Teslimat Değişkenliği';
  if (isImport && isUnavailable) {
    sV = 90;
    sVLabel = 'Aşırı Yüksek Belirsizlik & Teslimat Sapması';
  } else if (isUnavailable) {
    sV = 70;
    sVLabel = 'Yüksek Stok Kısıtı & Termin Belirsizliği';
  } else if (isImport) {
    sV = 45;
    sVLabel = 'Rutin İthalat / Gümrük-Uçuş Dalgalanması';
  } else {
    sV = 20;
    sVLabel = 'Yüksek Öngörülebilirlik & Düşük Sapma';
  }

  // 3. S_G: Lojistik Gecikme Riski (%25)
  let sG = 25;
  let sGLabel = 'Düşük Lojistik Gecikme Riski';
  let isMissingSg = false;
  if (isMissingReason) {
    sG = 0;
    sGLabel = '⚠️ Eksik Veri (Kriz Nedeni Belirtilmemiş)';
    isMissingSg = true;
  } else if (hasShippingDelay) {
    sG = 100;
    sGLabel = '🚨 Aktif Sevkiyat & Lojistik Gecikmesi Bildirildi';
  } else if (isImport && isSterileOrCold) {
    sG = 50;
    sGLabel = 'Uluslararası Özel Taşımacılık Riski';
  } else if (isImport) {
    sG = 35;
    sGLabel = 'Genel Dış Ticaret & Gümrük Riski';
  } else {
    sG = 20;
    sGLabel = 'Rutin Yurt İçi Dağıtım Güvencesi';
  }

  // 4. S_B: Tedarik Zinciri Bağımlılığı (%15)
  let sB = 25;
  let sBLabel = 'Çoklu Yurt İçi Dağıtım (Düşük Bağımlılık)';
  if (isImport && isZeroLocal) {
    sB = 100;
    sBLabel = '🚨 %100 Tek İthalatçı & Tek Ülke Bağımlılığı (0 Muadil)';
  } else if (isImport) {
    sB = 65;
    sBLabel = 'Dış Hat / Bölgesel Lojistik Güzergâh Bağımlılığı';
  } else {
    sB = 25;
    sBLabel = 'Yerli İmalat / Dağıtık Tedarik Ağı';
  }

  // Ağırlıklı Toplam: R5 = 0.35 SL + 0.25 SV + 0.25 SG + 0.15 SB
  const rawScore = (0.35 * sL) + (0.25 * sV) + (0.25 * sG) + (0.15 * sB);
  const score = Math.round(rawScore * 10) / 10;

  let level = 'Orta Risk';
  let tierKey = 'orta';
  let color = '#0284c7';
  let bg = '#f0f9ff';
  let border = '#bae6fd';
  let badgeBg = '#e0f2fe';
  let badgeColor = '#0369a1';

  if (score >= 80) {
    level = 'Kritik Risk (80–100 Puan)';
    tierKey = 'kritik';
    color = '#be123c';
    bg = '#fff1f2';
    border = '#fecdd3';
    badgeBg = '#fee2e2';
    badgeColor = '#9f1239';
  } else if (score >= 60) {
    level = 'Çok Yüksek Risk (60–79.9 Puan)';
    tierKey = 'cokYuksek';
    color = '#ea580c';
    bg = '#fff7ed';
    border = '#fed7aa';
    badgeBg = '#ffedd5';
    badgeColor = '#9a3412';
  } else if (score >= 40) {
    level = 'Yüksek Risk (40–59.9 Puan)';
    tierKey = 'yuksek';
    color = '#d97706';
    bg = '#fef3c7';
    border = '#fde68a';
    badgeBg = '#fef9c3';
    badgeColor = '#854d0e';
  } else if (score >= 20) {
    level = 'Orta Risk (20–39.9 Puan)';
    tierKey = 'orta';
    color = '#0284c7';
    bg = '#f0f9ff';
    border = '#bae6fd';
    badgeBg = '#e0f2fe';
    badgeColor = '#0369a1';
  } else {
    level = 'Düşük Risk (< 20 Puan)';
    tierKey = 'dusuk';
    color = '#16a34a';
    bg = '#dcfce7';
    border = '#86efac';
    badgeBg = '#bbf7d0';
    badgeColor = '#166534';
  }

  return {
    score,
    rawScore,
    sL,
    sLLabel,
    sV,
    sVLabel,
    sG,
    sGLabel,
    isMissingSg,
    sB,
    sBLabel,
    isImport,
    isSterileOrCold,
    hasShippingDelay,
    level,
    tierKey,
    color,
    bg,
    border,
    badgeBg,
    badgeColor
  };
}

let r5DrugFilterState = {
  query: '',
  tierFilter: 'all', // 'all', 'kritik', 'cokYuksek', 'yuksek', 'orta', 'dusuk', 'shipping_delay'
  page: 1,
  pageSize: 15
};

function getR5DistributionStats() {
  const records = getV2Green400Records();
  let sumL = 0;
  let sumV = 0;
  let sumG = 0;
  let sumB = 0;
  let sumR5 = 0;
  let shippingDelayCount = 0;
  let sterileCount = 0;
  let importCount = 0;

  const tiers = [
    { key: 'kritik', label: 'Kritik Risk (80–100 Puan)', minScore: 80, maxScore: 100, count: 0, color: '#dc2626', bg: '#fee2e2', border: '#fca5a5' },
    { key: 'cokYuksek', label: 'Çok Yüksek (60–79.9 Puan)', minScore: 60, maxScore: 79.9, count: 0, color: '#ea580c', bg: '#ffedd5', border: '#fed7aa' },
    { key: 'yuksek', label: 'Yüksek (40–59.9 Puan)', minScore: 40, maxScore: 59.9, count: 0, color: '#d97706', bg: '#fef3c7', border: '#fde68a' },
    { key: 'orta', label: 'Orta (20–39.9 Puan)', minScore: 20, maxScore: 39.9, count: 0, color: '#0284c7', bg: '#e0f2fe', border: '#bae6fd' },
    { key: 'dusuk', label: 'Düşük (< 20 Puan)', minScore: 0, maxScore: 19.9, count: 0, color: '#16a34a', bg: '#dcfce7', border: '#86efac' }
  ];

  records.forEach(r => {
    const res = calculateDrugR5Score(r);
    sumL += res.sL;
    sumV += res.sV;
    sumG += res.sG;
    sumB += res.sB;
    sumR5 += res.score;
    if (res.hasShippingDelay) shippingDelayCount++;
    if (res.isSterileOrCold) sterileCount++;
    if (res.isImport) importCount++;

    const t = tiers.find(item => item.key === res.tierKey);
    if (t) t.count++;
  });

  const total = records.length || 400;
  const avgL = Math.round((sumL / total) * 10) / 10;
  const avgV = Math.round((sumV / total) * 10) / 10;
  const avgG = Math.round((sumG / total) * 10) / 10;
  const avgB = Math.round((sumB / total) * 10) / 10;
  const avgR5 = Math.round((sumR5 / total) * 10) / 10;

  return {
    total,
    avgL,
    avgV,
    avgG,
    avgB,
    avgR5,
    shippingDelayCount,
    sterileCount,
    importCount,
    tiers
  };
}

function handleR5DrugSearch(q) {
  r5DrugFilterState.query = q || '';
  r5DrugFilterState.page = 1;
  riskCriteriaPage();
}

function handleR5TierFilter(tier) {
  r5DrugFilterState.tierFilter = tier;
  r5DrugFilterState.page = 1;
  riskCriteriaPage();
}

function handleR5DrugPage(p) {
  r5DrugFilterState.page = Math.max(1, p);
  riskCriteriaPage();
}

function applySingleDrugR5ToCriterion(drugId) {
  const records = getV2Green400Records();
  const d = records.find(r => String(r.id) === String(drugId));
  if (!d) return;

  const res = calculateDrugR5Score(d);
  const c5 = riskCriteriaState.criteria.find(item => item.id === 5);
  if (c5) {
    c5.score = res.score;
    if (c5.subCriteria && c5.subCriteria.length >= 4) {
      c5.subCriteria[0].score = res.sL;
      c5.subCriteria[0].dataStatus = 'available';
      c5.subCriteria[1].score = res.sV;
      c5.subCriteria[1].dataStatus = 'available';
      c5.subCriteria[2].score = res.sG;
      c5.subCriteria[2].dataStatus = res.isMissingSg ? 'insufficient' : 'available';
      c5.subCriteria[3].score = res.sB;
      c5.subCriteria[3].dataStatus = 'available';
    }
  }
  riskCriteriaSelectedDrugId = d.id;
  riskCriteriaPage();

  const drugName = d.generic_name || d.brand_name || 'Seçilen İlaç';
  if (typeof alert === 'function') {
    alert(`✓ "${drugName}" ilacının lojistik parametreleri (S_L: ${res.sL}, S_V: ${res.sV}, S_G: ${res.sG}, S_B: ${res.sB}) baz alınarak R₅ Puanı ${res.score}/100 (${res.level}) olarak atandı ve ana denkleme aktarıldı.`);
  }
}

function applyCollectiveR5ToCriterion() {
  const stats = getR5DistributionStats();
  const c5 = riskCriteriaState.criteria.find(item => item.id === 5);
  if (c5) {
    c5.score = stats.avgR5;
    if (c5.subCriteria && c5.subCriteria.length >= 4) {
      c5.subCriteria[0].score = stats.avgL;
      c5.subCriteria[0].dataStatus = 'available';
      c5.subCriteria[1].score = stats.avgV;
      c5.subCriteria[1].dataStatus = 'available';
      c5.subCriteria[2].score = stats.avgG;
      c5.subCriteria[2].dataStatus = 'available';
      c5.subCriteria[3].score = stats.avgB;
      c5.subCriteria[3].dataStatus = 'available';
    }
  }
  riskCriteriaPage();
  if (typeof alert === 'function') {
    alert(`✓ 400 yeşil reçeteli ilacın ağırlıklı ortalama lojistik risk puanı (R₅: ${stats.avgR5}/100 · S_L: ${stats.avgL}, S_V: ${stats.avgV}, S_G: ${stats.avgG}, S_B: ${stats.avgB}) ana denkleme başarıyla aktarıldı!`);
  }
}

// ==========================================================================
// R6 (İLİŞKİLİ TERAPÖTİK GRUPTAKI KITLIKLAR) RESMİ LOGARİTMİK RİSK PUANLAMA SİSTEMİ
// S_g = 100 * [ ln(1 + N_g) ] / [ ln(1 + N_max) ], N_max = 259 (Psychiatry)
// R_6 = ( ∑ S_g ) / k
// ==========================================================================
const THERAPEUTIC_CLASS_SCORES = {
  'Psychiatry': {
    name: 'Psychiatry',
    nameTr: 'Psikiyatri / Ruh Sağlığı',
    ng: 259,
    sg: 100.0,
    color: '#8b5cf6',
    bg: '#f5f3ff',
    border: '#c4b5fd',
    badgeBg: '#ede9fe',
    badgeColor: '#6d28d9',
    desc: 'Yeşil reçeteli kriz havuzunda en yoğun grup (Antipsikotik, sedatif, anksiyolitik vb.)'
  },
  'Analgesia/Addiction': {
    name: 'Analgesia/Addiction',
    nameTr: 'Analjezi ve Bağımlılık Tedavisi',
    ng: 96,
    sg: 78.5,
    color: '#ea580c',
    bg: '#fff7ed',
    border: '#fed7aa',
    badgeBg: '#ffedd5',
    badgeColor: '#9a3412',
    desc: 'Opioid analjezikler ve bağımlılık ikame ilaçları (Kritik ağrı yönetimi)'
  },
  'Neurology': {
    name: 'Neurology',
    nameTr: 'Nöroloji',
    ng: 91,
    sg: 77.5,
    color: '#0284c7',
    bg: '#f0f9ff',
    border: '#bae6fd',
    badgeBg: '#e0f2fe',
    badgeColor: '#0369a1',
    desc: 'Antiepileptik ve nörolojik kriz ilaçları'
  },
  'Pediatric': {
    name: 'Pediatric',
    nameTr: 'Pediatri / Çocuk Sağlığı',
    ng: 59,
    sg: 68.3,
    color: '#db2777',
    bg: '#fdf2f8',
    border: '#fbcfe8',
    badgeBg: '#fce7f3',
    badgeColor: '#9d174d',
    desc: 'Çocuk hastalar için özel dozaj ve formülasyonlar'
  },
  'Anesthesia': {
    name: 'Anesthesia',
    nameTr: 'Anestezi ve Reanimasyon',
    ng: 28,
    sg: 55.1,
    color: '#059669',
    bg: '#f0fdf4',
    border: '#bbf7d0',
    badgeBg: '#dcfce7',
    badgeColor: '#166534',
    desc: 'Ameliyathane ve yoğun bakım anestezik/sedatif ajanları'
  },
  'Oncology': {
    name: 'Oncology',
    nameTr: 'Onkoloji',
    ng: 1,
    sg: 12.6,
    color: '#dc2626',
    bg: '#fef2f2',
    border: '#fecaca',
    badgeBg: '#fee2e2',
    badgeColor: '#991b1b',
    desc: 'Kanser tedavisi destek ilaçları'
  }
};

function getDrugTherapeuticCategories(r) {
  let rawCat = '';
  if (r.raw_json && r.raw_json.therapeutic_category) {
    rawCat = r.raw_json.therapeutic_category;
  } else if (r.therapeutic_category) {
    rawCat = r.therapeutic_category;
  } else if (r.therapeuticCategory) {
    rawCat = r.therapeuticCategory;
  }

  let cats = [];
  if (Array.isArray(rawCat)) {
    cats = rawCat;
  } else if (typeof rawCat === 'string') {
    cats = rawCat.split(',').map(s => s.trim()).filter(Boolean);
  }

  return cats.filter(c => THERAPEUTIC_CLASS_SCORES[c] !== undefined);
}

function calculateDrugR6Score(r) {
  const cats = getDrugTherapeuticCategories(r);
  if (cats.length === 0) {
    return {
      score: 50.0,
      rawScore: 50.0,
      k: 0,
      classes: [],
      level: 'Orta',
      color: '#d97706',
      bg: '#fef3c7',
      border: '#fde68a'
    };
  }

  const matchedClasses = cats.map(c => THERAPEUTIC_CLASS_SCORES[c]).filter(Boolean);
  const sumSg = matchedClasses.reduce((sum, item) => sum + item.sg, 0);
  const k = matchedClasses.length;
  const rawScore = k > 0 ? (sumSg / k) : 50.0;
  const score = Math.round(rawScore * 10) / 10;

  let level = 'Düşük';
  let color = '#059669';
  let bg = '#f0fdf4';
  let border = '#86efac';
  if (score >= 85) {
    level = 'Kritik';
    color = '#dc2626';
    bg = '#fee2e2';
    border = '#fca5a5';
  } else if (score >= 70) {
    level = 'Çok Yüksek';
    color = '#ea580c';
    bg = '#ffedd5';
    border = '#fed7aa';
  } else if (score >= 45) {
    level = 'Yüksek';
    color = '#d97706';
    bg = '#fef3c7';
    border = '#fde68a';
  }

  return {
    score,
    rawScore,
    k,
    classes: matchedClasses,
    level,
    color,
    bg,
    border
  };
}

let r6DrugFilterState = {
  query: '',
  classFilter: 'all',
  page: 1,
  pageSize: 15
};

function getR6DistributionStats() {
  const records = getV2Green400Records();
  let totalScoreSum = 0;
  let singleCount = 0;
  let multiCount = 0;

  const classCounts = {};
  Object.keys(THERAPEUTIC_CLASS_SCORES).forEach(k => {
    classCounts[k] = 0;
  });

  records.forEach(r => {
    const res = calculateDrugR6Score(r);
    totalScoreSum += res.rawScore;
    if (res.k === 1) singleCount++;
    else if (res.k > 1) multiCount++;

    res.classes.forEach(c => {
      if (classCounts[c.name] !== undefined) {
        classCounts[c.name]++;
      }
    });
  });

  const total = records.length;
  const weightedAvg = total > 0 ? (totalScoreSum / total) : 0;

  return {
    total,
    classScores: THERAPEUTIC_CLASS_SCORES,
    classCounts,
    singleCount,
    multiCount,
    weightedAvg,
    roundedAvg: Math.round(weightedAvg * 10) / 10
  };
}

function handleR6DrugSearch(val) {
  r6DrugFilterState.query = val;
  r6DrugFilterState.page = 1;
  riskCriteriaPage();
}

function handleR6ClassFilter(cls) {
  r6DrugFilterState.classFilter = cls;
  r6DrugFilterState.page = 1;
  riskCriteriaPage();
}

function handleR6DrugPage(p) {
  r6DrugFilterState.page = Math.max(1, p);
  riskCriteriaPage();
}

function applySingleDrugR6ToCriterion(drugId) {
  const records = getV2Green400Records();
  const d = records.find(r => String(r.id) === String(drugId));
  if (!d) return;

  const r6Info = calculateDrugR6Score(d);
  const c6 = riskCriteriaState.criteria.find(item => item.id === 6);
  if (c6) {
    c6.score = r6Info.score;
  }
  riskCriteriaSelectedDrugId = d.id;
  riskCriteriaPage();

  const drugName = d.generic_name || d.brand_name || 'Seçilen İlaç';
  const classesStr = r6Info.classes.map(c => `${c.name} (${c.sg.toFixed(1)})`).join(', ') || 'Belirtilmemiş';
  if (typeof alert === 'function') {
    alert(`✓ "${drugName}" ilacının terapötik sınıfları [${classesStr}] (k=${r6Info.k}) baz alınarak R₆ Puanı ${r6Info.score}/100 (${r6Info.level}) olarak atandı ve ana denkleme aktarıldı.`);
  }
}

function applyCollectiveR6ToCriterion() {
  const stats = getR6DistributionStats();
  const c6 = riskCriteriaState.criteria.find(item => item.id === 6);
  if (c6) {
    c6.score = stats.roundedAvg;
  }
  riskCriteriaPage();
  if (typeof alert === 'function') {
    alert(`✓ 400 yeşil reçeteli ilacın terapötik sınıf dağılımına dayalı ağırlıklı ortalama R₆ Puanı (${stats.roundedAvg}/100) ana denkleme başarıyla aktarıldı!`);
  }
}

// ==========================================================================
// R7 (ÜRÜN ÖZELLİKLERİ VE İKAME EDİLEBİLİRLİK) ÖZEL HESAPLAMA SİSTEMİ
// Alt Bileşenler ve Ağırlıklar:
// S_F: Dozaj Formu İkame Güçlüğü (%50)
// S_D: Doz ve Konsantrasyon Özgüllüğü (%30)
// S_U: Uygulama Yolunun Özgüllüğü (%20)
// Formül: R_7 = 0.50 S_F + 0.30 S_D + 0.20 S_U
// Gerekçeli Puanlama Kuralı: Bir özelliğin tek başına risk yaratmadığı,
// alternatif klinik kullanımı gerçekten zorlaştırdığı durumlarda yüksek puan.
// ==========================================================================
function calculateDrugR7Score(r) {
  const pRaw = (r.presentation || '').trim();
  const p = pRaw.toLowerCase();
  const dfRaw = (r.dosage_form || '').trim();
  const df = dfRaw.toLowerCase();

  // 1. S_F: Dozaj Formu (%50)
  let sF = 25;
  let sFLabel = 'Standart Ani Salımlı Oral Form (IR Tablet/Kapsül)';
  let isMissingSf = false;

  const isXR = p.includes('extended release') || p.includes('sustained release') || p.includes('delayed release') || df.includes('extended release') || df.includes('sustained release');
  const isSpecialForm = df.includes('suppository') || df.includes('film') || p.includes('suppository') || p.includes('film') || p.includes('rektal');
  const isInjection = df.includes('injection') || p.includes('injection') || p.includes('vial') || p.includes('ampul') || p.includes('şırınga') || p.includes('syringe');

  if (!dfRaw && !pRaw) {
    sF = 0;
    sFLabel = '⚠️ Eksik Veri (Dozaj Formu Belirtilmemiş)';
    isMissingSf = true;
  } else if (isXR) {
    sF = 90;
    sFLabel = '🚨 Uzatılmış / Modifiye Salımlı (XR/ER) Form (Bölünemez / Dar Salım Aralığı)';
  } else if (isSpecialForm) {
    sF = 85;
    sFLabel = 'Nadir / Özel Dozaj Formu (Rektal Süpozituvar / Mukozal Film)';
  } else if (isInjection) {
    sF = 60;
    sFLabel = 'Steril Parenteral Enjeksiyon / İnfüzyon (Aseptik Üretim Şartı)';
  } else {
    sF = 25;
    sFLabel = 'Standart Ani Salımlı Oral Form (Rutin İkameye Uygun)';
  }

  // 2. S_D: Doz ve Konsantrasyon Özgüllüğü (%30)
  let sD = 25;
  let sDLabel = 'Standart Sabit Dozaj (Miligram Oral Form)';
  let isMissingSd = false;

  const isMcg = p.includes('mcg') || p.includes('microgram') || p.includes('µg');
  const isPF = p.includes('preservative-free') || p.includes('preservative free');
  const hasMgMl = p.includes('/ml') || p.includes('/1 ml') || p.includes('/2 ml') || p.includes('/5 ml') || p.includes('/10 ml') || p.includes('/20 ml') || p.includes('/50 ml');

  if (!pRaw) {
    sD = 0;
    sDLabel = '⚠️ Eksik Veri (Doz/Konsantrasyon Belirtilmemiş)';
    isMissingSd = true;
  } else if (isMcg) {
    sD = 95;
    sDLabel = '🚨 Mikrogram (mcg) Düzeyinde Kritik Dar Terapötik İndeks / Yüksek Potens';
  } else if (isPF) {
    sD = 90;
    sDLabel = '🚨 Koruyucusuz (Preservative-Free) Spesifik Form (Nörotoksisite Bariyeri)';
  } else if (hasMgMl) {
    sD = 65;
    sDLabel = 'Özgül Enjektabl Konsantrasyon (mg/mL Oranı / İnfüzyon Kısıtı)';
  } else {
    sD = 25;
    sDLabel = 'Standart Sabit Miligram Oral Dozaj (Kolay İkame)';
  }

  // 3. S_U: Uygulama Yolunun Özgüllüğü (%20)
  let sU = 25;
  let sULabel = 'Oral (Ağız Yolu) - Rutin İkameye Uygun';
  let isMissingSu = false;

  const isParenteral = isInjection || /\b(iv|i\.v\.|im|i\.m\.|intravenous|intramuscular|subcutaneous)\b/i.test(p);
  const isRectalMucosal = isSpecialForm || p.includes('rectal') || p.includes('buccal') || p.includes('sublingual');

  if (!pRaw && !dfRaw) {
    sU = 0;
    sULabel = '⚠️ Eksik Veri (Uygulama Yolu Belirtilmemiş)';
    isMissingSu = true;
  } else if (isParenteral) {
    sU = 90;
    sULabel = '🚨 Parenteral / İntravenöz (Yoğun Bakım & Acil Alternatifsiz Yol)';
  } else if (isRectalMucosal) {
    sU = 80;
    sULabel = 'Rektal / Transmükozal (Oral Alamayan Hastalarda Klinik Şart)';
  } else {
    sU = 25;
    sULabel = 'Oral (Ağız Yolu) - En Esnek & Yüksek Tolere Edilebilir Yol';
  }

  const isMissing = isMissingSf || isMissingSd || isMissingSu;

  // Ağırlıklı Toplam: R7 = 0.50 SF + 0.30 SD + 0.20 SU
  const rawScore = (0.50 * sF) + (0.30 * sD) + (0.20 * sU);
  const score = Math.round(rawScore * 10) / 10;

  let level = 'Orta Risk';
  let tierKey = 'orta';
  let color = '#4f46e5';
  let bg = '#eef2ff';
  let border = '#a5b4fc';
  let badgeBg = '#e0e7ff';
  let badgeColor = '#3730a3';

  if (score >= 80) {
    level = 'Kritik Risk (80–100 Puan)';
    tierKey = 'kritik';
    color = '#be123c';
    bg = '#fff1f2';
    border = '#fecdd3';
    badgeBg = '#fee2e2';
    badgeColor = '#9f1239';
  } else if (score >= 60) {
    level = 'Çok Yüksek Risk (60–79.9 Puan)';
    tierKey = 'cokYuksek';
    color = '#ea580c';
    bg = '#fff7ed';
    border = '#fed7aa';
    badgeBg = '#ffedd5';
    badgeColor = '#9a3412';
  } else if (score >= 40) {
    level = 'Yüksek Risk (40–59.9 Puan)';
    tierKey = 'yuksek';
    color = '#4f46e5';
    bg = '#eef2ff';
    border = '#c7d2fe';
    badgeBg = '#e0e7ff';
    badgeColor = '#3730a3';
  } else if (score >= 20) {
    level = 'Orta Risk (20–39.9 Puan)';
    tierKey = 'orta';
    color = '#0284c7';
    bg = '#f0f9ff';
    border = '#bae6fd';
    badgeBg = '#e0f2fe';
    badgeColor = '#0369a1';
  } else {
    level = 'Düşük Risk (< 20 Puan)';
    tierKey = 'dusuk';
    color = '#16a34a';
    bg = '#dcfce7';
    border = '#86efac';
    badgeBg = '#bbf7d0';
    badgeColor = '#166534';
  }

  return {
    score,
    rawScore,
    sF,
    sFLabel,
    isMissingSf,
    sD,
    sDLabel,
    isMissingSd,
    sU,
    sULabel,
    isMissingSu,
    isMissing,
    isXR,
    isSpecialForm,
    isInjection,
    isMcg,
    isPF,
    hasMgMl,
    isParenteral,
    isRectalMucosal,
    level,
    tierKey,
    color,
    bg,
    border,
    badgeBg,
    badgeColor
  };
}

let r7DrugFilterState = {
  query: '',
  tierFilter: 'all', // 'all', 'xr', 'sterile', 'mcg', 'pf', 'special', 'kritik', 'cokYuksek', 'yuksek', 'orta', 'dusuk'
  page: 1,
  pageSize: 15
};

function getR7DistributionStats() {
  const records = getV2Green400Records();
  let sumF = 0;
  let sumD = 0;
  let sumU = 0;
  let sumR7 = 0;
  let xrCount = 0;
  let sterileCount = 0;
  let mcgCount = 0;
  let pfCount = 0;
  let specialCount = 0;
  let missingCount = 0;

  const tiers = [
    { key: 'kritik', label: 'Kritik Risk (80–100 Puan)', minScore: 80, maxScore: 100, count: 0, color: '#dc2626', bg: '#fee2e2', border: '#fca5a5' },
    { key: 'cokYuksek', label: 'Çok Yüksek (60–79.9 Puan)', minScore: 60, maxScore: 79.9, count: 0, color: '#ea580c', bg: '#ffedd5', border: '#fed7aa' },
    { key: 'yuksek', label: 'Yüksek (40–59.9 Puan)', minScore: 40, maxScore: 59.9, count: 0, color: '#4f46e5', bg: '#e0e7ff', border: '#c7d2fe' },
    { key: 'orta', label: 'Orta (20–39.9 Puan)', minScore: 20, maxScore: 39.9, count: 0, color: '#0284c7', bg: '#e0f2fe', border: '#bae6fd' },
    { key: 'dusuk', label: 'Düşük (< 20 Puan)', minScore: 0, maxScore: 19.9, count: 0, color: '#16a34a', bg: '#dcfce7', border: '#86efac' }
  ];

  records.forEach(r => {
    const res = calculateDrugR7Score(r);
    sumF += res.sF;
    sumD += res.sD;
    sumU += res.sU;
    sumR7 += res.score;
    if (res.isXR) xrCount++;
    if (res.isInjection) sterileCount++;
    if (res.isMcg) mcgCount++;
    if (res.isPF) pfCount++;
    if (res.isSpecialForm) specialCount++;
    if (res.isMissing) missingCount++;

    const t = tiers.find(item => item.key === res.tierKey);
    if (t) t.count++;
  });

  const total = records.length || 400;
  const avgF = Math.round((sumF / total) * 10) / 10;
  const avgD = Math.round((sumD / total) * 10) / 10;
  const avgU = Math.round((sumU / total) * 10) / 10;
  const avgR7 = Math.round((sumR7 / total) * 10) / 10;

  return {
    total,
    avgF,
    avgD,
    avgU,
    avgR7,
    xrCount,
    sterileCount,
    mcgCount,
    pfCount,
    specialCount,
    missingCount,
    tiers
  };
}

function handleR7DrugSearch(q) {
  r7DrugFilterState.query = q;
  r7DrugFilterState.page = 1;
  const c = riskCriteriaState.criteria.find(item => item.id === 7);
  if (c) renderCriterion7DetailPage(c);
}

function handleR7TierFilter(f) {
  r7DrugFilterState.tierFilter = f;
  r7DrugFilterState.page = 1;
  const c = riskCriteriaState.criteria.find(item => item.id === 7);
  if (c) renderCriterion7DetailPage(c);
}

function handleR7DrugPage(p) {
  r7DrugFilterState.page = Math.max(1, p);
  const c = riskCriteriaState.criteria.find(item => item.id === 7);
  if (c) renderCriterion7DetailPage(c);
}

function applySingleDrugR7ToCriterion(drugId) {
  const records = getV2Green400Records();
  const d = records.find(r => String(r.id) === String(drugId));
  if (!d) return;

  const res = calculateDrugR7Score(d);
  const c = riskCriteriaState.criteria.find(item => item.id === 7);
  if (!c) return;

  c.score = res.score;
  if (c.subCriteria && c.subCriteria.length >= 3) {
    c.subCriteria[0].score = res.sF;
    c.subCriteria[0].dataStatus = res.isMissingSf ? 'insufficient' : 'available';
    c.subCriteria[1].score = res.sD;
    c.subCriteria[1].dataStatus = res.isMissingSd ? 'insufficient' : 'available';
    c.subCriteria[2].score = res.sU;
    c.subCriteria[2].dataStatus = res.isMissingSu ? 'insufficient' : 'available';
  }
  riskCriteriaSelectedDrugId = d.id;
  renderCriterion7DetailPage(c);

  const drugName = d.generic_name || d.brand_name || 'Seçilen İlaç';
  if (typeof alert === 'function') {
    alert(`✓ "${drugName}" ilacının ürün özellikleri (S_F: ${res.sF}, S_D: ${res.sD}, S_U: ${res.sU}) baz alınarak R₇ Puanı ${res.score}/100 (${res.level}) olarak atandı ve 3 alt göstergeye yansıtıldı.`);
  }
}

function applyCollectiveR7ToCriterion() {
  const stats = getR7DistributionStats();
  const c = riskCriteriaState.criteria.find(item => item.id === 7);
  if (!c) return;

  c.score = stats.avgR7;
  if (c.subCriteria && c.subCriteria.length >= 3) {
    c.subCriteria[0].score = stats.avgF;
    c.subCriteria[0].dataStatus = 'available';
    c.subCriteria[1].score = stats.avgD;
    c.subCriteria[1].dataStatus = 'available';
    c.subCriteria[2].score = stats.avgU;
    c.subCriteria[2].dataStatus = 'available';
  }
  renderCriterion7DetailPage(c);
  if (typeof alert === 'function') {
    alert(`✓ 400 yeşil reçeteli ilacın kolektif ağırlıklı ortalama R₇ Puanı (${stats.avgR7}/100) ve 3 alt gösterge ortalamaları (S_F: ${stats.avgF}, S_D: ${stats.avgD}, S_U: ${stats.avgU}) Criterion 7'ye başarıyla aktarıldı!`);
  }
}

// --------------------------------------------------------------------------
// R8 - FİNANSAL, DÜZENLEYİCİ VE BİLGİ AKIŞI RİSKLERİ HESAPLAMA MOTORU
// Formül: R_8 = 0.35 * S_F + 0.25 * S_R + 0.40 * S_B
// 1. S_F: Finansal riskler (Üretici çekilmesi, döviz kuru baskısı, ekonomik sürdürülebilirlik) (%35)
// 2. S_R: Düzenleyici riskler (Ruhsat onay gecikmeleri, mevzuat kotaları, bürokrasi) (%25)
// 3. S_B: Bilgi akışı ve veri güvenilirliği (Veri güncelliği, iletişim şeffaflığı, belirsizlik uyarısı) (%40)
// Kritik İlke: Bilgi kalitesi düşüklüğü doğrudan kıtlık riskini şişirmez; veri güvenilirliği uyarısı verir.
// --------------------------------------------------------------------------

function calculateDrugR8Score(r) {
  if (!r) {
    return {
      score: 0,
      rawScore: 0,
      sF: 0,
      sFLabel: 'Eksik Veri',
      isMissingSf: true,
      sR: 0,
      sRLabel: 'Eksik Veri',
      isMissingSr: true,
      sB: 0,
      sBLabel: 'Eksik Veri',
      isMissingSb: true,
      hasDataReliabilityWarning: true,
      reliabilityWarningText: '⚠️ İlaç verisi eksik veya tanımsız.',
      isFinancialExit: false,
      isRegulatoryDelay: false,
      isImport: false,
      isHybrid: false,
      isLocal: false,
      level: 'Eksik Veri',
      tierKey: 'dusuk',
      color: '#64748b',
      bg: '#f8fafc',
      border: '#cbd5e1',
      badgeBg: '#f1f5f9',
      badgeColor: '#475569'
    };
  }

  const raw = (r.shortage_reason || r.reasonText || '').toLowerCase();
  const stat = (r.shortage_status || '').toLowerCase();
  const isFinancialExit = raw.includes('discontinu') || stat.includes('discontinu') || raw.includes('piyasadan çekilme') || raw.includes('çekilme');
  const isRegulatoryDelay = raw.includes('regulatory') || raw.includes('ruhsat') || raw.includes('mevzuat');
  const isVague = !raw || raw.includes('other') || raw.includes('unknown') || raw === 'other' || raw.includes('belirtilmemiş');

  const orig = (r.greenData && r.greenData.origin || '').toUpperCase();
  const isLocal = orig === 'İMAL' || orig === 'IMAL';
  const isHybrid = orig.includes('İMAL / İTHAL') || orig.includes('İTHAL / İMAL') || orig.includes('IMAL / ITHAL') || orig.includes('ITHAL / IMAL');
  const isImport = orig === 'İTHAL' || orig === 'ITHAL' || (!isLocal && !isHybrid);

  // 1. S_F: Finansal riskler (%35)
  let sF = 75;
  let sFLabel = 'İthalat Menşeli (Sabit SGK Kuru / Reel Döviz Kuru Makası & Kur Baskısı)';
  let isMissingSf = false;
  if (isFinancialExit) {
    sF = 95;
    sFLabel = '🚨 Ekonomik / Ticarî Çekilme (Maliyet Artışı Nedeniyle Üretim Terki)';
  } else if (isLocal) {
    sF = 25;
    sFLabel = 'Yerli İmalat (Düşük Kur Riski & Finansal Sürdürülebilirlik)';
  } else if (isHybrid) {
    sF = 60;
    sFLabel = 'Kısmi İthalat / Karma Üretim (Orta Kur Hassasiyeti)';
  }

  // 2. S_R: Düzenleyici riskler (%25)
  let sR = 65;
  let sRLabel = 'Uluslararası Yeşil Reçete Kota Rejimi (INCB / TİTCK İthal İzin Bürokrasisi)';
  let isMissingSr = false;
  if (isRegulatoryDelay) {
    sR = 95;
    sRLabel = '🚨 Aktif Ruhsat / Mevzuat Onay Gecikmesi';
  } else if (isLocal) {
    sR = 30;
    sRLabel = 'Rutin Ulusal Kota Tahsisi & Yerli Ruhsat Rejimi';
  } else if (isHybrid) {
    sR = 50;
    sRLabel = 'Karma Ruhsatlandırma & İthal/İmal Kota Rejimi';
  }

  // 3. S_B: Bilgi akışı ve veri güvenilirliği (%40)
  // Kritik Kural: Bilgi kalitesi düşüklüğü tek başına kıtlık riskini doğrudan şişirmez; veri güvenilirliği uyarısı tetikler.
  let sB = 25;
  let sBLabel = 'Şeffaf Bilgi Akışı & Doğrulanmış Kök Neden';
  let isMissingSb = false;
  let hasDataReliabilityWarning = false;
  let reliabilityWarningText = '';

  if (isVague) {
    sB = 65;
    sBLabel = 'Muğlak Kriz Bildirimi ("Other/Unknown") [⚠️ Bilgi Belirsizliği]';
    hasDataReliabilityWarning = true;
    reliabilityWarningText = '⚠️ Düşük Bilgi Kalitesi / Muğlak Kök Neden: İlaç kriz gerekçesi veri tabanında muğlak ("Other/Unknown") bildirildiğinden bilgi akışı belirsizliği mevcuttur (Kıtlık riskini doğrudan şişirmez, veri güvenilirliği uyarısıdır).';
  }

  // Ağırlıklı Toplam: R8 = 0.35 SF + 0.25 SR + 0.40 SB
  const rawScore = (0.35 * sF) + (0.25 * sR) + (0.40 * sB);
  const score = Math.round(rawScore * 10) / 10;

  let level = 'Orta Risk';
  let tierKey = 'orta';
  let color = '#d97706';
  let bg = '#fffbeb';
  let border = '#fcd34d';
  let badgeBg = '#fef3c7';
  let badgeColor = '#92400e';

  if (score >= 80) {
    level = 'Kritik Risk (80–100 Puan)';
    tierKey = 'kritik';
    color = '#be123c';
    bg = '#fff1f2';
    border = '#fecdd3';
    badgeBg = '#fee2e2';
    badgeColor = '#9f1239';
  } else if (score >= 60) {
    level = 'Çok Yüksek Risk (60–79.9 Puan)';
    tierKey = 'cokYuksek';
    color = '#ea580c';
    bg = '#fff7ed';
    border = '#fed7aa';
    badgeBg = '#ffedd5';
    badgeColor = '#9a3412';
  } else if (score >= 40) {
    level = 'Yüksek Risk (40–59.9 Puan)';
    tierKey = 'yuksek';
    color = '#d97706';
    bg = '#fffbeb';
    border = '#fde68a';
    badgeBg = '#fef3c7';
    badgeColor = '#b45309';
  } else if (score >= 20) {
    level = 'Orta Risk (20–39.9 Puan)';
    tierKey = 'orta';
    color = '#0284c7';
    bg = '#f0f9ff';
    border = '#bae6fd';
    badgeBg = '#e0f2fe';
    badgeColor = '#0369a1';
  } else {
    level = 'Düşük Risk (< 20 Puan)';
    tierKey = 'dusuk';
    color = '#16a34a';
    bg = '#dcfce7';
    border = '#86efac';
    badgeBg = '#bbf7d0';
    badgeColor = '#166534';
  }

  return {
    score,
    rawScore,
    sF,
    sFLabel,
    isMissingSf,
    sR,
    sRLabel,
    isMissingSr,
    sB,
    sBLabel,
    isMissingSb,
    hasDataReliabilityWarning,
    reliabilityWarningText,
    isFinancialExit,
    isRegulatoryDelay,
    isImport,
    isHybrid,
    isLocal,
    level,
    tierKey,
    color,
    bg,
    border,
    badgeBg,
    badgeColor
  };
}

let r8DrugFilterState = {
  query: '',
  tierFilter: 'all', // 'all', 'exit', 'reg', 'warning', 'kritik', 'cokYuksek', 'yuksek', 'orta', 'dusuk'
  page: 1,
  pageSize: 15
};

function getR8DistributionStats() {
  const records = getV2Green400Records();
  let sumF = 0;
  let sumR = 0;
  let sumB = 0;
  let sumR8 = 0;
  let exitCount = 0;
  let regCount = 0;
  let warningCount = 0;
  let hybridCount = 0;
  let importCount = 0;

  const tiers = [
    { key: 'kritik', label: 'Kritik Risk (80–100 Puan)', minScore: 80, maxScore: 100, count: 0, color: '#dc2626', bg: '#fee2e2', border: '#fca5a5' },
    { key: 'cokYuksek', label: 'Çok Yüksek (60–79.9 Puan)', minScore: 60, maxScore: 79.9, count: 0, color: '#ea580c', bg: '#ffedd5', border: '#fed7aa' },
    { key: 'yuksek', label: 'Yüksek (40–59.9 Puan)', minScore: 40, maxScore: 59.9, count: 0, color: '#d97706', bg: '#fffbeb', border: '#fde68a' },
    { key: 'orta', label: 'Orta (20–39.9 Puan)', minScore: 20, maxScore: 39.9, count: 0, color: '#0284c7', bg: '#e0f2fe', border: '#bae6fd' },
    { key: 'dusuk', label: 'Düşük (< 20 Puan)', minScore: 0, maxScore: 19.9, count: 0, color: '#16a34a', bg: '#dcfce7', border: '#86efac' }
  ];

  records.forEach(r => {
    const res = calculateDrugR8Score(r);
    sumF += res.sF;
    sumR += res.sR;
    sumB += res.sB;
    sumR8 += res.score;
    if (res.isFinancialExit) exitCount++;
    if (res.isRegulatoryDelay) regCount++;
    if (res.hasDataReliabilityWarning) warningCount++;
    if (res.isHybrid) hybridCount++;
    if (res.isImport) importCount++;

    const t = tiers.find(item => item.key === res.tierKey);
    if (t) t.count++;
  });

  const total = records.length || 400;
  const avgF = Math.round((sumF / total) * 10) / 10;
  const avgR = Math.round((sumR / total) * 10) / 10;
  const avgB = Math.round((sumB / total) * 10) / 10;
  const avgR8 = Math.round((sumR8 / total) * 10) / 10;

  return {
    total,
    avgF,
    avgR,
    avgB,
    avgR8,
    exitCount,
    regCount,
    warningCount,
    hybridCount,
    importCount,
    tiers
  };
}

function handleR8DrugSearch(q) {
  r8DrugFilterState.query = q;
  r8DrugFilterState.page = 1;
  const c = riskCriteriaState.criteria.find(item => item.id === 8);
  if (c) renderCriterion8DetailPage(c);
}

function handleR8TierFilter(f) {
  r8DrugFilterState.tierFilter = f;
  r8DrugFilterState.page = 1;
  const c = riskCriteriaState.criteria.find(item => item.id === 8);
  if (c) renderCriterion8DetailPage(c);
}

function handleR8DrugPage(p) {
  r8DrugFilterState.page = Math.max(1, p);
  const c = riskCriteriaState.criteria.find(item => item.id === 8);
  if (c) renderCriterion8DetailPage(c);
}

function applySingleDrugR8ToCriterion(drugId) {
  const records = getV2Green400Records();
  const d = records.find(r => String(r.id) === String(drugId));
  if (!d) return;

  const res = calculateDrugR8Score(d);
  const c = riskCriteriaState.criteria.find(item => item.id === 8);
  if (!c) return;

  c.score = res.score;
  if (c.subCriteria && c.subCriteria.length >= 3) {
    c.subCriteria[0].score = res.sF;
    c.subCriteria[0].dataStatus = 'available';
    c.subCriteria[1].score = res.sR;
    c.subCriteria[1].dataStatus = 'available';
    c.subCriteria[2].score = res.sB;
    c.subCriteria[2].dataStatus = res.hasDataReliabilityWarning ? 'warning' : 'available';
  }
  riskCriteriaSelectedDrugId = d.id;
  renderCriterion8DetailPage(c);

  const drugName = d.generic_name || d.brand_name || 'Seçilen İlaç';
  if (typeof alert === 'function') {
    alert(`✓ "${drugName}" ilacının finansal, düzenleyici ve bilgi akışı riskleri (S_F: ${res.sF}, S_R: ${res.sR}, S_B: ${res.sB}) baz alınarak R₈ Puanı ${res.score}/100 (${res.level}) olarak atandı ve 3 alt göstergeye yansıtıldı.`);
  }
}

function applyCollectiveR8ToCriterion() {
  const stats = getR8DistributionStats();
  const c = riskCriteriaState.criteria.find(item => item.id === 8);
  if (!c) return;

  c.score = stats.avgR8;
  if (c.subCriteria && c.subCriteria.length >= 3) {
    c.subCriteria[0].score = stats.avgF;
    c.subCriteria[0].dataStatus = 'available';
    c.subCriteria[1].score = stats.avgR;
    c.subCriteria[1].dataStatus = 'available';
    c.subCriteria[2].score = stats.avgB;
    c.subCriteria[2].dataStatus = 'available';
  }
  renderCriterion8DetailPage(c);
  if (typeof alert === 'function') {
    alert(`✓ 400 yeşil reçeteli ilacın kolektif ağırlıklı ortalama R₈ Puanı (${stats.avgR8}/100) ve 3 alt gösterge ortalamaları (S_F: ${stats.avgF}, S_R: ${stats.avgR}, S_B: ${stats.avgB}) Criterion 8'e başarıyla aktarıldı!`);
  }
}

function getV2Green400Records() {
  if (!v2FdaRecordsCache || !Array.isArray(v2FdaRecordsCache)) return [];
  const enriched = v2FdaRecordsCache.map(enrichShortageRecord);
  return enriched.filter(r => r.isGreen);
}

let riskCriteriaDrugScoreMode = 'default';
const riskImpactWeights = { 1: 8, 2: 14, 3: 17, 4: 25, 5: 12, 6: 8, 7: 8, 8: 8 };

function getScenarioRiskWeight(id) {
  if (riskCriteriaDrugScoreMode === 'riskImpact') return riskImpactWeights[id] || 0;
  if (riskCriteriaDrugScoreMode === 'equal') return 12.5;
  const criterion = riskCriteriaState.criteria.find(c => c.id === Number(id));
  return Number(criterion?.weight) || 0;
}

function calculateDrugRiskComponents(r) {
  const altCount = getAlternativeManufacturers(r).length;
  return {
    1: calculateDrugR1Duration(r).sdScore,
    2: calculateDrugR2Score(r).score,
    3: calculateR3FromAlternativeCount(altCount).score,
    4: calculateDrugR4Score(r).score,
    5: calculateDrugR5Score(r).score,
    6: calculateDrugR6Score(r).score,
    7: calculateDrugR7Score(r).score,
    8: calculateDrugR8Score(r).score
  };
}

function calculateDrugScenarioTotals(r) {
  const scores = calculateDrugRiskComponents(r);
  const weighted = weights => Object.entries(scores).reduce((sum, [id, value]) => sum + weights[id] * (Number(value) || 0), 0) / 100;
  const defaultWeights = Object.fromEntries(riskCriteriaState.criteria.map(c => [c.id, Number(c.weight) || 0]));
  return {
    components: scores,
    default: weighted(defaultWeights),
    equal: weighted({ 1: 12.5, 2: 12.5, 3: 12.5, 4: 12.5, 5: 12.5, 6: 12.5, 7: 12.5, 8: 12.5 }),
    riskImpact: weighted(riskImpactWeights)
  };
}

function calculateDrugTotalRiskScore(r) {
  const scores = calculateDrugRiskComponents(r);
  const score = riskCriteriaDrugScoreMode === 'equal' || riskCriteriaDrugScoreMode === 'riskImpact'
    ? Object.entries(scores).reduce((sum, [id, value]) => sum + getScenarioRiskWeight(id) * (Number(value) || 0), 0) / 100
    : (() => {
        const totalWeight = riskCriteriaState.criteria.reduce((sum, c) => sum + (Number(c.weight) || 0), 0) || 100;
        return riskCriteriaState.criteria.reduce((sum, c) => sum + (Number(c.weight) || 0) * (Number(scores[c.id]) || 0), 0) / totalWeight;
      })();
  return { score: Math.round(score * 100) / 100, scores };
}

function getFilteredV2GreenDrugs() {
  let records = getV2Green400Records();
  if (riskCriteriaDrugQuery) {
    const q = riskCriteriaDrugQuery.toLowerCase().trim();
    records = records.filter(r => {
      const gn = (r.generic_name || '').toLowerCase();
      const bn = (r.brand_name || '').toLowerCase();
      const mf = (r.manufacturer || r.vendor || '').toLowerCase();
      const nd = (r.ndc || '').toLowerCase();
      const pr = (r.presentation || '').toLowerCase();
      const sr = (r.shortage_reason || r.reasonText || '').toLowerCase();
      return gn.includes(q) || bn.includes(q) || mf.includes(q) || nd.includes(q) || pr.includes(q) || sr.includes(q);
    });
  }
  if (riskCriteriaDrugStatusFilter) {
    const s = riskCriteriaDrugStatusFilter.toLowerCase();
    records = records.filter(r => (r.shortage_status || '').toLowerCase().includes(s));
  }
  if (riskCriteriaDrugRiskFilter) {
    const scoreForFilter = r => calculateDrugTotalRiskScore(r).score;
    if (riskCriteriaDrugRiskFilter === 'high') records = records.filter(r => scoreForFilter(r) >= 60);
    else if (riskCriteriaDrugRiskFilter === 'med') records = records.filter(r => scoreForFilter(r) >= 40 && scoreForFilter(r) < 60);
    else if (riskCriteriaDrugRiskFilter === 'low') records = records.filter(r => scoreForFilter(r) < 40);
  }
  return records;
}

function handleRiskCriteriaDrugSort(direction) {
  riskCriteriaDrugSort = direction === 'asc' ? 'asc' : 'desc';
  riskCriteriaDrugPage = 1;
  if (location.hash === '#riskcriteriaequal' || location.hash === '#riskcriteriaohal') {
    // Senaryo sayfasında yalnızca tabloyu yeniden çiz ve aktif ağırlık setini koru.
    riskCriteriaDrugScoreMode = location.hash === '#riskcriteriaohal' ? 'riskImpact' : 'equal';
    renderRiskCriteriaDrugTableOnly();
  } else {
    riskCriteriaPage();
  }
}

function applyDrugToRiskCriteria(drugId) {
  const records = getV2Green400Records();
  const d = records.find(r => String(r.id) === String(drugId));
  if (!d) return;

  riskCriteriaSelectedDrugId = d.id;

  // DSRDS 8 Kriter Değerini İlacın Gerçek Parametrelerine Göre Hesapla:
  // R1: Önceki kıtlıklar ve süreklilik (Kıtlık kayıt süresi göstergesi S_D)
  const r1Res = calculateDrugR1Duration(d);
  const r1 = r1Res.sdScore;

  // R2: Talep–stok dengesizliği (S_D, S_A, S_N 3 bileşenli resmi formülü)
  const r2Res = calculateDrugR2Score(d);
  const r2 = r2Res.score;

  // R3: Üretici ve tedarikçi yoğunlaşması (Alternatif üretici sayısı resmi tablosu)
  const alts = getAlternativeManufacturers(d);
  const altCount = alts ? alts.length : 0;
  const r3Info = calculateR3FromAlternativeCount(altCount);
  const r3 = r3Info.score;

  // R4: Üretim, hammadde ve kalite kesintileri (resmi sınıflandırma ve puanlama)
  const r4Res = calculateDrugR4Score(d);
  const r4 = r4Res.score;

  // R5: Tedarik süresi ve lojistik riskleri (4 alt bileşenli resmi formül)
  const r5Res = calculateDrugR5Score(d);
  const r5 = r5Res.score;

  // R6: İlişkili terapötik gruptaki kıtlıklar (Terapötik sınıf logaritmik normalizasyon ve ortalama)
  const r6Info = calculateDrugR6Score(d);
  const r6 = r6Info.score;

  // R7: Ürün özellikleri ve ikame edilebilirlik (3 alt bileşenli resmi formül: 0.50 SF + 0.30 SD + 0.20 SU)
  const r7Res = calculateDrugR7Score(d);
  const r7 = r7Res.score;

  // R8: Finansal, yasal ve bilgi akışı riskleri (3 alt bileşenli resmi formül: 0.35 SF + 0.25 SR + 0.40 SB)
  const r8Res = calculateDrugR8Score(d);
  const r8 = r8Res.score;

  const scoresMap = { 1: r1, 2: r2, 3: r3, 4: r4, 5: r5, 6: r6, 7: r7, 8: r8 };
  riskCriteriaState.criteria.forEach(c => {
    if (scoresMap[c.id] !== undefined) {
      c.score = scoresMap[c.id];
      if (c.id === 1 && c.subCriteria && c.subCriteria.length > 0) {
        const subD = c.subCriteria.find(s => s.code === 'S_D' || s.id === 1);
        if (subD) subD.score = r1;
      }
      if (c.id === 2 && c.subCriteria && c.subCriteria.length >= 3) {
        c.subCriteria[0].score = r2Res.sdScore;
        c.subCriteria[0].dataStatus = r2Res.isMissingClaims ? 'insufficient' : 'available';
        c.subCriteria[1].score = r2Res.saScore;
        c.subCriteria[2].score = r2Res.snScore;
      }
      if (c.id === 4 && c.subCriteria && c.subCriteria.length >= 3) {
        if (r4Res.isMissing) {
          c.subCriteria.forEach(s => { s.score = 0; s.dataStatus = 'insufficient'; });
        } else if (r4Res.status === 'in_scope') {
          c.subCriteria[0].score = (r4Res.categoryKey === 'api') ? 100 : 20;
          c.subCriteria[0].dataStatus = 'available';
          c.subCriteria[1].score = (r4Res.categoryKey === 'gmp') ? 100 : 20;
          c.subCriteria[1].dataStatus = 'available';
          c.subCriteria[2].score = (r4Res.categoryKey === 'mfg_delay' || r4Res.categoryKey === 'regulatory' || r4Res.categoryKey === 'discontinuation') ? 100 : 20;
          c.subCriteria[2].dataStatus = 'available';
        } else {
          c.subCriteria.forEach(s => { s.score = 20; s.dataStatus = 'available'; });
        }
      }
      if (c.id === 5 && c.subCriteria && c.subCriteria.length >= 4) {
        c.subCriteria[0].score = r5Res.sL;
        c.subCriteria[0].dataStatus = 'available';
        c.subCriteria[1].score = r5Res.sV;
        c.subCriteria[1].dataStatus = 'available';
        c.subCriteria[2].score = r5Res.sG;
        c.subCriteria[2].dataStatus = r5Res.isMissingSg ? 'insufficient' : 'available';
        c.subCriteria[3].score = r5Res.sB;
        c.subCriteria[3].dataStatus = 'available';
      }
      if (c.id === 7 && c.subCriteria && c.subCriteria.length >= 3) {
        c.subCriteria[0].score = r7Res.sF;
        c.subCriteria[0].dataStatus = r7Res.isMissingSf ? 'insufficient' : 'available';
        c.subCriteria[1].score = r7Res.sD;
        c.subCriteria[1].dataStatus = r7Res.isMissingSd ? 'insufficient' : 'available';
        c.subCriteria[2].score = r7Res.sU;
        c.subCriteria[2].dataStatus = r7Res.isMissingSu ? 'insufficient' : 'available';
      }
      if (c.id === 8 && c.subCriteria && c.subCriteria.length >= 3) {
        c.subCriteria[0].score = r8Res.sF;
        c.subCriteria[0].dataStatus = 'available';
        c.subCriteria[1].score = r8Res.sR;
        c.subCriteria[1].dataStatus = 'available';
        c.subCriteria[2].score = r8Res.sB;
        c.subCriteria[2].dataStatus = r8Res.hasDataReliabilityWarning ? 'warning' : 'available';
      }
    }
  });

  riskCriteriaPage();

  setTimeout(() => {
    const el = document.getElementById('dsrdsActiveDrugBanner') || document.getElementById('dsrdsFormulaSection');
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 50);
}

function clearSelectedRiskDrug() {
  riskCriteriaSelectedDrugId = null;
  riskCriteriaState.criteria.forEach(c => {
    c.score = 50;
  });
  riskCriteriaPage();
}

function scrollToRiskFormula() {
  const el = document.getElementById('dsrdsFormulaSection');
  if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function handleRiskCriteriaDrugSearch(val) {
  riskCriteriaDrugQuery = val;
  riskCriteriaDrugPage = 1;
  renderRiskCriteriaDrugTableOnly();
}

function handleRiskCriteriaDrugStatusFilter(val) {
  riskCriteriaDrugStatusFilter = val;
  riskCriteriaDrugPage = 1;
  renderRiskCriteriaDrugTableOnly();
}

function handleRiskCriteriaDrugRiskFilter(val) {
  riskCriteriaDrugRiskFilter = val;
  riskCriteriaDrugPage = 1;
  renderRiskCriteriaDrugTableOnly();
}

function handleRiskCriteriaDrugPage(p) {
  const filtered = getFilteredV2GreenDrugs();
  const totalPages = Math.max(1, Math.ceil(filtered.length / riskCriteriaDrugPageSize));
  riskCriteriaDrugPage = Math.max(1, Math.min(totalPages, p));
  renderRiskCriteriaDrugTableOnly();
  const el = document.getElementById('riskCriteriaDrugSectionContainer');
  if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function handleRiskCriteriaDrugPageSize(sz) {
  riskCriteriaDrugPageSize = Number(sz) || 25;
  riskCriteriaDrugPage = 1;
  renderRiskCriteriaDrugTableOnly();
}

function clearRiskCriteriaDrugFilters() {
  riskCriteriaDrugQuery = '';
  riskCriteriaDrugStatusFilter = '';
  riskCriteriaDrugRiskFilter = '';
  riskCriteriaDrugPage = 1;
  const inputEl = document.getElementById('riskCriteriaDrugSearchInput');
  if (inputEl) inputEl.value = '';
  const statusEl = document.getElementById('riskCriteriaDrugStatusSelect');
  if (statusEl) statusEl.value = '';
  const riskEl = document.getElementById('riskCriteriaDrugRiskSelect');
  if (riskEl) riskEl.value = '';
  renderRiskCriteriaDrugTableOnly();
}

function exportRiskCriteriaGreenDrugsCSV() {
  const records = getV2Green400Records();
  if (!records || records.length === 0) {
    alert('Veriler yükleniyor, lütfen bekleyin...');
    return;
  }
  const headers = [
    'Sıra', 'ID', 'İlaç / Etkin Madde & Marka (FDA)', 'FDA Kriz Durumu', 'EMA Kriz Durumu',
    'CMS Medicare Reçete Talebi (15 Ay)', 'CMS Medicare Harcama $ (15 Ay)', 'Terapötik Kategori',
    'Sıkıntı Nedeni & Kök Neden', 'Bulunabilirlik (Stok)', 'Sunum & Dozaj Formu', 'NDC Kodu',
    'FDA Başvuru No', 'Üretici Firma', 'İletişim Bilgisi', 'Alternatif Üretici Sayısı',
    'Alternatif Üreticiler', 'Son Güncelleme', 'İlk İlan Tarihi', 'DSRDS Risk Puanı',
    'Risk Seviyesi', 'Önerilen Karar Destek Aksiyonu'
  ];
  const rows = records.map((r, i) => {
    const m = getMedicareDataMatch(r);
    const ema = getEmaCrisisMatch(r);
    const altCount = Number(r.alternative_manufacturers_count) || (r.alternative_manufacturers ? r.alternative_manufacturers.length : 0);
    const altNames = Array.isArray(r.alternative_manufacturers) ? r.alternative_manufacturers.join(', ') : '';
    const scenarioMode = riskCriteriaDrugScoreMode === 'equal' || riskCriteriaDrugScoreMode === 'riskImpact';
    const exportScore = scenarioMode ? calculateDrugTotalRiskScore(r).score : Number(r.riskScore || 0);
    const exportTier = scenarioMode ? getCriteriaRiskTier(exportScore).label : (r.riskTierLabel || '');
    return [
      i + 1,
      r.id,
      r.brand_name || r.generic_name || '',
      r.shortage_status || '',
      ema ? (ema.status_tr || ema.status) : "AB'de Kriz Yok",
      m ? m.claims : '',
      m ? m.spending : '',
      r.therapeuticCategory || '',
      r.shortage_reason || r.reasonText || '',
      r.availability || '',
      r.presentation || '',
      r.ndc || '',
      r.application_no || '',
      r.manufacturer || r.vendor || '',
      r.contactInfo || '',
      altCount,
      altNames,
      r.updateDate || '',
      r.initialDate || '',
      exportScore,
      exportTier,
      r.action || ''
    ];
  });
  const csvContent = '\uFEFF' + [headers, ...rows]
    .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DSRDS_400_Yesil_Recete_Ilac_Risk_Veri_Kumesi_${new Date().toISOString().slice(0,10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function renderRiskCriteriaDrugTableOnly() {
  const tableWrap = document.getElementById('riskCriteriaDrugTableWrap');
  const pagWrap = document.getElementById('riskCriteriaDrugPaginationWrap');
  const countBadge = document.getElementById('riskCriteriaDrugFilteredCount');
  if (!tableWrap || !pagWrap) return;

  const allRecords = getV2Green400Records();
  const filtered = getFilteredV2GreenDrugs();
  filtered.sort((a, b) => {
    const aScore = calculateDrugTotalRiskScore(a).score;
    const bScore = calculateDrugTotalRiskScore(b).score;
    return riskCriteriaDrugSort === 'asc' ? aScore - bScore : bScore - aScore;
  });
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / riskCriteriaDrugPageSize));
  if (riskCriteriaDrugPage > totalPages) riskCriteriaDrugPage = totalPages;

  const startIdx = (riskCriteriaDrugPage - 1) * riskCriteriaDrugPageSize;
  const endIdx = startIdx + riskCriteriaDrugPageSize;
  const paginated = filtered.slice(startIdx, endIdx);

  if (countBadge) {
    countBadge.textContent = `${total} / ${allRecords.length} İlaç`;
  }

  if (paginated.length === 0) {
    tableWrap.innerHTML = `
      <div style="padding:48px 20px; text-align:center; background:#ffffff; border-radius:12px; border:1.5px solid #bcdcfa;">
        <div style="font-size:36px; margin-bottom:8px;">🔍</div>
        <h4 style="margin:0 0 6px; font-size:16px; color:#0f2942;">Arama Kriterlerine Uygun İlaç Bulunamadı</h4>
        <p style="margin:0; font-size:12.5px; color:#64748b;">Farklı bir arama terimi girin veya filtreleri temizleyin.</p>
        <button type="button" class="button secondary" style="margin-top:12px; font-size:11px; padding:6px 14px; font-weight:700;" onclick="clearRiskCriteriaDrugFilters()">
          Filtreleri Temizle
        </button>
      </div>
    `;
    pagWrap.innerHTML = '';
    return;
  }

  tableWrap.innerHTML = `
    <div class="data-table" style="background:#ffffff; border-radius:12px; border:1.5px solid #bcdcfa; overflow-x:auto;">
      <table class="dsrds-drug-table" style="min-width: 2200px; width: 100%;">
        <thead>
          <tr>
            <th style="width:45px; text-align:center;" title="Kayıt Sıra Numarası (1–400)">#</th>
            <th style="min-width:220px;" title="Veri Seti: ABD FDA Resmi Kriz Kataloğu & TİTCK Yeşil Reçete">1. İlaç / Etkin Madde & Marka (FDA)</th>
            <th style="min-width:145px; text-align:center;" title="R₁–R₈ ağırlıklı toplam ilaç tedarik riski">Toplam Risk Puanı (R<sub>total</sub>)</th>
            <th title="Veri Seti: ABD FDA Drug Shortages Veri Tabanı">2. FDA Kriz Durumu (FDA)</th>
            <th style="min-width:145px;" title="Veri Seti: Avrupa İlaç Ajansı (EMA) Resmi Kriz Kataloğu">3. EMA Kriz Durumu (EMA)</th>
            <th style="min-width:165px; padding:12px 14px;" title="Veri Seti: CMS Part D 15 Aylık Reçete Talebi (Claims) ve R₂ S_D Skoru">
              <div style="font-weight:700;">4. Medicare Reçete & S_D (CMS)</div>
              <div style="font-size:10px; font-weight:600; color:#0284c7; text-transform:none; margin-top:3px; background:#e0f2fe; padding:2px 6px; border-radius:4px; width:fit-content; border:1px solid #bae6fd;">⏱ 2025 – 2026 Q1 (15 Ay)</div>
            </th>
            <th style="min-width:165px; padding:12px 14px;" title="Veri Seti: CMS Part D 15 Aylık Kamu Bütçesi Harcaması ($)">
              <div style="font-weight:700;">5. Medicare Harcama ($) (CMS)</div>
              <div style="font-size:10px; font-weight:600; color:#059669; text-transform:none; margin-top:3px; background:#ecfdf5; padding:2px 6px; border-radius:4px; width:fit-content; border:1px solid #a7f3d0;">⏱ 2025 – 2026 Q1 (15 Ay)</div>
            </th>
            <th style="min-width:190px;" title="Veri Seti: ABD FDA Drug Shortages Terapötik Sınıflandırma ve R₆ Puanlaması">6. Terapötik Kategori & R₆ Skoru (FDA)</th>
            <th style="min-width:185px;" title="Veri Seti: ABD FDA Kriz Bildirim Gerekçesi & Kök Neden ve R₂ S_N Skoru">7. Sıkıntı Nedeni & S_N (FDA)</th>
            <th style="min-width:165px;" title="Veri Seti: ABD FDA Tedarik & Dağıtım Stok Bildirimi ve R₂ S_A Skoru">8. Bulunabilirlik & S_A (FDA)</th>
            <th style="min-width:280px; padding:12px 16px;" title="Veri Seti: ABD FDA Sunum, Dozaj Formu & NDC Kodları">9. Sunum & Dozaj Formu (FDA)</th>
            <th style="min-width:260px; padding:12px 16px;" title="Veri Seti: ABD FDA Üretici Firma & Tedarik İletişim Bilgisi">10. Üretici Firma & İletişim (FDA)</th>
            <th style="min-width:240px; padding:12px 16px;" title="Veri Seti: FDA Kataloğu Eş Zamanlı Etken Madde & Form Üretici Analizi ve Resmi R₃ Puanlaması">11. Alternatif Üretici & R₃ Skoru (FDA)</th>
            <th style="min-width:180px; padding:12px 14px;" title="Veri Seti: ABD FDA İlk İlan ve Son Güncelleme Takvimi ve R₁ Kayıt Süresi Puanlaması">12. Kriz Tarihleri & R₁ Kayıt Süresi (FDA)</th>
            <th style="min-width:220px;" title="Veri Seti: DSRDS Endüstri Mühendisliği Karar Destek Algoritması & Risk Skoru">Kırılganlık / EM Aksiyonu (DSRDS Modeli)</th>
            <th style="min-width:160px; text-align:center;" title="İşlem: DSRDS 8 Ana Kriterine Yansıt ve Detay Modalını Aç">İşlem (Karar Destek)</th>
          </tr>
        </thead>
        <tbody>
          ${paginated.map((r, idx) => {
            const seq = startIdx + idx + 1;
            const isSelected = riskCriteriaSelectedDrugId && String(riskCriteriaSelectedDrugId) === String(r.id);
            const r2Drug = calculateDrugR2Score(r);
            const r4Drug = calculateDrugR4Score(r);
            const r5Drug = calculateDrugR5Score(r);
            const r7Drug = calculateDrugR7Score(r);
            const r8Drug = calculateDrugR8Score(r);
            const totalRisk = calculateDrugTotalRiskScore(r);
            return `
              <tr data-id="${r.id}" class="selectable ${isSelected ? 'selected' : ''}" style="cursor:pointer;" onclick="detail('${r.id}')">
                <td style="text-align:center; font-weight:700; color:#64748b; font-size:11.5px; vertical-align:top; padding:14px 8px;">
                  ${seq}
                </td>
                ${renderDrugCell(r)}
                <td style="min-width:145px; text-align:center; vertical-align:top; padding:14px 12px;">
                  <div style="display:inline-flex; flex-direction:column; align-items:center; gap:4px; min-width:100px; padding:8px 10px; border-radius:9px; background:#eff6ff; border:1px solid #bfdbfe;">
                    <strong style="font-size:20px; color:#1d4ed8; line-height:1;">${totalRisk.score.toFixed(2)}</strong>
                    <span style="font-size:10px; color:#475569; font-weight:700;">/ 100 · R<sub>total</sub></span>
                  </div>
                </td>
                <td style="vertical-align:top; padding:14px 12px;">${r.statusBadgeHtml}</td>
                <td style="vertical-align:top; padding:14px 12px;">${renderEmaCrisisStatusCell(r)}</td>
                ${renderMedicareCells(r, true)}
                <td style="vertical-align:top; padding:14px 12px;">
                  ${(() => {
                    const r6Drug = calculateDrugR6Score(r);
                    return `
                      <div style="display:flex; flex-direction:column; gap:5px;">
                        ${r.therapeuticCategory ? `
                          <span class="category-pill" style="font-weight:700;">${esc(r.therapeuticCategory)}</span>
                        ` : '<span style="color:var(--muted); font-size:11px;">—</span>'}
                        <div style="margin-top:2px; display:inline-flex; align-items:center; gap:5px; background:${r6Drug.bg}; border:1px solid ${r6Drug.border}; padding:3px 7px; border-radius:6px; width:fit-content;">
                          <span style="font-size:10.5px; font-weight:800; color:${r6Drug.color};">💊 R₆: ${r6Drug.score.toFixed(1)}</span>
                          <span style="font-size:9.5px; font-weight:700; color:${r6Drug.color};">(${r6Drug.level})</span>
                        </div>
                      </div>
                    `;
                  })()}
                </td>
                <td style="vertical-align:top; padding:14px 12px;">
                  ${renderReasonCell(r)}
                  <div style="margin-top:5px; padding-top:4px; border-top:1.5px solid #fed7aa; display:flex; flex-direction:column; gap:3px;">
                    <span class="badge" style="background:${r2Drug.snStatus === 'demand' ? '#fee2e2' : '#f1f5f9'}; color:${r2Drug.snStatus === 'demand' ? '#991b1b' : '#475569'}; border:1px solid ${r2Drug.snStatus === 'demand' ? '#fca5a5' : '#cbd5e1'}; font-weight:800; font-size:10px; padding:2px 7px; display:inline-block;">
                      ⚡ S_N: ${r2Drug.snScore}/100 (${r2Drug.snStatus === 'demand' ? 'Talep/Kapasite' : 'Diğer/Taban'})
                    </span>
                    <span class="badge" style="background:${r4Drug.badgeBg}; color:${r4Drug.badgeColor}; border:1px solid ${r4Drug.border}; font-weight:800; font-size:10px; padding:2px 7px; display:inline-block;" title="R4 Kök Neden Değerlendirmesi: ${esc(r4Drug.reasonDisplay)}">
                      🧪 R₄: ${r4Drug.score}/100 (${r4Drug.badgeLabel})
                    </span>
                  </div>
                </td>
                <td style="vertical-align:top; padding:14px 12px;">
                  ${r.availBadgeHtml}
                  <div style="margin-top:5px; padding-top:4px; border-top:1.5px solid #fed7aa;">
                    <span class="badge" style="background:${r2Drug.saScore >= 80 ? '#fee2e2' : (r2Drug.saScore >= 60 ? '#ffedd5' : '#dcfce7')}; color:${r2Drug.saScore >= 80 ? '#991b1b' : (r2Drug.saScore >= 60 ? '#9a3412' : '#166534')}; border:1px solid ${r2Drug.saScore >= 80 ? '#fca5a5' : (r2Drug.saScore >= 60 ? '#fed7aa' : '#86efac')}; font-weight:800; font-size:10px; padding:2px 7px; display:inline-block;">
                      📦 S_A: ${r2Drug.saScore}/100 (${r2Drug.saLevel})
                    </span>
                  </div>
                </td>
                <td style="min-width:280px; max-width:340px; vertical-align:top; padding:14px 16px; white-space:normal;">
                  <div style="font-size:12.5px; color:#1e293b; line-height:1.55; word-break:break-word; font-weight:500;">
                    ${esc(r.presentation)}
                  </div>
                  <div style="margin-top:6px; display:flex; flex-wrap:wrap; gap:5px;">
                    <span class="badge" style="background:${r5Drug.badgeBg}; color:${r5Drug.badgeColor}; border:1px solid ${r5Drug.border}; font-weight:800; font-size:10px; padding:2px 7px; display:inline-block;" title="R5 Lojistik & Tedarik Süresi: S_L: ${r5Drug.sL}, S_V: ${r5Drug.sV}, S_G: ${r5Drug.sG}, S_B: ${r5Drug.sB}">
                      🚢 R₅: ${r5Drug.score}/100 (${r5Drug.level})
                    </span>
                    <span class="badge" style="background:${r7Drug.badgeBg}; color:${r7Drug.badgeColor}; border:1px solid ${r7Drug.border}; font-weight:800; font-size:10px; padding:2px 7px; display:inline-block;" title="R7 Ürün Özellikleri & İkame: S_F: ${r7Drug.sF}, S_D: ${r7Drug.sD}, S_U: ${r7Drug.sU}">
                      🔄 R₇: ${r7Drug.score}/100 (${r7Drug.level})
                    </span>
                    <span class="badge" style="background:${r8Drug.badgeBg}; color:${r8Drug.badgeColor}; border:1px solid ${r8Drug.border}; font-weight:800; font-size:10px; padding:2px 7px; display:inline-block;" title="R8 Finansal, Düzenleyici & Bilgi Akışı: S_F: ${r8Drug.sF}, S_R: ${r8Drug.sR}, S_B: ${r8Drug.sB}${r8Drug.hasDataReliabilityWarning ? ' [⚠️ Veri Belirsizliği]' : ''}">
                      🏛️ R₈: ${r8Drug.score}/100 (${r8Drug.level})
                    </span>
                  </div>
                  ${(r.ndc || r.application_no) ? `
                    <div style="margin-top:8px; display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
                      ${r.ndc ? `<code style="font-size:10.5px; color:#475569; background:#f1f5f9; padding:3px 8px; border-radius:5px; border:1px solid #e2e8f0; font-family:monospace; display:inline-flex; align-items:center; gap:3px;"><span style="color:#94a3b8;">NDC:</span> ${esc(r.ndc)}</code>` : ''}
                      ${r.application_no ? `<code style="font-size:10.5px; color:#0369a1; background:#e0f2fe; padding:3px 8px; border-radius:5px; font-weight:700; border:1px solid #bae6fd; font-family:monospace; display:inline-flex; align-items:center; gap:3px;"><span style="color:#0284c7;">FDA:</span> ${esc(r.application_no)}</code>` : ''}
                    </div>
                  ` : ''}
                </td>
                <td style="min-width:260px; max-width:320px; vertical-align:top; padding:14px 16px; white-space:normal;">
                  <div style="font-weight:700; font-size:13px; color:#0f172a; line-height:1.45; word-break:break-word; display:flex; align-items:flex-start; gap:6px;">
                    <span style="font-size:14px; flex-shrink:0; margin-top:1px;">🏢</span>
                    <span>${esc(r.manufacturer || r.vendor || '—')}</span>
                  </div>
                  ${r.contactInfo ? `
                    <div style="margin-top:10px; font-size:11.5px; color:#0369a1; background:#f0f9ff; padding:7px 11px; border-radius:7px; border:1px solid #bae6fd; line-height:1.45; word-break:break-word; box-shadow:0 1px 3px rgba(2,132,199,0.06);">
                      <div style="font-weight:700; font-size:10.5px; color:#0284c7; text-transform:uppercase; letter-spacing:0.3px; margin-bottom:3px; display:flex; align-items:center; gap:4px;">
                        <span>📞</span> <span>İletişim & Tedarik:</span>
                      </div>
                      <div style="color:#0c4a6e; font-weight:500;">
                        ${esc(r.contactInfo)}
                      </div>
                    </div>
                  ` : ''}
                </td>
                ${renderAlternativeManufacturersCell(r, true)}
                <td style="min-width:180px; vertical-align:top; padding:14px 16px; white-space:normal;">
                  ${(() => {
                    const r1Dur = calculateDrugR1Duration(r);
                    return `
                      <div style="display:flex; flex-direction:column; gap:6px;">
                        <div>
                          <span style="font-size:10px; font-weight:700; color:#0284c7; text-transform:uppercase; letter-spacing:0.3px; display:block;">
                            🔄 Son Güncelleme:
                          </span>
                          <span style="font-size:12px; font-weight:700; color:#0f172a;">
                            ${esc(r.updateDate || '—')}
                          </span>
                        </div>
                        ${r.initialDate ? `
                          <div style="border-top:1px dashed #e2e8f0; padding-top:4px;">
                            <span style="font-size:10px; font-weight:600; color:#64748b; text-transform:uppercase; letter-spacing:0.3px; display:block;">
                              📢 İlk İlan Tarihi:
                            </span>
                            <span style="font-size:11.5px; color:#475569; font-weight:600;">
                              ${esc(r.initialDate)}
                            </span>
                          </div>
                        ` : ''}
                        <div style="margin-top:4px; padding-top:5px; border-top:1.5px solid #fecdd3;">
                          <div style="font-size:11px; color:#9f1239; font-weight:700;">
                            ⏳ ${r1Dur.diffDays.toLocaleString('tr-TR')} gün (${r1Dur.years} yıl)
                          </div>
                          <span class="badge" style="background:${r1Dur.badgeBg}; color:${r1Dur.badgeColor}; border:1px solid ${r1Dur.border}; font-weight:800; font-size:10.5px; padding:2px 7px; margin-top:3px; display:inline-block;">
                            ⏳ S_D: ${r1Dur.sdScore}/100 (${r1Dur.level})
                          </span>
                        </div>
                      </div>
                    `;
                  })()}
                </td>
                <td style="vertical-align:top; padding:14px 16px;">${renderActionCell(r)}</td>
                <td style="min-width:150px; text-align:center; vertical-align:top; padding:14px 16px;">
                  <div style="display:flex; flex-direction:column; gap:6px; align-items:center;">
                    <button type="button" class="dsrds-apply-btn ${isSelected ? 'applied' : ''}" style="width:100%; justify-content:center;" onclick="event.stopPropagation(); applyDrugToRiskCriteria('${esc(r.id)}')">
                      ${isSelected ? '✓ Kriterlere Yansıtıldı' : '🎯 Kriterlere Yansıt'}
                    </button>
                    <button type="button" class="button" style="padding:6px 12px; font-size:11.5px; font-weight:700; width:100%;" onclick="event.stopPropagation(); detail('${r.id}')">
                      İncele →
                    </button>
                  </div>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;

  pagWrap.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:16px;">
      <div style="font-size:12px; color:var(--muted); font-weight:600;">
        Toplam <b>${total}</b> yeşil reçeteli ilaçtan <b>${startIdx + 1} - ${Math.min(endIdx, total)}</b> arası gösteriliyor.
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <button type="button" class="button secondary" style="font-size:11px; padding:6px 12px; font-weight:700;" onclick="handleRiskCriteriaDrugPage(${riskCriteriaDrugPage - 1})" ${riskCriteriaDrugPage <= 1 ? 'disabled' : ''}>
          ← Önceki
        </button>
        <span style="font-size:12px; font-weight:700; padding:0 8px; color:var(--ink);">
          ${riskCriteriaDrugPage} / ${totalPages}
        </span>
        <button type="button" class="button secondary" style="font-size:11px; padding:6px 12px; font-weight:700;" onclick="handleRiskCriteriaDrugPage(${riskCriteriaDrugPage + 1})" ${riskCriteriaDrugPage >= totalPages ? 'disabled' : ''}>
          Sonraki →
        </button>
      </div>
    </div>
  `;
}

function renderRiskCriteriaDrugSection() {
  const records = getV2Green400Records();
  const selectedDrug = riskCriteriaSelectedDrugId ? records.find(r => String(r.id) === String(riskCriteriaSelectedDrugId)) : null;

  if (records.length === 0) {
    return `
      <section class="glass panel" id="riskCriteriaDrugSectionContainer" style="padding: 24px; margin-bottom: 24px;">
        <div style="text-align:center; padding:40px 20px;">
          <div style="font-size:36px; margin-bottom:12px;">⏳</div>
          <h3 style="margin:0 0 6px; font-size:17px; font-family:Outfit; color:#0f2942;">
            Yeşil Reçete Kriz Verileri Yükleniyor (400 İlaç)...
          </h3>
          <p style="color:var(--muted); font-size:13px; margin:0 auto; max-width:500px;">
            FDA ve CMS Medicare veri tabanlarındaki 400 yeşil reçeteli ilaç kaydı hazırlanıyor ve senkronize ediliyor. Lütfen birkaç saniye bekleyin...
          </p>
        </div>
      </section>
    `;
  }

  return `
    <section class="glass panel" id="riskCriteriaDrugSectionContainer" style="padding: 24px; margin-bottom: 24px;">
      <!-- Başlık Bandı & Senkronizasyon Rozeti -->
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px; margin-bottom:20px;">
        <div>
          <div style="display:flex; align-items:center; gap:10px; margin-bottom:4px; flex-wrap:wrap;">
            <span style="font-size:24px;">🟢</span>
            <h2 style="margin:0; font-size:18px; font-family:Outfit; color:#0f2942;">
              4. İlaç Bazlı Risk Analiz Veri Kümesi (Yeşil Reçete Kapsamı · 400 İlaç)
            </h2>
            <span class="badge" id="riskCriteriaDrugFilteredCount" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-weight:800; font-size:12px; padding:4px 10px;">
              ${records.length} İlaç
            </span>
          </div>
          <p style="color:var(--muted); font-size:13px; margin:0; line-height:1.5;">
            Tedarik Krizleri panelindeki <b>"🟢 Tüm Yeşil Reçeteliler"</b> filtresiyle birebir senkronize çalışan 400 ilacın FDA kriz, yerli muadil ve CMS Medicare harcama verileri.
            Herhangi bir ilacın <b>"🎯 Kriterlere Yansıt"</b> butonuna tıklayarak yukarıdaki 8 ana risk kriterini (R₁–R₈) o ilacın reel parametreleriyle doldurabilir ve hesaplanan nihai risk puanını (R<sub>total</sub>) analiz edebilirsiniz.
          </p>
        </div>

        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <span class="badge" style="background:#f0fdf4; color:#15803d; border:1px solid #bbf7d0; font-weight:700; font-size:11px; padding:6px 12px; display:inline-flex; align-items:center; gap:6px;">
            <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#22c55e;"></span>
            Canlı Senkronize
          </span>
          <button type="button" class="button" style="font-size:11.5px; padding:8px 16px; font-weight:700; display:inline-flex; align-items:center; gap:6px;" onclick="exportRiskCriteriaGreenDrugsCSV()">
            📥 400 İlacın Verisini İndir (CSV)
          </button>
        </div>
      </div>

      <!-- Aktif Analiz Edilen İlaç Bandı -->
      ${selectedDrug ? `
        <div id="dsrdsActiveDrugBanner" class="dsrds-active-drug-banner">
          <div style="display:flex; align-items:center; gap:14px;">
            <div style="width:44px; height:44px; border-radius:10px; background:#2563eb; color:#fff; display:flex; align-items:center; justify-content:center; font-size:22px; font-weight:800; flex-shrink:0;">
              🎯
            </div>
            <div>
              <div style="font-size:11px; font-weight:800; color:#1d4ed8; text-transform:uppercase; letter-spacing:0.5px;">
                Aktif Analiz Edilen İlaç Seçildi:
              </div>
              <div style="font-size:16px; font-weight:800; color:#1e3a8a;">
                ${esc(selectedDrug.brand_name || selectedDrug.generic_name)}
                <span style="font-size:13px; font-weight:600; color:#3b82f6;">(INN: ${esc(selectedDrug.generic_name || '—')})</span>
              </div>
              <div style="font-size:12px; color:#475569; margin-top:2px;">
                🏢 Üretici: <b>${esc(selectedDrug.manufacturer || selectedDrug.vendor || '—')}</b> · 
                Menşe: <b>${esc(selectedDrug.greenData?.origin || 'İTHAL')}</b> (${selectedDrug.greenData?.localEquivCount === 0 ? '0 Yerli Muadil' : `${selectedDrug.greenData?.localEquivCount || 0} Muadil`}) · 
                Bu ilacın reel parametreleri yukarıdaki 8 ana kriter puanına (R₁–R₈) yansıtılmıştır.
              </div>
            </div>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="button secondary" style="font-size:11.5px; padding:6px 14px; font-weight:700; background:#fff;" onclick="clearSelectedRiskDrug()">
              ✕ Seçimi Kaldır / Sıfırla
            </button>
            <button type="button" class="button" style="font-size:11.5px; padding:6px 14px; font-weight:700;" onclick="scrollToRiskFormula()">
              ↑ Denkleme & Puanlara Git
            </button>
          </div>
        </div>
      ` : ''}

      <!-- Arama ve Filtreleme Kontrolleri -->
      <div style="background:#ffffff; border:1.5px solid #bcdcfa; border-radius:12px; padding:14px 18px; margin-bottom:18px; display:flex; flex-wrap:wrap; gap:12px; align-items:center; justify-content:space-between;">
        <div style="display:flex; flex-wrap:wrap; gap:10px; align-items:center; flex:1; min-width:300px;">
          <div style="position:relative; flex:1; min-width:220px; max-width:400px;">
            <input type="text" id="riskCriteriaDrugSearchInput" value="${esc(riskCriteriaDrugQuery)}" placeholder="400 yeşil reçeteli ilaçta ara (INN, marka, üretici)..." style="width:100%; height:36px; padding:0 12px 0 32px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12.5px; outline:none; box-sizing:border-box;" oninput="handleRiskCriteriaDrugSearch(this.value)">
            <span style="position:absolute; left:10px; top:9px; font-size:14px; color:#94a3b8;">🔍</span>
          </div>

          <select id="riskCriteriaDrugStatusSelect" style="height:36px; padding:0 10px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12px; font-weight:600; color:#334155; background:#fff;" onchange="handleRiskCriteriaDrugStatusFilter(this.value)">
            <option value="" ${riskCriteriaDrugStatusFilter === '' ? 'selected' : ''}>Tüm Kriz Durumları</option>
            <option value="Current" ${riskCriteriaDrugStatusFilter === 'Current' ? 'selected' : ''}>🚨 Güncel Kriz (Current)</option>
            <option value="Discontinued" ${riskCriteriaDrugStatusFilter === 'Discontinued' ? 'selected' : ''}>⚠️ Üretimi Durdurulacak</option>
          </select>

          <select id="riskCriteriaDrugRiskSelect" style="height:36px; padding:0 10px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12px; font-weight:600; color:#334155; background:#fff;" onchange="handleRiskCriteriaDrugRiskFilter(this.value)">
            <option value="" ${riskCriteriaDrugRiskFilter === '' ? 'selected' : ''}>Tüm Risk Düzeyleri</option>
            <option value="high" ${riskCriteriaDrugRiskFilter === 'high' ? 'selected' : ''}>🔴 Yüksek Risk (≥60)</option>
            <option value="med" ${riskCriteriaDrugRiskFilter === 'med' ? 'selected' : ''}>🟠 Orta Risk (40–59,9)</option>
            <option value="low" ${riskCriteriaDrugRiskFilter === 'low' ? 'selected' : ''}>🟢 Düşük Risk (&lt;40)</option>
          </select>

          ${(riskCriteriaDrugQuery || riskCriteriaDrugStatusFilter || riskCriteriaDrugRiskFilter) ? `
            <button type="button" class="button secondary" style="font-size:11px; padding:6px 12px; font-weight:700;" onclick="clearRiskCriteriaDrugFilters()">
              ✕ Filtreleri Temizle
            </button>
          ` : ''}
        </div>

        <div style="display:flex; align-items:center; gap:8px;">
          <span style="font-size:12px; color:var(--muted); font-weight:600;">Toplam Risk:</span>
          <button type="button" class="button secondary" style="font-size:11px; padding:6px 10px; font-weight:700; ${riskCriteriaDrugSort === 'asc' ? 'background:#dbeafe; color:#1d4ed8; border-color:#93c5fd;' : ''}" onclick="handleRiskCriteriaDrugSort('asc')" title="Toplam risk puanını düşükten yükseğe sırala">↑ Azdan Çoğa</button>
          <button type="button" class="button secondary" style="font-size:11px; padding:6px 10px; font-weight:700; ${riskCriteriaDrugSort === 'desc' ? 'background:#dbeafe; color:#1d4ed8; border-color:#93c5fd;' : ''}" onclick="handleRiskCriteriaDrugSort('desc')" title="Toplam risk puanını yüksekten düşüğe sırala">↓ Çoktan Aza</button>
          <span style="font-size:12px; color:var(--muted); font-weight:600;">Sayfa Başı:</span>
          <select style="height:32px; padding:0 6px; border:1px solid #cbd5e1; border-radius:6px; font-size:11.5px; font-weight:700;" onchange="handleRiskCriteriaDrugPageSize(this.value)">
            <option value="25" ${riskCriteriaDrugPageSize === 25 ? 'selected' : ''}>25 Kayıt</option>
            <option value="50" ${riskCriteriaDrugPageSize === 50 ? 'selected' : ''}>50 Kayıt</option>
            <option value="100" ${riskCriteriaDrugPageSize === 100 ? 'selected' : ''}>100 Kayıt</option>
            <option value="400" ${riskCriteriaDrugPageSize === 400 ? 'selected' : ''}>Tümü (400)</option>
          </select>
        </div>
      </div>

      <!-- Tablo Alanı -->
      <div id="riskCriteriaDrugTableWrap"></div>

      <!-- Sayfalama Alanı -->
      <div id="riskCriteriaDrugPaginationWrap"></div>
    </section>
  `;
}

// Global scope bindings for inline HTML event handlers
window.enterCriterion = enterCriterion;
window.leaveCriterion = leaveCriterion;
window.updateMainCriterionWeight = updateMainCriterionWeight;
window.updateMainCriterionScore = updateMainCriterionScore;
window.addSubCriterion = addSubCriterion;
window.removeSubCriterion = removeSubCriterion;
window.updateSubCriterionName = updateSubCriterionName;
window.updateSubCriterionWeight = updateSubCriterionWeight;
window.updateSubCriterionScore = updateSubCriterionScore;
window.distributeSubWeightsEqually = distributeSubWeightsEqually;
window.applySubScoreToMainCriterion = applySubScoreToMainCriterion;
window.clearSubCriteriaOfCriterion = clearSubCriteriaOfCriterion;
window.resetAllCriteriaWeightsToDefault = resetAllCriteriaWeightsToDefault;
window.setAllCriteriaScoresValue = setAllCriteriaScoresValue;
window.riskCriteriaState = riskCriteriaState;
window.getV2Green400Records = getV2Green400Records;
window.calculateOverallRiskScores = calculateOverallRiskScores;
window.getMedicareDataMatch = getMedicareDataMatch;
window.exportRiskCriteriaMatrixCSV = exportRiskCriteriaMatrixCSV;
window.enterEqualCriterion = enterEqualCriterion;
window.leaveEqualCriterion = leaveEqualCriterion;
window.handleEqualRiskDrugSearch = handleEqualRiskDrugSearch;
window.handleEqualRiskDrugPage = handleEqualRiskDrugPage;
window.handleEqualRiskDrugPageSize = handleEqualRiskDrugPageSize;
window.handleEqualRiskDrugSort = handleEqualRiskDrugSort;
window.handleScenarioComparisonSearch = handleScenarioComparisonSearch;
window.handleScenarioComparisonPage = handleScenarioComparisonPage;
window.handleScenarioComparisonPageSize = handleScenarioComparisonPageSize;
window.handleScenarioComparisonSort = handleScenarioComparisonSort;

window.handleRiskCriteriaDrugSearch = handleRiskCriteriaDrugSearch;
window.handleRiskCriteriaDrugStatusFilter = handleRiskCriteriaDrugStatusFilter;
window.handleRiskCriteriaDrugRiskFilter = handleRiskCriteriaDrugRiskFilter;
window.handleRiskCriteriaDrugPage = handleRiskCriteriaDrugPage;
window.handleRiskCriteriaDrugPageSize = handleRiskCriteriaDrugPageSize;
window.handleRiskCriteriaDrugSort = handleRiskCriteriaDrugSort;
window.clearRiskCriteriaDrugFilters = clearRiskCriteriaDrugFilters;
window.applyDrugToRiskCriteria = applyDrugToRiskCriteria;
window.clearSelectedRiskDrug = clearSelectedRiskDrug;
window.scrollToRiskFormula = scrollToRiskFormula;
window.exportRiskCriteriaGreenDrugsCSV = exportRiskCriteriaGreenDrugsCSV;

window.calculateR3FromAlternativeCount = calculateR3FromAlternativeCount;
window.getR3DistributionStats = getR3DistributionStats;
window.handleR3DrugSearch = handleR3DrugSearch;
window.handleR3TierFilter = handleR3TierFilter;
window.handleR3DrugPage = handleR3DrugPage;
window.applySingleDrugR3ToCriterion = applySingleDrugR3ToCriterion;
window.applyCollectiveR3ToCriterion = applyCollectiveR3ToCriterion;

window.calculateDrugR6Score = calculateDrugR6Score;
window.getDrugTherapeuticCategories = getDrugTherapeuticCategories;
window.getR6DistributionStats = getR6DistributionStats;
window.handleR6DrugSearch = handleR6DrugSearch;
window.handleR6ClassFilter = handleR6ClassFilter;
window.handleR6DrugPage = handleR6DrugPage;
window.applySingleDrugR6ToCriterion = applySingleDrugR6ToCriterion;
window.applyCollectiveR6ToCriterion = applyCollectiveR6ToCriterion;
window.calculateDrugR1Duration = calculateDrugR1Duration;
window.getR1DistributionStats = getR1DistributionStats;
window.handleR1DrugSearch = handleR1DrugSearch;
window.handleR1TierFilter = handleR1TierFilter;
window.handleR1DrugPage = handleR1DrugPage;
window.applySingleDrugR1ToCriterion = applySingleDrugR1ToCriterion;
window.applyCollectiveR1ToCriterion = applyCollectiveR1ToCriterion;
window.renderCriterion1DetailPage = renderCriterion1DetailPage;

window.calculateDrugR2Score = calculateDrugR2Score;
window.getR2DistributionStats = getR2DistributionStats;
window.handleR2DrugSearch = handleR2DrugSearch;
window.handleR2TierFilter = handleR2TierFilter;
window.handleR2DrugPage = handleR2DrugPage;
window.applySingleDrugR2ToCriterion = applySingleDrugR2ToCriterion;
window.applyCollectiveR2ToCriterion = applyCollectiveR2ToCriterion;
window.renderCriterion2DetailPage = renderCriterion2DetailPage;

window.calculateDrugR4Score = calculateDrugR4Score;
window.getR4DistributionStats = getR4DistributionStats;
window.handleR4DrugSearch = handleR4DrugSearch;
window.handleR4ScopeFilter = handleR4ScopeFilter;
window.handleR4DrugPage = handleR4DrugPage;
window.applySingleDrugR4ToCriterion = applySingleDrugR4ToCriterion;
window.applyCollectiveR4ToCriterion = applyCollectiveR4ToCriterion;
window.renderCriterion4DetailPage = renderCriterion4DetailPage;

window.calculateDrugR5Score = calculateDrugR5Score;
window.getR5DistributionStats = getR5DistributionStats;
window.handleR5DrugSearch = handleR5DrugSearch;
window.handleR5TierFilter = handleR5TierFilter;
window.handleR5DrugPage = handleR5DrugPage;
window.applySingleDrugR5ToCriterion = applySingleDrugR5ToCriterion;
window.applyCollectiveR5ToCriterion = applyCollectiveR5ToCriterion;
window.renderCriterion5DetailPage = renderCriterion5DetailPage;

window.calculateDrugR7Score = calculateDrugR7Score;
window.getR7DistributionStats = getR7DistributionStats;
window.handleR7DrugSearch = handleR7DrugSearch;
window.handleR7TierFilter = handleR7TierFilter;
window.handleR7DrugPage = handleR7DrugPage;
window.applySingleDrugR7ToCriterion = applySingleDrugR7ToCriterion;
window.applyCollectiveR7ToCriterion = applyCollectiveR7ToCriterion;
window.renderCriterion7DetailPage = renderCriterion7DetailPage;

window.calculateDrugR8Score = calculateDrugR8Score;
window.getR8DistributionStats = getR8DistributionStats;
window.handleR8DrugSearch = handleR8DrugSearch;
window.handleR8TierFilter = handleR8TierFilter;
window.handleR8DrugPage = handleR8DrugPage;
window.applySingleDrugR8ToCriterion = applySingleDrugR8ToCriterion;
window.applyCollectiveR8ToCriterion = applyCollectiveR8ToCriterion;
window.renderCriterion8DetailPage = renderCriterion8DetailPage;

function renderCriterion1DetailPage(c) {
  if (!c.subCriteria || c.subCriteria.length === 0) {
    c.subCriteria = [
      { id: 1, code: 'S_D', name: 'Kıtlık kayıt süresi göstergesi (İlk İlan – Son Güncelleme)', weight: 100, score: c.score || 30.4, dataStatus: 'available' }
    ];
  }

  const stats = getR1DistributionStats();
  const allDrugs = getV2Green400Records();

  let filteredR1Drugs = allDrugs.map(r => {
    const res = calculateDrugR1Duration(r, stats.dMax);
    return {
      record: r,
      diffDays: res.diffDays,
      years: res.years,
      sdScore: res.sdScore,
      level: res.level,
      tierKey: res.tierKey,
      color: res.color,
      bg: res.bg,
      border: res.border,
      badgeBg: res.badgeBg,
      badgeColor: res.badgeColor,
      initDateStr: res.initDateStr,
      updateDateStr: res.updateDateStr
    };
  });

  if (r1DrugFilterState.query) {
    const q = r1DrugFilterState.query.toLowerCase().trim();
    filteredR1Drugs = filteredR1Drugs.filter(item => {
      const r = item.record;
      const gn = (r.generic_name || '').toLowerCase();
      const bn = (r.brand_name || '').toLowerCase();
      const mf = (r.manufacturer || r.vendor || '').toLowerCase();
      const pr = (r.presentation || '').toLowerCase();
      const nd = (r.ndc || '').toLowerCase();
      return gn.includes(q) || bn.includes(q) || mf.includes(q) || pr.includes(q) || nd.includes(q);
    });
  }

  if (r1DrugFilterState.tierFilter !== 'all') {
    filteredR1Drugs = filteredR1Drugs.filter(item => item.tierKey === r1DrugFilterState.tierFilter);
  }

  const r1TotalFiltered = filteredR1Drugs.length;
  const r1PageSize = r1DrugFilterState.pageSize || 15;
  const r1TotalPages = Math.max(1, Math.ceil(r1TotalFiltered / r1PageSize));
  if (r1DrugFilterState.page > r1TotalPages) r1DrugFilterState.page = r1TotalPages;
  const r1StartIdx = (r1DrugFilterState.page - 1) * r1PageSize;
  const r1EndIdx = Math.min(r1StartIdx + r1PageSize, r1TotalFiltered);
  const r1PaginatedDrugs = filteredR1Drugs.slice(r1StartIdx, r1EndIdx);

  const subWeightSum = c.subCriteria.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
  const subScore = c.subCriteria.length > 0
    ? (subWeightSum > 0
        ? c.subCriteria.reduce((sum, s) => sum + ((Number(s.weight) || 0) * (Number(s.score) || 0)), 0) / subWeightSum
        : c.subCriteria.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / c.subCriteria.length)
    : 0;

  page.innerHTML = `
    <div style="margin-bottom: 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
      <button type="button" class="button secondary" style="font-size:12.5px; padding:10px 20px; display:inline-flex; align-items:center; gap:8px; font-weight:700; border:1.5px solid #bcdcfa;" onclick="leaveCriterion()">
        ← 8 Kriter Butonuna & Ana Ekrana Geri Dön
      </button>
      <div style="display:flex; align-items:center; gap:8px;">
        <span class="badge" style="background:#fff1f2; color:#e11d48; border:1.5px solid #fda4af; font-weight:800; font-size:12px; padding:6px 14px;">
          ⏳ R₁ Kıtlık Kayıt Süresi & Süreklilik Analizi
        </span>
      </div>
    </div>

    <section class="glass panel" style="border-left: 6px solid #e11d48; border-color:#fda4af; padding: 26px; margin-bottom: 22px; background: linear-gradient(180deg, rgba(255,255,255,0.95) 0%, #fff1f2 100%);">
      <!-- Kriter Başlık Bandı -->
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px; margin-bottom: 22px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <div class="dsrds-crit-badge" style="width:56px; height:56px; font-size:22px; background:linear-gradient(135deg, #f43f5e 0%, #e11d48 100%); box-shadow:0 4px 14px rgba(225, 29, 72, 0.35);">
            R₁
          </div>
          <div>
            <h1 style="margin:0; font-size:24px; font-family:Outfit; color:#0f2942; display:flex; align-items:center; gap:10px;">
              <span>⏳</span> Önceki Kıtlıklar ve Kıtlığın Devamlılığı
            </h1>
            <p style="color:#5a7590; font-size:13.5px; margin:4px 0 0; font-style:italic;">
              Previous shortages and persistence · Değişken Kodu: <b style="color:#e11d48;">R1</b>
            </p>
          </div>
        </div>

        <!-- Ağırlık ve Katsayı Ayar Kutusu -->
        <div style="display:flex; gap:14px; align-items:center; background:#ffffff; padding:12px 20px; border-radius:12px; border:1.5px solid #fda4af; box-shadow:0 4px 14px rgba(225,29,72,0.08);">
          <div>
            <small style="display:block; font-size:10.5px; color:var(--muted); font-weight:800; text-transform:uppercase;">Kriter Ağırlığı (w₁):</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" value="${c.weight}" style="width:68px; height:34px; font-weight:800; text-align:center; border:1.5px solid #cbd5e1; border-radius:8px; font-size:14px;" onchange="updateMainCriterionWeight(1, this.value)">
              <span style="font-weight:700; color:#e11d48; font-size:13px;">% (${(c.weight/100).toFixed(2)})</span>
            </div>
          </div>
          <div style="border-left:1.5px solid #fecdd3; padding-left:14px;">
            <small style="display:block; font-size:10.5px; color:var(--muted); font-weight:800; text-transform:uppercase;">Mevcut Risk Puanı (R₁):</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" step="0.1" value="${c.score}" style="width:72px; height:34px; font-weight:800; text-align:center; border:1.5px solid #cbd5e1; border-radius:8px; font-size:14px; color:#9f1239;" onchange="updateMainCriterionScore(1, this.value)">
              <span style="font-weight:700; color:var(--muted); font-size:13px;">/100</span>
            </div>
          </div>
          <div style="border-left:1.5px solid #fecdd3; padding-left:14px;">
            <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">Veri Durumu:</small>
            <span class="badge" style="background:#fef3c7; color:#92400e; border:1px solid #fde68a; font-weight:800; font-size:11px; padding:3px 8px; margin-top:3px; display:inline-block;">
              🟢 S_D Mevcut (%100) · R₁ = S_D
            </span>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 1: METODOLOJİ, ALT KRİTERLER & MATEMATİKSEL FORMÜL -->
      <div style="background:#ffffff; border:1.5px solid #fda4af; border-radius:14px; padding:22px; margin-bottom:22px; box-shadow:0 4px 16px rgba(225,29,72,0.04);">
        <div style="font-size:12px; font-weight:800; color:#e11d48; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:8px;">
          1. Metodoloji, Alt Kriterler ve Ağırlık Dağılımı:
        </div>
        <p style="font-size:13.5px; color:#334155; line-height:1.6; margin:0 0 14px;">
          <b>R₁</b> kriteri, FDA kriz kaydının devam ettiği süreyi ölçen tek bir göstergeye dayanır. Bu nedenle R₁, yalnızca hesaplanabilir olan <b>S_D</b> puanına eşittir.
        </p>

        <!-- Alt Kriterler Tablosu -->
        <div class="data-table" style="margin-bottom:16px; overflow-x:auto;">
          <table class="r1-table">
            <thead>
              <tr>
                <th style="width:260px;">Alt Kriter Tanımı</th>
                <th style="width:90px; text-align:center;">Değişken</th>
                <th style="width:110px; text-align:center;">Ağırlık</th>
                <th style="min-width:240px;">Mevcut Veri Durumu</th>
                <th style="min-width:260px;">Hesaplama & Metot</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="font-weight:700; color:#0f172a;">Kıtlık kayıt süresi göstergesi</td>
                <td style="text-align:center; font-weight:800; color:#e11d48; font-family:'DM Mono', monospace;">S_D</td>
                <td style="text-align:center; font-weight:800; color:#e11d48;">%100 (1.00)</td>
                <td>
                  <span class="badge" style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-weight:800; font-size:11px; padding:4px 9px;">
                    🟢 İlk ilan ve son güncelleme tarihleri mevcut
                  </span>
                </td>
                <td style="font-family:'DM Mono', monospace; font-size:12px; color:#0f4c81;">
                  S_D = 100 × (D_i / D_max)
                </td>
              </tr>
              <tr style="background:#fff1f2; font-weight:800;">
                <td style="color:#9f1239;">TOPLAM</td>
                <td style="text-align:center; color:#9f1239;">∑</td>
                <td style="text-align:center; color:#9f1239;">%100 (1.00)</td>
                <td colspan="2" style="color:#9f1239; font-size:12px;">
                  Tek bileşen hesaplanabilir (%100): R₁ = S_D
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Matematiksel Formül Blokları -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:14px; margin-bottom:16px;">
          <div style="background:#fff7ed; padding:14px 18px; border-radius:10px; border:1.5px solid #fed7aa;">
            <div style="font-size:11px; font-weight:800; color:#c2410c; text-transform:uppercase;">1. Kayıt Süresi (Gün Farkı):</div>
            <div style="font-family:'DM Mono', monospace; font-size:15px; font-weight:800; color:#9a3412; margin:6px 0;">
              D_i = Son Güncelleme Tarihi - İlk İlan Tarihi
            </div>
            <div style="font-size:11.5px; color:#7c2d12;">• D_i: İlgili ilacın kriz kayıt süresi (gün).</div>
          </div>

          <div style="background:#f0fdf4; padding:14px 18px; border-radius:10px; border:1.5px solid #bbf7d0;">
            <div style="font-size:11px; font-weight:800; color:#15803d; text-transform:uppercase;">2. Min-Max Normalizasyon (0–100):</div>
            <div style="font-family:'DM Mono', monospace; font-size:15px; font-weight:800; color:#166534; margin:6px 0;">
              S_D = 100 × ( D_i / D_max )
            </div>
            <div style="font-size:11.5px; color:#14532d;">• D_max = ${stats.dMax.toLocaleString('tr-TR')} gün (~${stats.avgYears > 10 ? '14.7' : '14.7'} yıl, veri setindeki en uzun süre).</div>
          </div>

          <div style="background:#fdf2f8; padding:14px 18px; border-radius:10px; border:1.5px solid #fbcfe8;">
            <div style="font-size:11px; font-weight:800; color:#be185d; text-transform:uppercase;">3. R₁ Nihai Denklemi:</div>
            <div style="font-family:'DM Mono', monospace; font-size:15px; font-weight:800; color:#9d174d; margin:6px 0;">
              R₁ = S_D
            </div>
            <div style="font-size:11.5px; color:#831843;">• R₁ yalnızca S_D kayıt süresi göstergesine bağlıdır.</div>
          </div>
        </div>

        <!-- Önemli Sınırlamalar & Kural Uyarı Kutusu -->
        <div style="display:flex; flex-direction:column; gap:10px;">
          <div style="background:#fffbeb; border-left:4px solid #f59e0b; padding:12px 16px; border-radius:0 8px 8px 0; font-size:12.5px; color:#78350f; line-height:1.55;">
            <b>⚠️ Önemli Sınırlama (Kıtlık Kayıt Süresi Göstergesi):</b> Bu fark, gerçek kıtlık süresini kesin olarak göstermez. FDA’daki son güncelleme tarihi, kıtlığın sona erdiği tarih değildir. Dolayısıyla bu değişkeni şimdilik <b>“kıtlık kayıt süresi göstergesi”</b> olarak adlandırmak daha doğru olur.
          </div>
          <div style="background:#fef2f2; border-left:4px solid #ef4444; padding:12px 16px; border-radius:0 8px 8px 0; font-size:12.5px; color:#7f1d1d; line-height:1.55;">
            <b>✅ R₁ Hesaplama Kuralı:</b> R₁ puanı doğrudan S_D değeridir. S_D, ilk ilan tarihi ile son güncelleme tarihi arasındaki gün farkının veri setindeki maksimum süreye göre 0–100 aralığında normalize edilmesiyle hesaplanır.
          </div>
        </div>
      </div>

      <!-- BÖLÜM 2: 400 YEŞİL REÇETELİ İLAÇ ANALİZİ & KOLEKTİF AKTARIM -->
      <div style="background:#ffffff; border:1.5px solid #fda4af; border-radius:14px; padding:22px; margin-bottom:22px; box-shadow:0 4px 16px rgba(225,29,72,0.04);">
        <div style="font-size:12px; font-weight:800; color:#e11d48; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:12px;">
          2. 400 Yeşil Reçeteli İlaç Kıtlık Kayıt Süresi Analiz Özeti:
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:14px; margin-bottom:16px;">
          <div style="background:#fff1f2; padding:14px; border-radius:10px; border:1px solid #fecdd3; text-align:center;">
            <small style="color:#9f1239; font-weight:800; font-size:11px; text-transform:uppercase;">Maksimum Kayıt (D_max):</small>
            <div style="font-size:24px; font-weight:800; color:#e11d48; font-family:Outfit; margin-top:2px;">
              ${stats.dMax.toLocaleString('tr-TR')} Gün
            </div>
            <small style="color:#64748b; font-size:11px; font-weight:600;">~14.7 Yıl (${esc(stats.maxDrug?.generic_name || 'Fentanyl Citrate')})</small>
          </div>

          <div style="background:#f8fafc; padding:14px; border-radius:10px; border:1px solid #e2e8f0; text-align:center;">
            <small style="color:#475569; font-weight:800; font-size:11px; text-transform:uppercase;">Ortalama Kayıt Süresi:</small>
            <div style="font-size:24px; font-weight:800; color:#1e293b; font-family:Outfit; margin-top:2px;">
              ${stats.avgDays.toLocaleString('tr-TR')} Gün
            </div>
            <small style="color:#64748b; font-size:11px; font-weight:600;">~${stats.avgYears} Yıl Ortalama Devamlılık</small>
          </div>

          <div style="background:#fff7ed; padding:14px; border-radius:10px; border:1px solid #fed7aa; text-align:center;">
            <small style="color:#c2410c; font-weight:800; font-size:11px; text-transform:uppercase;">Ortalama S_D Skoru:</small>
            <div style="font-size:24px; font-weight:800; color:#ea580c; font-family:Outfit; margin-top:2px;">
              ${stats.avgSd} / 100
            </div>
            <small style="color:#64748b; font-size:11px; font-weight:600;">Orta Risk Bandı</small>
          </div>

          <div style="background:#f0fdf4; padding:14px; border-radius:10px; border:1px solid #bbf7d0; text-align:center;">
            <small style="color:#15803d; font-weight:800; font-size:11px; text-transform:uppercase;">Tarih Veri Kapsamı:</small>
            <div style="font-size:24px; font-weight:800; color:#16a34a; font-family:Outfit; margin-top:2px;">
              ${stats.total} / ${stats.total}
            </div>
            <small style="color:#15803d; font-size:11px; font-weight:700;">%100 Eksiksiz Tarih Eşleşmesi</small>
          </div>
        </div>

        <!-- Kolektif Aktarım Bandı -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; background:#fff1f2; padding:14px 18px; border-radius:10px; border:1.5px solid #fecdd3;">
          <div style="font-size:13px; color:#9f1239; font-weight:600;">
            📊 <b>Kolektif Veri Aktarımı:</b> 400 ilacın tamamının ortalama kayıt süresi göstergesini (<b>S_D: ${stats.avgSd}</b>) ana denkleme R₁ kriteri olarak yansıtabilirsiniz.
          </div>
          <button type="button" class="button" style="background:#e11d48; border-color:#be123c; font-size:12px; padding:8px 18px; font-weight:800; box-shadow:0 2px 8px rgba(225,29,72,0.3);" onclick="applyCollectiveR1ToCriterion()">
            🎯 400 İlacın Ortalama Kayıt Süresi Puanını (S_D: ${stats.avgSd}) R₁'e Ata
          </button>
        </div>
      </div>

      <!-- BÖLÜM 3: 400 İLAÇ BAZINDA KITLIK KAYIT SÜRESİ VE S_D TABLOSU -->
      <div style="background:#ffffff; border:1.5px solid #fda4af; border-radius:14px; padding:22px; margin-bottom:22px; box-shadow:0 4px 16px rgba(225,29,72,0.04);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:16px;">
          <div>
            <div style="font-size:12px; font-weight:800; color:#e11d48; text-transform:uppercase; letter-spacing:0.5px;">
              3. 400 Yeşil Reçeteli İlaç Kıtlık Kayıt Süresi ($S_D$) ve Risk Tablosu:
            </div>
            <p style="font-size:12.5px; color:#64748b; margin:2px 0 0;">
              Her ilacın FDA ilk ilan ve son güncelleme tarihleri taranarak kayıt süresi (gün) hesaplanmış ve D_max normalizasyonuyla S_D risk puanı atanmıştır.
            </p>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <input type="text" placeholder="İlaç adı, üretici veya form ara..." value="${esc(r1DrugFilterState.query)}" style="height:34px; width:250px; font-size:12px; border:1.5px solid #cbd5e1; border-radius:8px; padding:0 10px;" oninput="handleR1DrugSearch(this.value)">
          </div>
        </div>

        <!-- Filtre Butonları -->
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:16px;">
          <button type="button" class="r1-filter-btn ${r1DrugFilterState.tierFilter === 'all' ? 'active' : ''}" onclick="handleR1TierFilter('all')">
            Tüm Yeşil Reçeteliler (${stats.total})
          </button>
          <button type="button" class="r1-filter-btn ${r1DrugFilterState.tierFilter === 'kritik' ? 'active' : ''}" onclick="handleR1TierFilter('kritik')">
            🔴 Kritik (${stats.tiers[0].count}) · ≥11.8 Yıl
          </button>
          <button type="button" class="r1-filter-btn ${r1DrugFilterState.tierFilter === 'cokYuksek' ? 'active' : ''}" onclick="handleR1TierFilter('cokYuksek')">
            🟠 Çok Yüksek (${stats.tiers[1].count}) · 8.8–11.8 Yıl
          </button>
          <button type="button" class="r1-filter-btn ${r1DrugFilterState.tierFilter === 'yuksek' ? 'active' : ''}" onclick="handleR1TierFilter('yuksek')">
            🟡 Yüksek (${stats.tiers[2].count}) · 5.9–8.8 Yıl
          </button>
          <button type="button" class="r1-filter-btn ${r1DrugFilterState.tierFilter === 'orta' ? 'active' : ''}" onclick="handleR1TierFilter('orta')">
            🔵 Orta (${stats.tiers[3].count}) · 2.9–5.9 Yıl
          </button>
          <button type="button" class="r1-filter-btn ${r1DrugFilterState.tierFilter === 'dusuk' ? 'active' : ''}" onclick="handleR1TierFilter('dusuk')">
            🟢 Düşük (${stats.tiers[4].count}) · <2.9 Yıl
          </button>
        </div>

        <!-- Tablo -->
        <div class="data-table" style="overflow-x:auto;">
          <table class="r1-table">
            <thead>
              <tr>
                <th style="width:35px; text-align:center;">#</th>
                <th style="min-width:220px;">İlaç / Sunum Formu</th>
                <th style="min-width:180px;">Ruhsat Sahibi (Üretici)</th>
                <th style="min-width:115px; text-align:center;">İlk İlan Tarihi</th>
                <th style="min-width:115px; text-align:center;">Son Güncelleme</th>
                <th style="min-width:130px; text-align:center;">Kayıt Süresi (D_i)</th>
                <th style="min-width:130px; text-align:center;">S_D Puanı</th>
                <th style="min-width:150px; text-align:center;">R₁ Puanı Atama</th>
              </tr>
            </thead>
            <tbody>
              ${r1PaginatedDrugs.length === 0 ? `
                <tr>
                  <td colspan="8" style="text-align:center; padding:30px; color:#64748b;">
                    Arama kriterine uygun yeşil reçeteli ilaç bulunamadı.
                  </td>
                </tr>
              ` : r1PaginatedDrugs.map((item, idx) => {
                const seq = r1StartIdx + idx + 1;
                const r = item.record;
                const isSelected = riskCriteriaSelectedDrugId && String(riskCriteriaSelectedDrugId) === String(r.id);
                return `
                  <tr style="border-bottom:1px solid #f1f5f9; ${isSelected ? 'background:#fff1f2;' : ''}">
                    <td style="text-align:center; font-weight:700; color:#64748b;">${seq}</td>
                    <td>
                      <div style="font-weight:700; color:#0f172a; font-size:13px;">${esc(r.generic_name || r.brand_name || '—')}</div>
                      <div style="font-size:11.5px; color:#64748b; margin-top:2px;">${esc(r.presentation || '—')}</div>
                    </td>
                    <td>
                      <span style="font-weight:600; color:#334155; font-size:12px;">🏢 ${esc(r.manufacturer || r.vendor || '—')}</span>
                    </td>
                    <td style="text-align:center; font-size:12px; color:#475569; font-weight:600;">
                      ${esc(item.initDateStr || '—')}
                    </td>
                    <td style="text-align:center; font-size:12px; color:#0f172a; font-weight:700;">
                      ${esc(item.updateDateStr || '—')}
                    </td>
                    <td style="text-align:center;">
                      <div style="font-weight:800; color:#9f1239; font-size:12.5px;">${item.diffDays.toLocaleString('tr-TR')} Gün</div>
                      <div style="font-size:11px; color:#64748b;">${item.years} Yıl</div>
                    </td>
                    <td style="text-align:center;">
                      <div style="display:inline-flex; align-items:center; gap:6px;">
                        <span class="badge" style="background:${item.badgeBg}; color:${item.badgeColor}; border:1px solid ${item.border}; font-weight:800; font-size:11.5px; padding:3px 8px;">
                          ${item.sdScore}/100
                        </span>
                        <small style="font-weight:700; color:${item.color}; font-size:11px;">(${item.level})</small>
                      </div>
                    </td>
                    <td style="text-align:center;">
                      <button type="button" class="button secondary" style="font-size:11px; padding:5px 10px; font-weight:700; color:#be123c; border-color:#fecdd3; background:#fff;" onclick="applySingleDrugR1ToCriterion('${esc(r.id)}')">
                        🎯 Bu Puanı (${item.sdScore}) R₁'e Ata
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <!-- Sayfalama Kontrolleri -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:14px;">
          <div style="font-size:12px; color:var(--muted); font-weight:600;">
            Filtrelenen <b>${r1TotalFiltered}</b> yeşil reçeteli ilaçtan <b>${r1StartIdx + 1} - ${r1EndIdx}</b> arası listeleniyor.
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button type="button" class="button secondary" style="font-size:11px; padding:5px 12px; font-weight:700;" onclick="handleR1DrugPage(${r1DrugFilterState.page - 1})" ${r1DrugFilterState.page <= 1 ? 'disabled' : ''}>
              ← Önceki
            </button>
            <span style="font-size:12px; font-weight:700; padding:0 8px; color:var(--ink);">
              ${r1DrugFilterState.page} / ${r1TotalPages}
            </span>
            <button type="button" class="button secondary" style="font-size:11px; padding:5px 12px; font-weight:700;" onclick="handleR1DrugPage(${r1DrugFilterState.page + 1})" ${r1DrugFilterState.page >= r1TotalPages ? 'disabled' : ''}>
              Sonraki →
            </button>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 4: R₁ = S_D -->
      <div class="dsrds-boxed-formula" style="margin-bottom: 22px; border-color:#fecdd3;">
        <div style="font-size:11px; font-weight:800; color:#e11d48; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
          Kriter İçi Matematiksel Alt Gösterge Denklem Sistemi:
        </div>
        <div style="font-family:'DM Mono', monospace, Consolas; font-size:16px; font-weight:800; color:#9f1239; margin:8px 0; background:#fff1f2; padding:12px 16px; border-radius:8px; border:1px solid #fecdd3;">
          R₁ = S_D = 100 × (D_i / D_max)
        </div>
        <div style="font-size:12px; color:#475569; line-height:1.6; margin-top:8px;">
          • <b>R₁</b>: Önceki kıtlıklar ve süreklilik kriterinin nihai risk puanı (0–100).<br>
          • <b>S_D</b>: İlk ilan ile son güncelleme arasındaki kayıt süresinin 0–100 normalize edilmiş puanı.<br>
          • R₁ hesabında S_D'nin ağırlığı %100'dür.
        </div>
      </div>

      <div class="crit-action-bar" style="margin-bottom: 20px;">
        <button type="button" class="button" style="display:none; font-size:12px; padding:9px 18px; font-weight:700; background:#e11d48; border-color:#be123c;" onclick="addSubCriterion(1)">
          ➕ Yeni Alt Gösterge Ekle (S₁<sub>j</sub>)
        </button>
        <button type="button" class="button secondary" style="display:none; font-size:12px; padding:9px 18px; font-weight:700;" onclick="distributeSubWeightsEqually(1)">
          ⚖ Alt Ağırlıkları Eşit Dağıt
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#fff1f2; color:#be123c; border-color:#fecdd3; font-weight:700;" onclick="applySubScoreToMainCriterion(1)">
          ✓ Alt Göstergelerden Hesaplananı Aktar
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#fff1f2; color:#be123c; border-color:#fecdd3; margin-left:auto; font-weight:700;" onclick="clearSubCriteriaOfCriterion(1)">
          🗑 Temizle
        </button>
      </div>

      <div class="data-table" style="background:#ffffff; border-radius:12px; border:1.5px solid #fda4af; overflow:hidden;">
        <table class="sub-crit-table">
          <thead>
            <tr style="background: #fff1f2;">
              <th style="width:50px; text-align:center;">j</th>
              <th style="min-width:280px;">Alt Gösterge Tanımı</th>
              <th style="width:140px; text-align:center;">Veri Durumu</th>
              <th style="width:150px; text-align:center;">Alt Ağırlık (a₁<sub>j</sub>, %)</th>
              <th style="width:150px; text-align:center;">Risk Puanı (S₁<sub>j</sub>, 0-100)</th>
              <th style="width:140px; text-align:center;">Ağırlıklı Katkı</th>
              <th style="width:70px; text-align:center;">Sil</th>
            </tr>
          </thead>
          <tbody>
            ${c.subCriteria.map((sub, idx) => {
              const contrib = ((Number(sub.weight) || 0) * (Number(sub.score) || 0) / 100).toFixed(2);
              const isInsufficient = sub.dataStatus === 'insufficient';
              return `
                <tr>
                  <td style="text-align:center; font-weight:700; color:var(--muted);">${idx + 1}</td>
                  <td>
                    <input type="text" value="${esc(sub.name)}" placeholder="Alt gösterge adını girin..." onchange="updateSubCriterionName(1, ${sub.id}, this.value)" oninput="updateSubCriterionName(1, ${sub.id}, this.value)">
                  </td>
                  <td style="text-align:center;">
                    ${isInsufficient ? `
                      <span class="r1-badge-insufficient">⚠️ Veri Yetersiz</span>
                    ` : `
                      <span class="badge" style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-weight:800; font-size:10.5px; padding:2px 7px;">🟢 Mevcut</span>
                    `}
                  </td>
                  <td>
                    <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                      <input type="number" min="0" max="100" value="${sub.weight}" style="text-align:center; font-weight:700;" onchange="updateSubCriterionWeight(1, ${sub.id}, this.value)">
                      <span style="font-size:11px; font-weight:700; color:var(--muted)">%</span>
                    </div>
                  </td>
                  <td>
                    <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                      <input type="number" min="0" max="100" step="0.1" value="${sub.score}" style="text-align:center; font-weight:700; ${isInsufficient ? 'color:#64748b; background:#f8fafc;' : 'color:#9f1239;'}" onchange="updateSubCriterionScore(1, ${sub.id}, this.value)">
                      <span style="font-size:11px; font-weight:700; color:var(--muted)">/100</span>
                    </div>
                  </td>
                  <td style="text-align:center; font-weight:700; color:#e11d48;">
                    +${contrib}
                  </td>
                  <td style="text-align:center;">
                    <button type="button" title="Sil" style="border:0; background:none; cursor:pointer; font-size:16px; color:#ef4444;" onclick="removeSubCriterion(1, ${sub.id})">
                      🗑
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderCriterion2DetailPage(c) {
  if (!c.subCriteria || c.subCriteria.length < 3) {
    c.subCriteria = [
      { id: 1, code: 'S_D', name: 'Talep düzeyi göstergesi (15 Aylık Medicare Part D Reçete Sayısı - Q_i)', weight: 30, score: 57.8, dataStatus: 'available' },
      { id: 2, code: 'S_A', name: 'Bulunabilirlik risk göstergesi (FDA Stok / Tedarik Durumu)', weight: 40, score: 43.2, dataStatus: 'available' },
      { id: 3, code: 'S_N', name: 'Talep artışı ve kapasite yetersizliği kök neden göstergesi', weight: 30, score: 40.8, dataStatus: 'available' }
    ];
  }

  const stats = getR2DistributionStats();
  const allDrugs = getV2Green400Records();

  let filteredR2Drugs = allDrugs.map(r => {
    const r2 = calculateDrugR2Score(r, stats.maxQ);
    return {
      record: r,
      claims: r2.claims,
      isMissingClaims: r2.isMissingClaims,
      claimsDisplay: r2.claimsDisplay,
      sdScore: r2.sdScore,
      sdLabel: r2.sdLabel,
      sdStatus: r2.sdStatus,
      saScore: r2.saScore,
      saLabel: r2.saLabel,
      saLevel: r2.saLevel,
      snScore: r2.snScore,
      snLabel: r2.snLabel,
      snStatus: r2.snStatus,
      rawScore: r2.rawScore,
      score: r2.score,
      level: r2.level,
      tierKey: r2.tierKey,
      color: r2.color,
      bg: r2.bg,
      border: r2.border,
      badgeBg: r2.badgeBg,
      badgeColor: r2.badgeColor
    };
  });

  if (r2DrugFilterState.query) {
    const q = r2DrugFilterState.query.toLowerCase().trim();
    filteredR2Drugs = filteredR2Drugs.filter(item => {
      const r = item.record;
      const gn = (r.generic_name || '').toLowerCase();
      const bn = (r.brand_name || '').toLowerCase();
      const mf = (r.manufacturer || r.vendor || '').toLowerCase();
      const pr = (r.presentation || '').toLowerCase();
      const nd = (r.ndc || '').toLowerCase();
      return gn.includes(q) || bn.includes(q) || mf.includes(q) || pr.includes(q) || nd.includes(q);
    });
  }

  if (r2DrugFilterState.tierFilter !== 'all') {
    if (r2DrugFilterState.tierFilter === 'missing_claims') {
      filteredR2Drugs = filteredR2Drugs.filter(item => item.isMissingClaims);
    } else {
      filteredR2Drugs = filteredR2Drugs.filter(item => item.tierKey === r2DrugFilterState.tierFilter);
    }
  }

  const r2TotalFiltered = filteredR2Drugs.length;
  const r2PageSize = r2DrugFilterState.pageSize || 15;
  const r2TotalPages = Math.max(1, Math.ceil(r2TotalFiltered / r2PageSize));
  if (r2DrugFilterState.page > r2TotalPages) r2DrugFilterState.page = r2TotalPages;
  const r2StartIdx = (r2DrugFilterState.page - 1) * r2PageSize;
  const r2EndIdx = Math.min(r2StartIdx + r2PageSize, r2TotalFiltered);
  const r2PaginatedDrugs = filteredR2Drugs.slice(r2StartIdx, r2EndIdx);

  const subWeightSum = c.subCriteria.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
  const subScore = c.subCriteria.length > 0
    ? (subWeightSum > 0
        ? c.subCriteria.reduce((sum, s) => sum + ((Number(s.weight) || 0) * (Number(s.score) || 0)), 0) / subWeightSum
        : c.subCriteria.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / c.subCriteria.length)
    : 0;

  page.innerHTML = `
    <div style="margin-bottom: 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
      <button type="button" class="button secondary" style="font-size:12.5px; padding:10px 20px; display:inline-flex; align-items:center; gap:8px; font-weight:700; border:1.5px solid #bcdcfa;" onclick="leaveCriterion()">
        ← 8 Kriter Butonuna & Ana Ekrana Geri Dön
      </button>
      <div style="display:flex; align-items:center; gap:8px;">
        <span class="badge" style="background:#fff7ed; color:#ea580c; border:1.5px solid #fdba74; font-weight:800; font-size:12px; padding:6px 14px;">
          ⚖️ R₂ Talep–Stok Dengesizliği Risk Modeli
        </span>
      </div>
    </div>

    <section class="glass panel" style="border-left: 6px solid #ea580c; border-color:#fdba74; padding: 26px; margin-bottom: 22px; background: linear-gradient(180deg, rgba(255,255,255,0.95) 0%, #fff7ed 100%);">
      <!-- Kriter Başlık Bandı -->
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px; margin-bottom: 22px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <div class="dsrds-crit-badge" style="width:56px; height:56px; font-size:22px; background:linear-gradient(135deg, #f97316 0%, #ea580c 100%); box-shadow:0 4px 14px rgba(234, 88, 12, 0.35);">
            R₂
          </div>
          <div>
            <h1 style="margin:0; font-size:24px; font-family:Outfit; color:#0f2942; display:flex; align-items:center; gap:10px;">
              <span>⚖️</span> Talep–Stok Dengesizliği Analizi
            </h1>
            <p style="color:#5a7590; font-size:13.5px; margin:4px 0 0; font-style:italic;">
              Demand–stock imbalance · Değişken Kodu: <b style="color:#ea580c;">R2</b> · Ana Denklem Ağırlığı: <b style="color:#ea580c;">%18 (0.18)</b>
            </p>
          </div>
        </div>

        <!-- Ağırlık ve Katsayı Ayar Kutusu -->
        <div style="display:flex; gap:14px; align-items:center; background:#ffffff; padding:12px 20px; border-radius:12px; border:1.5px solid #fdba74; box-shadow:0 4px 14px rgba(234,88,12,0.08);">
          <div>
            <small style="display:block; font-size:10.5px; color:var(--muted); font-weight:800; text-transform:uppercase;">Kriter Ağırlığı (w₂):</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" value="${c.weight}" style="width:68px; height:34px; font-weight:800; text-align:center; border:1.5px solid #cbd5e1; border-radius:8px; font-size:14px;" onchange="updateMainCriterionWeight(2, this.value)">
              <span style="font-weight:700; color:#ea580c; font-size:13px;">% (${(c.weight/100).toFixed(2)})</span>
            </div>
          </div>
          <div style="border-left:1.5px solid #fed7aa; padding-left:14px;">
            <small style="display:block; font-size:10.5px; color:var(--muted); font-weight:800; text-transform:uppercase;">Mevcut Risk Puanı (R₂):</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" step="0.1" value="${c.score}" style="width:72px; height:34px; font-weight:800; text-align:center; border:1.5px solid #cbd5e1; border-radius:8px; font-size:14px; color:#c2410c;" onchange="updateMainCriterionScore(2, this.value)">
              <span style="font-weight:700; color:var(--muted); font-size:13px;">/100</span>
            </div>
          </div>
          <div style="border-left:1.5px solid #fed7aa; padding-left:14px;">
            <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">Veri Durumu:</small>
            <span class="badge" style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-weight:800; font-size:11px; padding:3px 8px; margin-top:3px; display:inline-block;">
              🟢 3 Bileşen de Aktif (%100 Hesaplanabilir)
            </span>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 1: METODOLOJİ, ALT KRİTERLER & MATEMATİKSEL FORMÜL -->
      <div style="background:#ffffff; border:1.5px solid #fdba74; border-radius:14px; padding:22px; margin-bottom:22px; box-shadow:0 4px 16px rgba(234,88,12,0.04);">
        <div style="font-size:12px; font-weight:800; color:#ea580c; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:8px;">
          1. Metodoloji, Alt Kriterler ve Ağırlık Dağılımı:
        </div>
        <p style="font-size:13.5px; color:#334155; line-height:1.6; margin:0 0 14px;">
          <b>R₂</b> kriteri, piyasadaki reçete talep hacmi (CMS Medicare Part D), üreticinin beyan ettiği fiziksel stok bulunabilirlik durumu (FDA Availability) ve krizin talep artışı/kapasite yetersizliğinden kaynaklanma durumunu ağırlıklandırarak 0–100 aralığında bileşik bir talep-stok dengesizlik riski üretir.
        </p>

        <!-- Alt Kriterler Tablosu -->
        <div class="data-table" style="margin-bottom:16px; overflow-x:auto;">
          <table class="r2-table">
            <thead>
              <tr>
                <th style="width:260px;">Alt Kriter Tanımı</th>
                <th style="width:90px; text-align:center;">Değişken</th>
                <th style="width:110px; text-align:center;">Ağırlık</th>
                <th style="min-width:260px;">Mevcut Veri Durumu</th>
                <th style="min-width:280px;">Hesaplama & Metot</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="font-weight:700; color:#0f172a;">1. Talep Düzeyi Puanı (Medicare Reçete Sayısı)</td>
                <td style="text-align:center; font-weight:800; color:#ea580c; font-family:'DM Mono', monospace;">S_D</td>
                <td style="text-align:center; font-weight:800; color:#ea580c;">%30 (0.30)</td>
                <td>
                  <span class="badge" style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-weight:800; font-size:11px; padding:3px 8px;">
                    🟢 294 İlaç Reçeteli (Mevcut)
                  </span>
                  <span class="badge" style="background:#fef3c7; color:#92400e; border:1px solid #fcd34d; font-weight:800; font-size:11px; padding:3px 8px; margin-left:4px;">
                    ⚠️ 106 İlaçta Eksik Veri (0 Puan)
                  </span>
                </td>
                <td style="font-family:'DM Mono', monospace; font-size:12px; color:#0f4c81;">
                  S_D = 100 × [ ln(1 + Q_i) / ln(1 + Q_max) ]
                </td>
              </tr>
              <tr>
                <td style="font-weight:700; color:#0f172a;">2. Bulunabilirlik Risk Puanı (FDA Stok Durumu)</td>
                <td style="text-align:center; font-weight:800; color:#ea580c; font-family:'DM Mono', monospace;">S_A</td>
                <td style="text-align:center; font-weight:800; color:#ea580c;">%40 (0.40)</td>
                <td>
                  <span class="badge" style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-weight:800; font-size:11px; padding:4px 9px;">
                    🟢 FDA Bildirimi Mevcut (400 İlaç Birebir Eşleşti)
                  </span>
                </td>
                <td style="font-size:12px; color:#334155;">
                  Available: <b>20</b> · Limited: <b>60</b> · Lim/Unavail: <b>80</b> · Unavailable: <b>100</b>
                </td>
              </tr>
              <tr>
                <td style="font-weight:700; color:#0f172a;">3. Talep Artışı / Kapasite Yetersizliği Puanı</td>
                <td style="text-align:center; font-weight:800; color:#ea580c; font-family:'DM Mono', monospace;">S_N</td>
                <td style="text-align:center; font-weight:800; color:#ea580c;">%30 (0.30)</td>
                <td>
                  <span class="badge" style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-weight:800; font-size:11px; padding:4px 9px;">
                    🟢 FDA Kriz Nedeni Mevcut (104 Talep/Kapasite Şoku)
                  </span>
                </td>
                <td style="font-size:12px; color:#334155;">
                  Talep/Kapasite Nedeni: <b>100</b> · Başka Neden: <b>20 (Taban)</b> · Boş: <b>0</b>
                </td>
              </tr>
              <tr style="background:#fff7ed; font-weight:800;">
                <td style="color:#9a3412;">TOPLAM AĞIRLIKLI R₂ MODELİ</td>
                <td style="text-align:center; color:#9a3412;">∑</td>
                <td style="text-align:center; color:#9a3412;">%100 (1.00)</td>
                <td colspan="2" style="color:#9a3412; font-size:12.5px; font-family:'DM Mono', monospace;">
                  R₂ = 0.30 × S_D + 0.40 × S_A + 0.30 × S_N
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Matematiksel Formül Blokları -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:14px; margin-bottom:16px;">
          <div style="background:#fff7ed; padding:14px 18px; border-radius:10px; border:1.5px solid #fed7aa;">
            <div style="font-size:11px; font-weight:800; color:#c2410c; text-transform:uppercase;">1. S_D — Talep Düzeyi Formülü:</div>
            <div style="font-family:'DM Mono', monospace; font-size:14px; font-weight:800; color:#9a3412; margin:6px 0;">
              S_D = 100 × [ ln(1 + Q_i) / ln(1 + Q_max) ]
            </div>
            <div style="font-size:12px; color:#7c2d12; line-height:1.45;">
              • <b>Q_i</b>: İlacın 15 aylık Medicare reçete sayısı.<br>
              • <b>Q_max</b>: <b>10,757,524</b> (Clonazepam Tablet).<br>
              • Log normalizasyonu uçurum farkları dengeler.<br>
              • <b>⚠️ Eksik Veri Kuralı:</b> Reçete miktarı bilinmeyen (Part D kaydı olmayan / klinik) ilaçlarda <b>⚠️ Eksik Veri</b> uyarısı gösterilir ve S_D = 0 puan atanır.
            </div>
          </div>

          <div style="background:#f0fdf4; padding:14px 18px; border-radius:10px; border:1.5px solid #bbf7d0;">
            <div style="font-size:11px; font-weight:800; color:#15803d; text-transform:uppercase;">2. S_A — Bulunabilirlik Risk Skalası:</div>
            <div style="font-family:'DM Mono', monospace; font-size:12.5px; font-weight:800; color:#166534; margin:6px 0;">
              Available: 20 · Limited: 60<br>
              Unavailable / Limited: 80 · Unavailable: 100
            </div>
            <div style="font-size:12px; color:#14532d; line-height:1.45;">
              • FDA stok bildirimine göre piyasada ilacın fiziksel tedarik edilebilirlik kısıtını puanlar.
            </div>
          </div>

          <div style="background:#fef2f2; padding:14px 18px; border-radius:10px; border:1.5px solid #fecaca;">
            <div style="font-size:11px; font-weight:800; color:#b91c1c; text-transform:uppercase;">3. S_N — Talep Artışı / Kapasite Kuralı:</div>
            <div style="font-family:'DM Mono', monospace; font-size:12.5px; font-weight:800; color:#991b1b; margin:6px 0;">
              Talep/Kapasite: 100 · Başka Neden: 20 · Boş: 0
            </div>
            <div style="font-size:12px; color:#7f1d1d; line-height:1.45;">
              • Kriz gerekçesinde talep artışı/kapasite yetersizliği varsa 100, başka neden varsa 20 taban puan atanır.
            </div>
          </div>

          <div style="background:#faf5ff; padding:14px 18px; border-radius:10px; border:1.5px solid #e9d5ff;">
            <div style="font-size:11px; font-weight:800; color:#7e22ce; text-transform:uppercase;">4. Nihai Ağırlıklı R₂ Skoru:</div>
            <div style="font-family:'DM Mono', monospace; font-size:13.5px; font-weight:800; color:#6b21a8; margin:6px 0;">
              R₂ = 0.30 S_D + 0.40 S_A + 0.30 S_N
            </div>
            <div style="font-size:12px; color:#581c87; line-height:1.45;">
              • 3 alt bileşenin ağırlıklı toplamı ile 0–100 aralığında bileşik talep-stok dengesizlik endeksi.
            </div>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 2: 400 YEŞİL REÇETELİ İLAÇ İSTATİSTİK ÖZETİ & KOLEKTİF AKTARIM -->
      <div style="background:#ffffff; border:1.5px solid #fdba74; border-radius:14px; padding:22px; margin-bottom:22px; box-shadow:0 4px 16px rgba(234,88,12,0.04);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:16px;">
          <div>
            <div style="font-size:12px; font-weight:800; color:#ea580c; text-transform:uppercase; letter-spacing:0.5px;">
              2. 400 Yeşil Reçeteli İlaç İstatistik Dağılımı ve Kolektif Puan:
            </div>
            <p style="font-size:13px; color:#64748b; margin:3px 0 0;">
              Veri tabanındaki 400 yeşil reçeteli ilacın CMS Medicare Part D reçeteleri, FDA stok bildirimleri ve kriz gerekçeleri analiz edilmiştir:
            </p>
          </div>

          <button type="button" class="button" style="background:#ea580c; border-color:#c2410c; font-weight:800; font-size:12.5px; padding:10px 22px; box-shadow:0 4px 12px rgba(234,88,12,0.25);" onclick="applyCollectiveR2ToCriterion()">
            🎯 400 İlacın Ağırlıklı Ortalama R₂ Puanını (${stats.avgR2}) Ata
          </button>
        </div>

        <!-- 5 Metrik Kartı -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:12px; margin-bottom:18px;">
          <div style="background:#f8fafc; padding:12px 14px; border-radius:10px; border:1px solid #e2e8f0;">
            <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">En Yüksek Reçete (Q_max):</div>
            <div style="font-size:17px; font-weight:800; color:#0369a1; margin-top:2px;">${stats.maxQ.toLocaleString('tr-TR')}</div>
            <small style="font-size:11px; color:#64748b; display:block; margin-top:2px;">Clonazepam Tablet (S_D: 100.0)</small>
          </div>

          <div style="background:#eff6ff; padding:12px 14px; border-radius:10px; border:1px solid #bfdbfe;">
            <div style="font-size:11px; font-weight:700; color:#1d4ed8; text-transform:uppercase;">Ortalama S_D (%30):</div>
            <div style="font-size:17px; font-weight:800; color:#1e40af; margin-top:2px;">${stats.avgSd} / 100</div>
            <small style="font-size:11px; color:#3b82f6; display:block; margin-top:2px;">294 Reçeteli · <span style="color:#b45309; font-weight:700;">⚠️ ${stats.missingClaimsCount} Eksik Veri</span></small>
          </div>

          <div style="background:#ecfdf5; padding:12px 14px; border-radius:10px; border:1px solid #a7f3d0;">
            <div style="font-size:11px; font-weight:700; color:#047857; text-transform:uppercase;">Ortalama S_A (%40):</div>
            <div style="font-size:17px; font-weight:800; color:#065f46; margin-top:2px;">${stats.avgSa} / 100</div>
            <small style="font-size:11px; color:#059669; display:block; margin-top:2px;">243 Avail · 75 Ltd · 82 Kısıtlı</small>
          </div>

          <div style="background:#fff1f2; padding:12px 14px; border-radius:10px; border:1px solid #fecdd3;">
            <div style="font-size:11px; font-weight:700; color:#be123c; text-transform:uppercase;">Ortalama S_N (%30):</div>
            <div style="font-size:17px; font-weight:800; color:#9f1239; margin-top:2px;">${stats.avgSn} / 100</div>
            <small style="font-size:11px; color:#e11d48; display:block; margin-top:2px;">104 Talep/Kapasite Şoku</small>
          </div>

          <div style="background:linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%); padding:12px 14px; border-radius:10px; border:1.5px solid #fdba74; box-shadow:0 2px 8px rgba(234,88,12,0.1);">
            <div style="font-size:11px; font-weight:800; color:#c2410c; text-transform:uppercase;">Kolektif Ağırlıklı R₂:</div>
            <div style="font-size:19px; font-weight:800; color:#9a3412; margin-top:2px;">${stats.avgR2} / 100</div>
            <small style="font-size:11px; font-weight:700; color:#c2410c; display:block; margin-top:2px;">Orta-Yüksek Risk Bandı</small>
          </div>
        </div>

        <!-- Risk Kademe Filtreleri / Butonları -->
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
          <span style="font-size:12px; font-weight:700; color:#64748b; margin-right:4px;">Risk Düzeyine Göre Filtrele:</span>
          <button type="button" class="r2-filter-btn ${r2DrugFilterState.tierFilter === 'all' ? 'active' : ''}" onclick="handleR2TierFilter('all')">
            🌐 Tümü (${stats.total})
          </button>
          <button type="button" class="r2-filter-btn ${r2DrugFilterState.tierFilter === 'missing_claims' ? 'active' : ''}" style="${r2DrugFilterState.tierFilter === 'missing_claims' ? 'background:#fef3c7; border-color:#f59e0b; color:#92400e;' : 'border-color:#fde68a; color:#b45309;'}" onclick="handleR2TierFilter('missing_claims')">
            ⚠️ Reçete Miktarı Eksik (${stats.missingClaimsCount})
          </button>
          ${stats.tiers.map(t => `
            <button type="button" class="r2-filter-btn ${r2DrugFilterState.tierFilter === t.key ? 'active' : ''}" onclick="handleR2TierFilter('${t.key}')">
              <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${t.color};"></span>
              ${t.label}: <b>${t.count}</b>
            </button>
          `).join('')}
        </div>
      </div>

      <!-- BÖLÜM 3: 400 İLAÇ BAZINDA TALEP-STOK (S_D, S_A, S_N) VE NİHAİ R₂ TABLOSU -->
      <div style="background:#ffffff; border:1.5px solid #fdba74; border-radius:14px; padding:22px; margin-bottom:22px; box-shadow:0 4px 16px rgba(234,88,12,0.04);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:17px; font-family:Outfit; color:#1e1b4b; display:flex; align-items:center; gap:8px;">
              <span>📋</span> 400 Yeşil Reçeteli İlaç İçin Talep–Stok Puanları (S_D, S_A, S_N) ve Nihai R₂ Tablosu
            </h3>
            <p style="margin:0; font-size:12.5px; color:#64748b;">
              Her ilacın Medicare reçete sayısı (S_D), FDA bulunabilirlik durumu (S_A) ve kriz kök nedeni (S_N) hesaplanmış ve nihai R₂ skoru belirlenmiştir.
            </p>
          </div>

          <div style="position:relative; width:260px;">
            <input type="text" value="${esc(r2DrugFilterState.query)}" placeholder="İlaç adı veya üretici ara..." style="width:100%; height:34px; padding:0 12px 0 30px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12px; outline:none; box-sizing:border-box;" oninput="handleR2DrugSearch(this.value)">
            <span style="position:absolute; left:9px; top:8px; font-size:13px; color:#94a3b8;">🔍</span>
          </div>
        </div>

        <div class="data-table" style="overflow-x:auto;">
          <table class="r2-table">
            <thead>
              <tr>
                <th style="width:40px; text-align:center;">#</th>
                <th style="min-width:180px;">İlaç / Etkin Madde & Dozaj Formu</th>
                <th style="min-width:160px;">Üretici Firma</th>
                <th style="min-width:130px; text-align:center;">15 Aylık Reçete (Q_i)</th>
                <th style="min-width:110px; text-align:center;">S_D Puanı (%30)</th>
                <th style="min-width:140px; text-align:center;">FDA Bulunabilirlik</th>
                <th style="min-width:110px; text-align:center;">S_A Puanı (%40)</th>
                <th style="min-width:170px;">Sıkıntı Nedeni (Kök Neden)</th>
                <th style="min-width:110px; text-align:center;">S_N Puanı (%30)</th>
                <th style="min-width:120px; text-align:center;">Nihai R₂ Skoru</th>
                <th style="min-width:140px; text-align:center;">İşlem</th>
              </tr>
            </thead>
            <tbody>
              ${r2PaginatedDrugs.length === 0 ? `
                <tr>
                  <td colspan="11" style="text-align:center; padding:32px; color:#64748b;">
                    Arama kriterlerine uygun yeşil reçeteli ilaç bulunamadı.
                  </td>
                </tr>
              ` : r2PaginatedDrugs.map((item, idx) => {
                const r = item.record;
                const seq = r2StartIdx + idx + 1;
                const isSelected = riskCriteriaSelectedDrugId && String(riskCriteriaSelectedDrugId) === String(r.id);
                return `
                  <tr style="border-bottom:1px solid #f1f5f9; ${isSelected ? 'background:#fff7ed;' : ''}">
                    <td style="text-align:center; font-weight:700; color:#64748b;">${seq}</td>
                    <td>
                      <div style="font-weight:700; color:#0f172a; font-size:13px;">${esc(r.generic_name || r.brand_name || '—')}</div>
                      <div style="font-size:11.5px; color:#64748b; margin-top:2px;">${esc(r.presentation || '—')}</div>
                    </td>
                    <td>
                      <span style="font-weight:600; color:#334155; font-size:12px;">🏢 ${esc(r.manufacturer || r.vendor || '—')}</span>
                    </td>
                    <td style="text-align:center;">
                      ${item.isMissingClaims ? `
                        <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-weight:800; font-size:11px; padding:3px 7px;">
                          ⚠️ Reçete Bilinmiyor
                        </span>
                        <small style="font-size:10px; color:#b45309; display:block; margin-top:2px; font-weight:600;">Eksik Veri (Part B / Klinik)</small>
                      ` : `
                        <div style="font-weight:800; color:#0284c7; font-size:12.5px;">${esc(item.claimsDisplay || '—')}</div>
                        <small style="font-size:10px; color:#64748b;">Medicare Part D</small>
                      `}
                    </td>
                    <td style="text-align:center;">
                      ${item.isMissingClaims ? `
                        <span class="badge" style="background:#fef2f2; color:#b91c1c; border:1px dashed #fecaca; font-weight:800; font-size:11px; padding:3px 7px;" title="Reçete miktarı bilinmediği için eksik veri uyarısı verilmiştir (0 Puan)">
                          ⚠️ Eksik Veri
                        </span>
                        <small style="font-size:10px; color:#991b1b; display:block; margin-top:2px; font-weight:700;">(0 Puan)</small>
                      ` : `
                        <span class="badge" style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; font-weight:800; font-size:11.5px; padding:3px 8px;">
                          ${item.sdScore}/100
                        </span>
                      `}
                    </td>
                    <td style="text-align:center;">
                      <span style="font-weight:700; font-size:12px; color:#334155;">${esc(item.saLabel)}</span>
                    </td>
                    <td style="text-align:center;">
                      <span class="badge" style="background:${item.saScore >= 80 ? '#fee2e2' : (item.saScore >= 60 ? '#ffedd5' : '#dcfce7')}; color:${item.saScore >= 80 ? '#991b1b' : (item.saScore >= 60 ? '#9a3412' : '#166534')}; border:1px solid ${item.saScore >= 80 ? '#fca5a5' : (item.saScore >= 60 ? '#fed7aa' : '#86efac')}; font-weight:800; font-size:11.5px; padding:3px 8px;">
                        ${item.saScore}/100
                      </span>
                    </td>
                    <td style="font-size:12px; color:#334155;">
                      <div style="line-height:1.4;">${esc(r.shortage_reason || r.reasonText || '—')}</div>
                    </td>
                    <td style="text-align:center;">
                      <span class="badge" style="background:${item.snStatus === 'demand' ? '#fee2e2' : '#f1f5f9'}; color:${item.snStatus === 'demand' ? '#991b1b' : '#475569'}; border:1px solid ${item.snStatus === 'demand' ? '#fca5a5' : '#cbd5e1'}; font-weight:800; font-size:11.5px; padding:3px 8px;">
                        ${item.snScore}/100
                      </span>
                    </td>
                    <td style="text-align:center;">
                      <div style="display:inline-flex; align-items:center; gap:6px;">
                        <span class="badge" style="background:${item.badgeBg}; color:${item.badgeColor}; border:1px solid ${item.border}; font-weight:800; font-size:12px; padding:4px 9px;">
                          ${item.score}/100
                        </span>
                        <small style="font-weight:700; color:${item.color}; font-size:11px;">(${item.level})</small>
                      </div>
                    </td>
                    <td style="text-align:center;">
                      <button type="button" class="button secondary" style="font-size:11px; padding:5px 10px; font-weight:700; color:#c2410c; border-color:#fdba74; background:#fff;" onclick="applySingleDrugR2ToCriterion('${esc(r.id)}')">
                        🎯 Bu Puanı (${item.score}) R₂'ye Ata
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <!-- Sayfalama Kontrolleri -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:14px;">
          <div style="font-size:12px; color:var(--muted); font-weight:600;">
            Filtrelenen <b>${r2TotalFiltered}</b> yeşil reçeteli ilaçtan <b>${r2StartIdx + 1} - ${r2EndIdx}</b> arası listeleniyor.
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button type="button" class="button secondary" style="font-size:11px; padding:5px 12px; font-weight:700;" onclick="handleR2DrugPage(${r2DrugFilterState.page - 1})" ${r2DrugFilterState.page <= 1 ? 'disabled' : ''}>
              ← Önceki
            </button>
            <span style="font-size:12px; font-weight:700; padding:0 8px; color:var(--ink);">
              ${r2DrugFilterState.page} / ${r2TotalPages}
            </span>
            <button type="button" class="button secondary" style="font-size:11px; padding:5px 12px; font-weight:700;" onclick="handleR2DrugPage(${r2DrugFilterState.page + 1})" ${r2DrugFilterState.page >= r2TotalPages ? 'disabled' : ''}>
              Sonraki →
            </button>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 4: KRİTER İÇİ ALT GÖSTERGE SİSTEMİ (R₂ = 0.30 S_D + 0.40 S_A + 0.30 S_N) -->
      <div class="dsrds-boxed-formula" style="margin-bottom: 22px; border-color:#fdba74;">
        <div style="font-size:11px; font-weight:800; color:#ea580c; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
          Kriter İçi Matematiksel Alt Gösterge Denklem Sistemi:
        </div>
        <div style="font-family:'DM Mono', monospace, Consolas; font-size:16px; font-weight:800; color:#9a3412; margin:8px 0; background:#fff7ed; padding:12px 16px; border-radius:8px; border:1px solid #fdba74;">
          R₂ = [ ∑<sub>j=1</sub><sup>n₂</sup> ( a₂<sub>j</sub> × S₂<sub>j</sub> ) ] / [ ∑<sub>j=1</sub><sup>n₂</sup> a₂<sub>j</sub> ] = 0.30 S_D + 0.40 S_A + 0.30 S_N
        </div>
        <div style="font-size:12px; color:#475569; line-height:1.6; margin-top:8px;">
          • <b>R₂</b>: Talep–stok dengesizliği kriterinin nihai risk puanı (0–100).<br>
          • <b>a₂₁ (Talep düzeyi)</b>: %30 ağırlık · <b>S_D</b> logaritmik reçete hacmi puanı.<br>
          • <b>a₂₂ (Bulunabilirlik durumu)</b>: %40 ağırlık · <b>S_A</b> FDA stok bulunabilirlik puanı.<br>
          • <b>a₂₃ (Talep artışı / kapasite kök nedeni)</b>: %30 ağırlık · <b>S_N</b> talep şoku / kapasite kısıtı puanı.<br>
        </div>
      </div>

      <div class="crit-action-bar" style="margin-bottom: 20px;">
        <button type="button" class="button" style="font-size:12px; padding:9px 18px; font-weight:700; background:#ea580c; border-color:#c2410c;" onclick="addSubCriterion(2)">
          ➕ Yeni Alt Gösterge Ekle (S₂<sub>j</sub>)
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; font-weight:700;" onclick="distributeSubWeightsEqually(2)">
          ⚖ Alt Ağırlıkları Eşit Dağıt
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#fff7ed; color:#c2410c; border-color:#fdba74; font-weight:700;" onclick="applySubScoreToMainCriterion(2)">
          ✓ Alt Göstergelerden Hesaplananı Aktar
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#fff7ed; color:#c2410c; border-color:#fdba74; margin-left:auto; font-weight:700;" onclick="clearSubCriteriaOfCriterion(2)">
          🗑 Temizle
        </button>
      </div>

      <div class="data-table" style="background:#ffffff; border-radius:12px; border:1.5px solid #fdba74; overflow:hidden;">
        <table class="sub-crit-table">
          <thead>
            <tr style="background: #fff7ed;">
              <th style="width:50px; text-align:center;">j</th>
              <th style="min-width:280px;">Alt Gösterge Tanımı</th>
              <th style="width:140px; text-align:center;">Veri Durumu</th>
              <th style="width:150px; text-align:center;">Alt Ağırlık (a₂<sub>j</sub>, %)</th>
              <th style="width:150px; text-align:center;">Risk Puanı (S₂<sub>j</sub>, 0-100)</th>
              <th style="width:140px; text-align:center;">Ağırlıklı Katkı</th>
              <th style="width:70px; text-align:center;">Sil</th>
            </tr>
          </thead>
          <tbody>
            ${c.subCriteria.map((sub, idx) => {
              const contrib = ((Number(sub.weight) || 0) * (Number(sub.score) || 0) / 100).toFixed(2);
              return `
                <tr>
                  <td style="text-align:center; font-weight:700; color:var(--muted);">${idx + 1}</td>
                  <td>
                    <input type="text" value="${esc(sub.name)}" placeholder="Alt gösterge adını girin..." onchange="updateSubCriterionName(2, ${sub.id}, this.value)" oninput="updateSubCriterionName(2, ${sub.id}, this.value)">
                  </td>
                  <td style="text-align:center;">
                    ${sub.dataStatus === 'insufficient' ? `
                      <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-weight:800; font-size:10.5px; padding:2px 7px;" title="Reçete miktarı bilinmediği için eksik veri uyarısı verilmiştir">⚠️ Eksik Veri</span>
                    ` : `
                      <span class="badge" style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-weight:800; font-size:10.5px; padding:2px 7px;">🟢 Mevcut</span>
                    `}
                  </td>
                  <td>
                    <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                      <input type="number" min="0" max="100" value="${sub.weight}" style="text-align:center; font-weight:700;" onchange="updateSubCriterionWeight(2, ${sub.id}, this.value)">
                      <span style="font-size:11px; font-weight:700; color:var(--muted)">%</span>
                    </div>
                  </td>
                  <td>
                    <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                      <input type="number" min="0" max="100" step="0.1" value="${sub.score}" style="text-align:center; font-weight:700; color:#c2410c;" onchange="updateSubCriterionScore(2, ${sub.id}, this.value)">
                      <span style="font-size:11px; font-weight:700; color:var(--muted)">/100</span>
                    </div>
                  </td>
                  <td style="text-align:center; font-weight:700; color:#ea580c;">
                    +${contrib}
                  </td>
                  <td style="text-align:center;">
                    <button type="button" title="Sil" style="border:0; background:none; cursor:pointer; font-size:16px; color:#ef4444;" onclick="removeSubCriterion(2, ${sub.id})">
                      🗑
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderCriterion3DetailPage(c) {
  const stats = getR3DistributionStats();
  const allDrugs = getV2Green400Records();

  let filteredR3Drugs = allDrugs.map(r => {
    const alts = getAlternativeManufacturers(r);
    const count = alts ? alts.length : 0;
    const r3 = calculateR3FromAlternativeCount(count);
    return {
      record: r,
      altCount: count,
      r3Score: r3.score,
      r3Level: r3.level,
      r3Tier: r3.tier,
      r3Range: r3.range,
      r3Color: r3.color,
      r3Bg: r3.bg,
      r3Border: r3.border,
      r3BadgeBg: r3.badgeBg,
      r3BadgeColor: r3.badgeColor,
      r3Desc: r3.desc
    };
  });

  if (r3DrugFilterState.query) {
    const q = r3DrugFilterState.query.toLowerCase().trim();
    filteredR3Drugs = filteredR3Drugs.filter(item => {
      const r = item.record;
      const gn = (r.generic_name || '').toLowerCase();
      const bn = (r.brand_name || '').toLowerCase();
      const mf = (r.manufacturer || r.vendor || '').toLowerCase();
      const pr = (r.presentation || '').toLowerCase();
      const nd = (r.ndc || '').toLowerCase();
      return gn.includes(q) || bn.includes(q) || mf.includes(q) || pr.includes(q) || nd.includes(q);
    });
  }

  if (r3DrugFilterState.tierFilter !== 'all') {
    filteredR3Drugs = filteredR3Drugs.filter(item => item.r3Tier === r3DrugFilterState.tierFilter);
  }

  const r3TotalFiltered = filteredR3Drugs.length;
  const r3PageSize = r3DrugFilterState.pageSize || 15;
  const r3TotalPages = Math.max(1, Math.ceil(r3TotalFiltered / r3PageSize));
  if (r3DrugFilterState.page > r3TotalPages) r3DrugFilterState.page = r3TotalPages;
  const r3StartIdx = (r3DrugFilterState.page - 1) * r3PageSize;
  const r3EndIdx = Math.min(r3StartIdx + r3PageSize, r3TotalFiltered);
  const r3PaginatedDrugs = filteredR3Drugs.slice(r3StartIdx, r3EndIdx);

  const subWeightSum = c.subCriteria.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
  const subScore = c.subCriteria.length > 0
    ? (subWeightSum > 0
        ? c.subCriteria.reduce((sum, s) => sum + ((Number(s.weight) || 0) * (Number(s.score) || 0)), 0) / subWeightSum
        : c.subCriteria.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / c.subCriteria.length)
    : 0;

  page.innerHTML = `
    <div style="margin-bottom: 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
      <button type="button" class="button secondary" style="font-size:12.5px; padding:10px 20px; display:inline-flex; align-items:center; gap:8px; font-weight:700; border:1.5px solid #bcdcfa;" onclick="leaveCriterion()">
        ← 8 Kriter Butonuna & Ana Ekrana Geri Dön
      </button>
      <div style="display:flex; align-items:center; gap:8px;">
        <span class="badge" style="background:#f5f3ff; color:#7c3aed; border:1.5px solid #c4b5fd; font-weight:800; font-size:12px; padding:6px 14px;">
          🏭 R₃ Kriter Analiz & Alt Ağırlık Sistemi
        </span>
      </div>
    </div>

    <section class="glass panel" style="border-left: 6px solid #7c3aed; border-color:#c4b5fd; padding: 26px; margin-bottom: 22px; background: linear-gradient(180deg, rgba(255,255,255,0.95) 0%, #f5f3ff 100%);">
      <!-- Kriter Başlık Bandı -->
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px; margin-bottom: 22px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <div class="dsrds-crit-badge" style="width:56px; height:56px; font-size:22px; background:linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%); box-shadow:0 4px 14px rgba(124, 58, 237, 0.35);">
            R₃
          </div>
          <div>
            <h1 style="margin:0; font-size:22px; font-family:Outfit; color:#0f2942; display:flex; align-items:center; gap:8px;">
              <span>🏭</span> Üretici ve Tedarikçi Yoğunlaşması
            </h1>
            <p style="color:#5a7590; font-size:13px; margin:3px 0 0; font-style:italic;">
              Manufacturer/supplier concentration · Değişken Kodu: <b style="color:#7c3aed;">R3</b> · Ana Denklem Ağırlığı: <b style="color:#7c3aed;">%15 (0.15)</b>
            </p>
          </div>
        </div>

        <!-- Ağırlık ve Katsayı Ayar Kutusu -->
        <div style="display:flex; gap:12px; align-items:center; background:#ffffff; padding:10px 18px; border-radius:12px; border:1.5px solid #c4b5fd; box-shadow:0 4px 12px rgba(124,58,237,0.08);">
          <div>
            <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">Kriter Ağırlığı (w₃):</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" value="${c.weight}" style="width:65px; height:32px; font-weight:800; text-align:center; border:1px solid #cbd5e1; border-radius:6px;" onchange="updateMainCriterionWeight(3, this.value)">
              <span style="font-weight:700; color:var(--muted); font-size:12px;">% (${(c.weight/100).toFixed(2)})</span>
            </div>
          </div>
          <div style="border-left:1px solid #cbd5e1; padding-left:12px;">
            <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">R₃ Risk Puanı:</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" value="${c.score}" id="r3MainScoreInput" style="width:65px; height:32px; font-weight:800; text-align:center; border:2px solid #7c3aed; border-radius:6px; color:#7c3aed;" onchange="updateMainCriterionScore(3, this.value)">
              <span style="font-weight:700; color:var(--muted); font-size:12px;">/100</span>
            </div>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 1: ÜRETİCİ VE TEDARİKÇİ YOĞUNLAŞMASI RESMİ RİSK PUANLAMA TABLOSU -->
      <div style="background:#ffffff; border-radius:14px; border:1.5px solid #c4b5fd; padding:22px; margin-bottom:22px; box-shadow:0 4px 14px rgba(124, 58, 237, 0.05);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:17px; font-family:Outfit; color:#1e1b4b; display:flex; align-items:center; gap:8px;">
              <span>📋</span> Üretici ve Tedarikçi Yoğunlaşması Risk Puanlama Tablosu
            </h3>
            <p style="margin:0; font-size:12.5px; color:#64748b; line-height:1.5;">
              R₃ kriterimizin alt ağırlığını hesaplamak için belirlenen resmi 6 kademeli risk puanlama skalası ve 400 yeşil reçeteli ilacın bu kademelere dağılımı:
            </p>
          </div>
          <span class="badge" style="background:#f5f3ff; color:#7c3aed; border:1px solid #c4b5fd; font-weight:800; font-size:11.5px; padding:4px 10px;">
            Resmi DSRDS Skalası
          </span>
        </div>

        <div style="overflow-x:auto;">
          <table class="r3-tier-table">
            <thead>
              <tr>
                <th style="text-align:left;">Alternatif Üretici Sayısı</th>
                <th style="text-align:center;">Risk Puanı (0–100)</th>
                <th style="text-align:center;">Risk Düzeyi</th>
                <th style="text-align:center;">400 İlaçtaki Adet</th>
                <th style="text-align:center;">Dağılım Payı (%)</th>
                <th style="text-align:left;">Piyasa & Tedarik Riski Değerlendirmesi</th>
                <th style="text-align:center;">Filtre</th>
              </tr>
            </thead>
            <tbody>
              ${stats.tiers.map(t => `
                <tr style="background:${r3DrugFilterState.tierFilter === t.tier ? '#f5f3ff' : 'transparent'};">
                  <td style="font-weight:800; font-size:13.5px; color:#0f172a;">
                    <span style="font-family:monospace; background:#f1f5f9; padding:3px 8px; border-radius:5px; border:1px solid #e2e8f0;">${t.range}</span>
                  </td>
                  <td style="text-align:center;">
                    <span style="font-size:15px; font-weight:900; color:${t.color}; font-family:Outfit;">${t.score}</span>
                  </td>
                  <td style="text-align:center;">
                    <span class="r3-tier-badge" style="background:${t.badgeBg}; color:${t.badgeColor}; border:1px solid ${t.border};">
                      ${t.level}
                    </span>
                  </td>
                  <td style="text-align:center; font-weight:800; font-size:13.5px; color:#1e293b;">
                    ${t.count} ilaç
                  </td>
                  <td style="text-align:center;">
                    <div style="display:flex; align-items:center; gap:6px; justify-content:center;">
                      <span style="font-weight:700; font-size:12px; color:#475569;">%${t.percent.toFixed(1)}</span>
                      <div style="width:50px; height:6px; background:#e2e8f0; border-radius:3px; overflow:hidden;">
                        <div style="width:${t.percent}%; height:100%; background:${t.color};"></div>
                      </div>
                    </div>
                  </td>
                  <td style="font-size:12px; color:#475569; line-height:1.4;">
                    ${t.desc}
                  </td>
                  <td style="text-align:center;">
                    <button type="button" class="button secondary" style="font-size:10.5px; padding:3px 8px; font-weight:700;" onclick="handleR3TierFilter('${t.tier}')">
                      İlaçları Gör (${t.count})
                    </button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr style="background:#f8fafc; font-weight:800; border-top:2px solid #cbd5e1;">
                <td style="padding:12px 14px; color:#0f172a;">TOPLAM / AĞIRLIKLI ORTALAMA:</td>
                <td style="text-align:center; font-size:16px; color:#7c3aed; font-family:Outfit;">${stats.roundedAvg}</td>
                <td style="text-align:center;">
                  <span class="r3-tier-badge" style="background:#fffbeb; color:#92400e; border:1px solid #fde68a;">
                    Orta-Yüksek Risk
                  </span>
                </td>
                <td style="text-align:center; font-size:14px; color:#0f172a;">400 İlaç</td>
                <td style="text-align:center; color:#0f172a;">%100.0</td>
                <td colspan="2" style="font-size:12px; color:#64748b; font-weight:600;">
                  ∑ (Kategori İlaç Adedi × Risk Puanı) / 400 = 16,660 / 400 = 41.65
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <!-- BÖLÜM 2: KOLEKTİF R3 ORTALAMA PUANI VE HIZLI AKTARIM KARTI -->
      <div style="background:linear-gradient(135deg, #ffffff 0%, #f5f3ff 100%); border:2px solid #7c3aed; border-radius:14px; padding:20px 24px; margin-bottom:24px; box-shadow:0 4px 16px rgba(124,58,237,0.12);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">
          <div style="max-width:700px;">
            <div style="font-size:11px; font-weight:800; color:#7c3aed; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
              📊 400 Yeşil Reçeteli İlaç Kapsamında Kolektif R₃ Analiz Sonucu:
            </div>
            <div style="font-size:19px; font-weight:800; color:#0f172a; margin-bottom:4px; font-family:Outfit;">
              Hesaplanan Kolektif R₃ Puanı: <span style="color:#7c3aed; font-size:26px;">${stats.roundedAvg}</span> / 100
              <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-size:12px; margin-left:8px; vertical-align:middle;">
                Orta-Yüksek Risk Düzeyi
              </span>
            </div>
            <p style="font-size:12.5px; color:#475569; margin:0; line-height:1.55;">
              Bu değer, 400 yeşil reçeteli ilacın alternatif üretici sayıları yukarıdaki resmi skaladaki risk katsayılarıyla (100, 80, 65, 45, 25, 10) tek tek çarpılarak hesaplanan ağırlıklı ortalamadır.
              Bu butona basarak 400 ilacın gerçek verilerinden elde edilen kolektif R₃ puanını doğrudan ana denkleme aktarabilirsiniz.
            </p>
          </div>

          <div>
            <button type="button" class="button" style="font-size:13px; padding:12px 24px; font-weight:800; background:linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%); border:0; box-shadow:0 4px 14px rgba(124, 58, 237, 0.35); display:inline-flex; align-items:center; gap:8px;" onclick="applyCollectiveR3ToCriterion()">
              🎯 400 İlacın Verilerinden R₃ Puanını (${stats.roundedAvg}) Ata
            </button>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 3: 400 İLAÇ BAZINDA BİREYSEL R3 RİSK ATAMA TABLOSU -->
      <div style="background:#ffffff; border-radius:14px; border:1.5px solid #cbd5e1; padding:22px; margin-bottom:24px; box-shadow:0 4px 14px rgba(0,0,0,0.04);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:16px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:17px; font-family:Outfit; color:#0f172a; display:flex; align-items:center; gap:8px;">
              <span>🔍</span> 400 Yeşil Reçeteli İlaç Bazında Alternatif Üretici Sayısı & Bireysel R₃ Risk Atama
            </h3>
            <p style="margin:0; font-size:12.5px; color:#64748b; line-height:1.5;">
              Bu kısımda 400 ilacın her birine <b>sadece alternatif üretici sayısına göre</b> resmi skalamızdan atanmış R₃ puanları gösterilmektedir.
              Dilediğiniz ilacın R₃ puanını tek tıkla ana denklemdeki R₃ kriterine atayabilirsiniz.
            </p>
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <input type="text" placeholder="İlaç adı, etken madde veya üretici ara..." value="${esc(r3DrugFilterState.query)}" style="padding:8px 14px; font-size:12.5px; border-radius:8px; border:1.5px solid #cbd5e1; width:280px;" oninput="handleR3DrugSearch(this.value)">
          </div>
        </div>

        <!-- Seviye Filtre Butonları -->
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:14px;">
          <button type="button" class="r3-filter-btn ${r3DrugFilterState.tierFilter === 'all' ? 'active' : ''}" onclick="handleR3TierFilter('all')">
            Tümü (400)
          </button>
          <button type="button" class="r3-filter-btn ${r3DrugFilterState.tierFilter === 'critical' ? 'active' : ''}" style="${r3DrugFilterState.tierFilter === 'critical' ? '' : 'color:#dc2626; border-color:#fca5a5;'}" onclick="handleR3TierFilter('critical')">
            🔴 0 Üretici · Kritik (100 Puan) (${stats.tiers[0].count})
          </button>
          <button type="button" class="r3-filter-btn ${r3DrugFilterState.tierFilter === 'very_high' ? 'active' : ''}" style="${r3DrugFilterState.tierFilter === 'very_high' ? '' : 'color:#ea580c; border-color:#fed7aa;'}" onclick="handleR3TierFilter('very_high')">
            🟠 1–2 Üretici · Çok Yüksek (80 Puan) (${stats.tiers[1].count})
          </button>
          <button type="button" class="r3-filter-btn ${r3DrugFilterState.tierFilter === 'high' ? 'active' : ''}" style="${r3DrugFilterState.tierFilter === 'high' ? '' : 'color:#d97706; border-color:#fde68a;'}" onclick="handleR3TierFilter('high')">
            🟡 3–4 Üretici · Yüksek (65 Puan) (${stats.tiers[2].count})
          </button>
          <button type="button" class="r3-filter-btn ${r3DrugFilterState.tierFilter === 'med_high' ? 'active' : ''}" style="${r3DrugFilterState.tierFilter === 'med_high' ? '' : 'color:#b45309; border-color:#fde68a;'}" onclick="handleR3TierFilter('med_high')">
            🟤 5–6 Üretici · Orta-Yüksek (45 Puan) (${stats.tiers[3].count})
          </button>
          <button type="button" class="r3-filter-btn ${r3DrugFilterState.tierFilter === 'low' ? 'active' : ''}" style="${r3DrugFilterState.tierFilter === 'low' ? '' : 'color:#059669; border-color:#86efac;'}" onclick="handleR3TierFilter('low')">
            🟢 10+ Üretici · Düşük (10 Puan) (${stats.tiers[5].count})
          </button>
        </div>

        <!-- İlaç Listesi Tablosu -->
        <div class="data-table" style="overflow-x:auto;">
          <table style="width:100%; border-collapse:collapse; font-size:12.5px;">
            <thead>
              <tr style="background:#f1f5f9; border-bottom:2px solid #cbd5e1;">
                <th style="width:40px; text-align:center; padding:10px 8px;">#</th>
                <th style="min-width:240px; padding:10px 12px; text-align:left;">İlaç / Sunum Formu</th>
                <th style="min-width:180px; padding:10px 12px; text-align:left;">Etkin Madde (FDA)</th>
                <th style="min-width:200px; padding:10px 12px; text-align:left;">Ruhsat Sahibi (Üretici)</th>
                <th style="min-width:180px; padding:10px 12px; text-align:center;">Alternatif Üretici Sayısı</th>
                <th style="min-width:120px; padding:10px 12px; text-align:center;">Atanan R₃ Puanı</th>
                <th style="min-width:130px; padding:10px 12px; text-align:center;">Risk Düzeyi</th>
                <th style="min-width:160px; padding:10px 12px; text-align:center;">Kriter Puanı Atama</th>
              </tr>
            </thead>
            <tbody>
              ${r3PaginatedDrugs.length === 0 ? `
                <tr>
                  <td colspan="8" style="text-align:center; padding:30px; color:#64748b;">
                    Arama kriterine uygun yeşil reçeteli ilaç bulunamadı.
                  </td>
                </tr>
              ` : r3PaginatedDrugs.map((item, idx) => {
                const seq = r3StartIdx + idx + 1;
                const r = item.record;
                const isSelected = riskCriteriaSelectedDrugId && String(riskCriteriaSelectedDrugId) === String(r.id);
                return `
                  <tr style="border-bottom:1px solid #f1f5f9; ${isSelected ? 'background:#f5f3ff;' : ''}">
                    <td style="text-align:center; font-weight:700; color:#64748b; padding:10px 8px;">${seq}</td>
                    <td style="padding:10px 12px;">
                      <div style="font-weight:700; color:#0f172a; font-size:13px;">${esc(r.generic_name || r.brand_name || '—')}</div>
                      <div style="font-size:11.5px; color:#64748b; margin-top:2px;">${esc(r.presentation || '—')}</div>
                    </td>
                    <td style="padding:10px 12px;">
                      <span style="font-weight:600; color:#0369a1;">${esc(r.active_ingredient || r.molecule_name || '—')}</span>
                    </td>
                    <td style="padding:10px 12px;">
                      <span style="font-weight:600; color:#334155;">🏢 ${esc(r.manufacturer || r.vendor || '—')}</span>
                    </td>
                    <td style="text-align:center; padding:10px 12px;">
                      ${item.altCount === 0 ? `
                        <span class="badge" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; font-weight:800; font-size:11px; padding:3px 8px;">
                          ✕ 0 Üretici (Tek Kaynak)
                        </span>
                      ` : `
                        <span class="badge" style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; font-weight:800; font-size:11px; padding:3px 8px;">
                          ✓ ${item.altCount} Alternatif
                        </span>
                      `}
                    </td>
                    <td style="text-align:center; padding:10px 12px;">
                      <span style="font-size:16px; font-weight:900; color:${item.r3Color}; font-family:Outfit;">
                        ${item.r3Score}
                      </span>
                      <span style="font-size:11px; color:#64748b;">/100</span>
                    </td>
                    <td style="text-align:center; padding:10px 12px;">
                      <span class="r3-tier-badge" style="background:${item.r3BadgeBg}; color:${item.r3BadgeColor}; border:1px solid ${item.r3Border};">
                        ${item.r3Level}
                      </span>
                    </td>
                    <td style="text-align:center; padding:10px 12px;">
                      <button type="button" class="dsrds-apply-btn" style="font-size:11px; padding:5px 12px; background:${isSelected ? '#059669' : '#7c3aed'}; border-color:${isSelected ? '#047857' : '#6d28d9'};" onclick="applySingleDrugR3ToCriterion('${esc(r.id)}')">
                        ${isSelected ? '✓ R₃ Atandı' : `🎯 Bu Puanı (${item.r3Score}) Ata`}
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <!-- Pagination Controls -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:14px;">
          <div style="font-size:12px; color:var(--muted); font-weight:600;">
            Filtrelenen <b>${r3TotalFiltered}</b> yeşil reçeteli ilaçtan <b>${r3StartIdx + 1} - ${r3EndIdx}</b> arası listeleniyor.
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button type="button" class="button secondary" style="font-size:11px; padding:5px 12px; font-weight:700;" onclick="handleR3DrugPage(${r3DrugFilterState.page - 1})" ${r3DrugFilterState.page <= 1 ? 'disabled' : ''}>
              ← Önceki
            </button>
            <span style="font-size:12px; font-weight:700; padding:0 8px; color:var(--ink);">
              ${r3DrugFilterState.page} / ${r3TotalPages}
            </span>
            <button type="button" class="button secondary" style="font-size:11px; padding:5px 12px; font-weight:700;" onclick="handleR3DrugPage(${r3DrugFilterState.page + 1})" ${r3DrugFilterState.page >= r3TotalPages ? 'disabled' : ''}>
              Sonraki →
            </button>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 4: KRİTER İÇİ ALT GÖSTERGE SİSTEMİ (OPSİYONEL / GENİŞLETİLEBİLİR) -->
      <div class="dsrds-boxed-formula" style="margin-bottom: 22px; border-color:#c4b5fd;">
        <div style="font-size:11px; font-weight:800; color:#7c3aed; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
          Kriter İçi Matematiksel Alt Gösterge Denklem Sistemi:
        </div>
        <div style="font-family:'DM Mono', monospace, Consolas; font-size:16px; font-weight:800; color:#5b21b6; margin:8px 0; background:#f5f3ff; padding:12px 16px; border-radius:8px; border:1px solid #ddd6fe;">
          R₃ = [ ∑<sub>j=1</sub><sup>n₃</sup> ( a₃<sub>j</sub> × S₃<sub>j</sub> ) ] / [ ∑<sub>j=1</sub><sup>n₃</sup> a₃<sub>j</sub> ]
        </div>
        <div style="font-size:12px; color:#475569; line-height:1.6; margin-top:8px;">
          • <b>R₃</b>: Üretici ve tedarikçi yoğunlaşması kriterinin nihai risk puanı (0–100).<br>
          • <b>n₃</b>: Kriterdeki alt gösterge sayısı (Şu an: <b>${c.subCriteria.length}</b>).<br>
          • <b>a₃<sub>j</sub></b>: Alt göstergenin kriter içindeki ağırlık yüzdesi.<br>
          • <b>S₃<sub>j</sub></b>: Alt göstergenin 0–100 arasındaki risk puanı.<br>
        </div>
      </div>

      <div class="crit-action-bar" style="margin-bottom: 20px;">
        <button type="button" class="button" style="font-size:12px; padding:9px 18px; font-weight:700; background:#7c3aed; border-color:#6d28d9;" onclick="addSubCriterion(3)">
          ➕ Yeni Alt Gösterge Ekle (S₃<sub>j</sub>)
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; font-weight:700;" onclick="distributeSubWeightsEqually(3)">
          ⚖ Alt Ağırlıkları Eşit Dağıt
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#f5f3ff; color:#6d28d9; border-color:#c4b5fd; font-weight:700;" onclick="applySubScoreToMainCriterion(3)">
          ✓ Alt Göstergelerden Hesaplananı Aktar
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#fff1f2; color:#be123c; border-color:#fecdd3; margin-left:auto; font-weight:700;" onclick="clearSubCriteriaOfCriterion(3)">
          🗑 Temizle
        </button>
      </div>

      ${c.subCriteria.length === 0 ? `
        <div style="padding: 24px; text-align:center; background:rgba(255,255,255,0.7); border:1.5px dashed #c4b5fd; border-radius:12px;">
          <p style="color:#64748b; font-size:13px; margin:0;">
            İsteğe bağlı ek alt göstergeler (örn: Hammadde Tekeli, Coğrafi Yoğunlaşma) tanımlamak isterseniz yukarıdaki <b>"➕ Yeni Alt Gösterge Ekle"</b> butonunu kullanabilirsiniz.
          </p>
        </div>
      ` : `
        <div class="data-table" style="background:#ffffff; border-radius:12px; border:1.5px solid #c4b5fd; overflow:hidden;">
          <table class="sub-crit-table">
            <thead>
              <tr style="background: #f5f3ff;">
                <th style="width:50px; text-align:center;">j</th>
                <th style="min-width:280px;">Alt Gösterge Tanımı</th>
                <th style="width:150px; text-align:center;">Alt Ağırlık (a₃<sub>j</sub>, %)</th>
                <th style="width:150px; text-align:center;">Risk Puanı (S₃<sub>j</sub>, 0-100)</th>
                <th style="width:140px; text-align:center;">Ağırlıklı Katkı</th>
                <th style="width:70px; text-align:center;">Sil</th>
              </tr>
            </thead>
            <tbody>
              ${c.subCriteria.map((sub, idx) => {
                const contrib = ((Number(sub.weight) || 0) * (Number(sub.score) || 0) / 100).toFixed(2);
                return `
                  <tr>
                    <td style="text-align:center; font-weight:700; color:var(--muted);">${idx + 1}</td>
                    <td>
                      <input type="text" value="${esc(sub.name)}" placeholder="Alt gösterge adını girin..." onchange="updateSubCriterionName(3, ${sub.id}, this.value)" oninput="updateSubCriterionName(3, ${sub.id}, this.value)">
                    </td>
                    <td>
                      <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                        <input type="number" min="0" max="100" value="${sub.weight}" style="text-align:center; font-weight:700;" onchange="updateSubCriterionWeight(3, ${sub.id}, this.value)">
                        <span style="font-size:11px; font-weight:700; color:var(--muted)">%</span>
                      </div>
                    </td>
                    <td>
                      <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                        <input type="number" min="0" max="100" value="${sub.score}" style="text-align:center; font-weight:700;" onchange="updateSubCriterionScore(3, ${sub.id}, this.value)">
                        <span style="font-size:11px; font-weight:700; color:var(--muted)">/100</span>
                      </div>
                    </td>
                    <td style="text-align:center; font-weight:700; color:#7c3aed;">
                      +${contrib}
                    </td>
                    <td style="text-align:center;">
                      <button type="button" title="Sil" style="border:0; background:none; cursor:pointer; font-size:16px; color:#ef4444;" onclick="removeSubCriterion(3, ${sub.id})">
                        🗑
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `}
    </section>
  `;
}

function renderCriterion4DetailPage(c) {
  const stats = getR4DistributionStats();
  const allDrugs = getV2Green400Records();

  let filteredR4Drugs = allDrugs.map(r => {
    const res = calculateDrugR4Score(r);
    return {
      record: r,
      r4Score: res.score,
      status: res.status,
      isMissing: res.isMissing,
      categoryKey: res.categoryKey,
      categoryTitle: res.categoryTitle,
      badgeLabel: res.badgeLabel,
      reasonDisplay: res.reasonDisplay,
      level: res.level,
      tierKey: res.tierKey,
      color: res.color,
      bg: res.bg,
      border: res.border,
      badgeBg: res.badgeBg,
      badgeColor: res.badgeColor
    };
  });

  if (r4DrugFilterState.query) {
    const q = r4DrugFilterState.query.toLowerCase().trim();
    filteredR4Drugs = filteredR4Drugs.filter(item => {
      const r = item.record;
      const gn = (r.generic_name || '').toLowerCase();
      const bn = (r.brand_name || '').toLowerCase();
      const mf = (r.manufacturer || r.vendor || '').toLowerCase();
      const pr = (r.presentation || '').toLowerCase();
      const sr = (r.shortage_reason || r.reasonText || '').toLowerCase();
      const cat = (item.categoryTitle || '').toLowerCase();
      return gn.includes(q) || bn.includes(q) || mf.includes(q) || pr.includes(q) || sr.includes(q) || cat.includes(q);
    });
  }

  if (r4DrugFilterState.scopeFilter !== 'all') {
    if (r4DrugFilterState.scopeFilter === 'in_scope') {
      filteredR4Drugs = filteredR4Drugs.filter(item => item.status === 'in_scope');
    } else if (r4DrugFilterState.scopeFilter === 'other') {
      filteredR4Drugs = filteredR4Drugs.filter(item => item.status === 'other');
    } else if (r4DrugFilterState.scopeFilter === 'missing') {
      filteredR4Drugs = filteredR4Drugs.filter(item => item.status === 'missing');
    } else {
      filteredR4Drugs = filteredR4Drugs.filter(item => item.categoryKey === r4DrugFilterState.scopeFilter);
    }
  }

  const r4TotalFiltered = filteredR4Drugs.length;
  const r4PageSize = r4DrugFilterState.pageSize || 15;
  const r4TotalPages = Math.max(1, Math.ceil(r4TotalFiltered / r4PageSize));
  if (r4DrugFilterState.page > r4TotalPages) r4DrugFilterState.page = r4TotalPages;
  const r4StartIdx = (r4DrugFilterState.page - 1) * r4PageSize;
  const r4EndIdx = Math.min(r4StartIdx + r4PageSize, r4TotalFiltered);
  const r4PaginatedDrugs = filteredR4Drugs.slice(r4StartIdx, r4EndIdx);

  const subWeightSum = c.subCriteria.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
  const subScore = c.subCriteria.length > 0
    ? (subWeightSum > 0
        ? c.subCriteria.reduce((sum, s) => sum + ((Number(s.weight) || 0) * (Number(s.score) || 0)), 0) / subWeightSum
        : c.subCriteria.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / c.subCriteria.length)
    : 0;

  page.innerHTML = `
    <div style="margin-bottom: 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
      <button type="button" class="button secondary" style="font-size:12.5px; padding:10px 20px; display:inline-flex; align-items:center; gap:8px; font-weight:700; border:1.5px solid #fbcfe8;" onclick="leaveCriterion()">
        ← 8 Kriter Butonuna & Ana Ekrana Geri Dön
      </button>
      <div style="display:flex; align-items:center; gap:8px;">
        <span class="badge" style="background:#fdf2f8; color:#db2777; border:1.5px solid #f9a8d4; font-weight:800; font-size:12px; padding:6px 14px;">
          🧪 R₄ Kriter Analiz & Alt Ağırlık Sistemi
        </span>
      </div>
    </div>

    <section class="glass panel" style="border-left: 6px solid #db2777; border-color:#f9a8d4; padding: 26px; margin-bottom: 22px; background: linear-gradient(180deg, rgba(255,255,255,0.95) 0%, #fdf2f8 100%);">
      <!-- Kriter Başlık Bandı -->
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px; margin-bottom: 22px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <div class="dsrds-crit-badge" style="width:56px; height:56px; font-size:22px; background:linear-gradient(135deg, #ec4899 0%, #db2777 100%); box-shadow:0 4px 14px rgba(219, 39, 119, 0.35);">
            R₄
          </div>
          <div>
            <h1 style="margin:0; font-size:22px; font-family:Outfit; color:#0f2942; display:flex; align-items:center; gap:8px;">
              <span>🧪</span> Üretim, Hammadde ve Kalite Kesintileri
            </h1>
            <p style="color:#5a7590; font-size:13px; margin:3px 0 0; font-style:italic;">
              Production, raw-material and quality interruptions · Değişken Kodu: <b style="color:#db2777;">R4</b> · Ana Denklem Ağırlığı: <b style="color:#db2777;">%15 (0.15)</b>
            </p>
          </div>
        </div>

        <!-- Ağırlık ve Katsayı Ayar Kutusu -->
        <div style="display:flex; gap:12px; align-items:center; background:#ffffff; padding:10px 18px; border-radius:12px; border:1.5px solid #f9a8d4; box-shadow:0 4px 12px rgba(219,39,119,0.08);">
          <div>
            <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">Kriter Ağırlığı (w₄):</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" value="${c.weight}" style="width:65px; height:32px; font-weight:800; text-align:center; border:1px solid #cbd5e1; border-radius:6px;" onchange="updateMainCriterionWeight(4, this.value)">
              <span style="font-weight:700; color:var(--muted); font-size:12px;">% (${(c.weight/100).toFixed(2)})</span>
            </div>
          </div>
          <div style="border-left:1px solid #cbd5e1; padding-left:12px;">
            <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">R₄ Risk Puanı:</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" value="${c.score}" id="r4MainScoreInput" style="width:65px; height:32px; font-weight:800; text-align:center; border:2px solid #db2777; border-radius:6px; color:#db2777;" onchange="updateMainCriterionScore(4, this.value)">
              <span style="font-weight:700; color:var(--muted); font-size:12px;">/100</span>
            </div>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 1: METODOLOJİ, KAPSAMA GİREN SIKINTI NEDENLERİ VE PUANLAMA SİSTEMİ -->
      <div style="background:#ffffff; border-radius:14px; border:1.5px solid #f9a8d4; padding:22px; margin-bottom:22px; box-shadow:0 4px 14px rgba(219, 39, 119, 0.05);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:17px; font-family:Outfit; color:#831843; display:flex; align-items:center; gap:8px;">
              <span>📋</span> 1. Metodoloji, Kapsama Giren Sıkıntı Nedenleri ve Puanlama Skalası
            </h3>
            <p style="margin:0; font-size:12.5px; color:#64748b; line-height:1.5;">
              <b>R₄</b> kriteri, ilaç üretimini veya piyasaya arzını aksatabilecek hammadde, üretim ve kalite kaynaklı kök nedenlerin tedarik kıtlığı riskini değerlendirir.
            </p>
          </div>
          <span class="badge" style="background:#fdf2f8; color:#db2777; border:1px solid #f9a8d4; font-weight:800; font-size:11.5px; padding:4px 10px;">
            Resmi Kök Neden Sınıflandırması
          </span>
        </div>

        <!-- Sıkıntı Nedenleri Tablosu -->
        <div class="data-table" style="margin-bottom:16px; overflow-x:auto;">
          <table class="r4-tier-table">
            <thead>
              <tr>
                <th style="min-width:220px; text-align:left;">Sıkıntı Nedeni Durumu</th>
                <th style="min-width:140px; text-align:center;">R₄ Kapsamı</th>
                <th style="min-width:320px; text-align:left;">Açıklama & Kök Neden Tanımı</th>
                <th style="width:120px; text-align:center;">Risk Puanı</th>
                <th style="width:140px; text-align:center;">400 İlaçtaki Dağılım</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="font-weight:700; color:#0f172a;">1. Hammadde / API Sıkıntısı</td>
                <td style="text-align:center;">
                  <span class="badge" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; font-weight:800; font-size:11px; padding:3px 9px;">Evet (Kapsamda)</span>
                </td>
                <td style="font-size:12.5px; color:#334155;">Aktif farmasötik bileşen (API) veya diğer kritik üretim girdilerinin temin edilememesi</td>
                <td style="text-align:center;">
                  <span style="font-size:14px; font-weight:900; color:#be123c; font-family:Outfit;">100</span>
                </td>
                <td style="text-align:center; font-weight:700; color:#0f172a;">94 İlaç (%23.5)</td>
              </tr>
              <tr>
                <td style="font-weight:700; color:#0f172a;">2. GMP / Kalite Uyumsuzluğu</td>
                <td style="text-align:center;">
                  <span class="badge" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; font-weight:800; font-size:11px; padding:3px 9px;">Evet (Kapsamda)</span>
                </td>
                <td style="font-size:12.5px; color:#334155;">İyi Üretim Uygulamaları (GMP) veya kalite gerekliliklerine uyumsuzluk nedeniyle üretimin ya da ürün serbest bırakmanın aksaması</td>
                <td style="text-align:center;">
                  <span style="font-size:14px; font-weight:900; color:#be123c; font-family:Outfit;">100</span>
                </td>
                <td style="text-align:center; font-weight:700; color:#64748b;">0 İlaç (Tedarikçi Beyanı)</td>
              </tr>
              <tr>
                <td style="font-weight:700; color:#0f172a;">3. Ruhsat / Piyasadan Çekilme / Üretim Durdurma</td>
                <td style="text-align:center;">
                  <span class="badge" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; font-weight:800; font-size:11px; padding:3px 9px;">Evet, birlikte değerlendirilir</span>
                </td>
                <td style="font-size:12.5px; color:#334155;">Ruhsat veya piyasadan çekilme durumunun ilacın arzını kesintiye uğratması (tek seçenek olarak bulunduğu için bölünmez) ve üretim gecikmeleri</td>
                <td style="text-align:center;">
                  <span style="font-size:14px; font-weight:900; color:#be123c; font-family:Outfit;">100</span>
                </td>
                <td style="text-align:center; font-weight:700; color:#0f172a;">56 İlaç (%14.0)</td>
              </tr>
              <tr style="background:#f8fafc;">
                <td style="font-weight:700; color:#0369a1;">4. Kapsam Dışı Belirtilen Diğer Nedenler</td>
                <td style="text-align:center;">
                  <span class="badge" style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; font-weight:800; font-size:11px; padding:3px 9px;">Hayır (R₄ Dışı)</span>
                </td>
                <td style="font-size:12.5px; color:#334155;">Lojistik / sevkiyat gecikmesi (R₅ kapsamı), talep artışı / şoku (R₂ kapsamı), diğer genel kriz bildirimleri</td>
                <td style="text-align:center;">
                  <span style="font-size:14px; font-weight:900; color:#0284c7; font-family:Outfit;">20 (Taban)</span>
                </td>
                <td style="text-align:center; font-weight:700; color:#0369a1;">250 İlaç (%62.5)</td>
              </tr>
              <tr style="background:#fffbeb;">
                <td style="font-weight:700; color:#b45309;">5. Boş, Belirsiz veya Sınıflandırılamayan Nedenler</td>
                <td style="text-align:center;">
                  <span class="badge" style="background:#fef3c7; color:#92400e; border:1px solid #fde68a; font-weight:800; font-size:11px; padding:3px 9px;">⚠️ Eksik Veri</span>
                </td>
                <td style="font-size:12.5px; color:#334155;">Sıkıntı nedeni boş, belirsiz veya sınıflandırılamayan ilaçlar için eksik veri uyarısı verilir ve 0 puan atanır</td>
                <td style="text-align:center;">
                  <span style="font-size:13px; font-weight:800; color:#b45309; font-family:Outfit;">⚠️ Eksik (0)</span>
                </td>
                <td style="text-align:center; font-weight:700; color:#16a34a;">0 İlaç (Tümü Tanımlı)</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 3 Formül / Kural Kutusu -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:14px;">
          <div style="background:#fef2f2; padding:14px 18px; border-radius:10px; border:1.5px solid #fecaca;">
            <div style="font-size:11px; font-weight:800; color:#991b1b; text-transform:uppercase;">1. R₄ Kapsamında Kriz (100 Puan):</div>
            <div style="font-size:16px; font-weight:800; color:#7f1d1d; margin:6px 0; font-family:'DM Mono', monospace;">
              R₄ = 100
            </div>
            <div style="font-size:12px; color:#7f1d1d; line-height:1.45;">
              • Hammadde/API sıkıntısı, GMP/Kalite aksaması veya Ruhsat/Çekilme/Üretim kesintisi açıkça belirtilmiş ilaçlar.
            </div>
          </div>

          <div style="background:#eff6ff; padding:14px 18px; border-radius:10px; border:1.5px solid #bfdbfe;">
            <div style="font-size:11px; font-weight:800; color:#1d4ed8; text-transform:uppercase;">2. Kapsam Dışı Diğer Nedenler (20 Puan):</div>
            <div style="font-size:16px; font-weight:800; color:#1e40af; margin:6px 0; font-family:'DM Mono', monospace;">
              R₄ = 20 (Önerisel Taban Puan)
            </div>
            <div style="font-size:12px; color:#1e40af; line-height:1.45;">
              • Başka bir kriz nedeni (lojistik gecikme, talep artışı vb.) bildirilmişse ve R₄ kapsamına girmediği biliniyorsa 20 taban puan atanır.
            </div>
          </div>

          <div style="background:#fffbeb; padding:14px 18px; border-radius:10px; border:1.5px solid #fde68a;">
            <div style="font-size:11px; font-weight:800; color:#b45309; text-transform:uppercase;">3. Eksik Veri Kuralı (0 Puan):</div>
            <div style="font-size:16px; font-weight:800; color:#92400e; margin:6px 0; font-family:'DM Mono', monospace;">
              ⚠️ Eksik Veri (R₄ = 0)
            </div>
            <div style="font-size:12px; color:#78350f; line-height:1.45;">
              • Sıkıntı nedeni boş veya belirsizse sistem <b>⚠️ Eksik Veri</b> uyarısı verir ve alt gösterge durumunu yetersiz olarak işaretler.
            </div>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 2: 400 YEŞİL REÇETELİ İLAÇ İSTATİSTİK ÖZETİ & KOLEKTİF AKTARIM -->
      <div style="background:#ffffff; border:1.5px solid #f9a8d4; border-radius:14px; padding:22px; margin-bottom:22px; box-shadow:0 4px 14px rgba(219,39,119,0.04);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:16px;">
          <div>
            <div style="font-size:12px; font-weight:800; color:#db2777; text-transform:uppercase; letter-spacing:0.5px;">
              2. 400 Yeşil Reçeteli İlaç Kriz Nedeni Dağılımı ve Kolektif Puan:
            </div>
            <p style="font-size:13px; color:#64748b; margin:3px 0 0;">
              Veri tabanındaki 400 yeşil reçeteli ilacın FDA resmi kriz gerekçeleri R₄ kapsamına göre sınıflandırılmıştır:
            </p>
          </div>

          <button type="button" class="button" style="background:#db2777; border-color:#be123c; font-weight:800; font-size:12.5px; padding:10px 22px; box-shadow:0 4px 12px rgba(219,39,119,0.25);" onclick="applyCollectiveR4ToCriterion()">
            🎯 400 İlacın Ağırlıklı Ortalama R₄ Puanını (${stats.avgR4}) Ata
          </button>
        </div>

        <!-- 4 Metrik Kartı -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:12px; margin-bottom:18px;">
          <div style="background:#fef2f2; padding:12px 14px; border-radius:10px; border:1px solid #fecaca;">
            <div style="font-size:11px; font-weight:700; color:#991b1b; text-transform:uppercase;">Kapsama Giren Krizler (100 Puan):</div>
            <div style="font-size:18px; font-weight:800; color:#7f1d1d; margin-top:2px;">${stats.inScopeCount} İlaç</div>
            <small style="font-size:11px; color:#991b1b; display:block; margin-top:2px;">94 API + 56 Ruhsat/Çekilme/Üretim (%37.5)</small>
          </div>

          <div style="background:#eff6ff; padding:12px 14px; border-radius:10px; border:1px solid #bfdbfe;">
            <div style="font-size:11px; font-weight:700; color:#1d4ed8; text-transform:uppercase;">Kapsam Dışı Krizler (20 Puan):</div>
            <div style="font-size:18px; font-weight:800; color:#1e40af; margin-top:2px;">${stats.otherCount} İlaç</div>
            <small style="font-size:11px; color:#3b82f6; display:block; margin-top:2px;">75 Lojistik + 104 Talep + 71 Diğer (%62.5)</small>
          </div>

          <div style="background:#fffbeb; padding:12px 14px; border-radius:10px; border:1px solid #fde68a;">
            <div style="font-size:11px; font-weight:700; color:#b45309; text-transform:uppercase;">Eksik / Belirsiz Veri:</div>
            <div style="font-size:18px; font-weight:800; color:#92400e; margin-top:2px;">${stats.missingCount} İlaç</div>
            <small style="font-size:11px; color:#b45309; display:block; margin-top:2px;">
              ${stats.missingCount > 0 ? '⚠️ Eksik veri tespit edildi' : '🟢 400 İlacın Tümü Tanımlı'}
            </small>
          </div>

          <div style="background:linear-gradient(135deg, #fdf2f8 0%, #fce7f3 100%); padding:12px 14px; border-radius:10px; border:1.5px solid #f9a8d4; box-shadow:0 2px 8px rgba(219,39,119,0.1);">
            <div style="font-size:11px; font-weight:800; color:#be123c; text-transform:uppercase;">Kolektif Ağırlıklı R₄:</div>
            <div style="font-size:19px; font-weight:800; color:#9f1239; margin-top:2px;">${stats.avgR4} / 100</div>
            <small style="font-size:11px; font-weight:700; color:#be123c; display:block; margin-top:2px;">Orta-Yüksek Risk Bandı</small>
          </div>
        </div>

        <!-- Risk Kademe Filtreleri / Butonları -->
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
          <span style="font-size:12px; font-weight:700; color:#64748b; margin-right:4px;">Kapsama Göre Filtrele:</span>
          <button type="button" class="r2-filter-btn ${r4DrugFilterState.scopeFilter === 'all' ? 'active' : ''}" onclick="handleR4ScopeFilter('all')">
            🌐 Tümü (${stats.total})
          </button>
          <button type="button" class="r2-filter-btn ${r4DrugFilterState.scopeFilter === 'in_scope' ? 'active' : ''}" style="${r4DrugFilterState.scopeFilter === 'in_scope' ? 'background:#fee2e2; border-color:#fca5a5; color:#991b1b;' : 'border-color:#fecaca; color:#be123c;'}" onclick="handleR4ScopeFilter('in_scope')">
            🚨 R₄ Kapsamında (100 Puan): <b>${stats.inScopeCount}</b>
          </button>
          <button type="button" class="r2-filter-btn ${r4DrugFilterState.scopeFilter === 'other' ? 'active' : ''}" style="${r4DrugFilterState.scopeFilter === 'other' ? 'background:#e0f2fe; border-color:#bae6fd; color:#0369a1;' : 'border-color:#bfdbfe; color:#1d4ed8;'}" onclick="handleR4ScopeFilter('other')">
            📦 Kapsam Dışı Diğer Nedenler (20 Puan): <b>${stats.otherCount}</b>
          </button>
          ${stats.missingCount > 0 ? `
            <button type="button" class="r2-filter-btn ${r4DrugFilterState.scopeFilter === 'missing' ? 'active' : ''}" style="border-color:#fde68a; color:#b45309;" onclick="handleR4ScopeFilter('missing')">
              ⚠️ Eksik Veri: <b>${stats.missingCount}</b>
            </button>
          ` : ''}
        </div>
      </div>

      <!-- BÖLÜM 3: 400 İLAÇ BAZINDA KRİZ GEREKÇESİ, KAPSAM VE NİHAİ R₄ TABLOSU -->
      <div style="background:#ffffff; border:1.5px solid #f9a8d4; border-radius:14px; padding:22px; margin-bottom:22px; box-shadow:0 4px 14px rgba(219,39,119,0.04);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:17px; font-family:Outfit; color:#831843; display:flex; align-items:center; gap:8px;">
              <span>📋</span> 400 Yeşil Reçeteli İlaç İçin Kriz Kök Nedeni ve Nihai R₄ Tablosu
            </h3>
            <p style="margin:0; font-size:12.5px; color:#64748b;">
              Her ilacın FDA bildirimindeki kriz kök nedeni analiz edilmiş, R₄ kapsamına göre 100 veya 20 puan atanmıştır.
            </p>
          </div>

          <div style="position:relative; width:260px;">
            <input type="text" value="${esc(r4DrugFilterState.query)}" placeholder="İlaç adı, üretici veya neden ara..." style="width:100%; height:34px; padding:0 12px 0 30px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12px; outline:none; box-sizing:border-box;" oninput="handleR4DrugSearch(this.value)">
            <span style="position:absolute; left:9px; top:8px; font-size:13px; color:#94a3b8;">🔍</span>
          </div>
        </div>

        <div class="data-table" style="overflow-x:auto;">
          <table class="r4-table">
            <thead>
              <tr>
                <th style="width:40px; text-align:center;">#</th>
                <th style="min-width:180px;">İlaç / Etkin Madde & Dozaj Formu</th>
                <th style="min-width:160px;">Üretici Firma</th>
                <th style="min-width:260px;">FDA Sıkıntı Nedeni (Kök Neden)</th>
                <th style="min-width:140px; text-align:center;">R₄ Kapsamı</th>
                <th style="min-width:170px;">Sıkıntı Kategorisi</th>
                <th style="min-width:120px; text-align:center;">Nihai R₄ Skoru</th>
                <th style="min-width:140px; text-align:center;">İşlem</th>
              </tr>
            </thead>
            <tbody>
              ${r4PaginatedDrugs.length === 0 ? `
                <tr>
                  <td colspan="8" style="text-align:center; padding:32px; color:#64748b;">
                    Arama kriterlerine uygun yeşil reçeteli ilaç bulunamadı.
                  </td>
                </tr>
              ` : r4PaginatedDrugs.map((item, idx) => {
                const r = item.record;
                const seq = r4StartIdx + idx + 1;
                const isSelected = riskCriteriaSelectedDrugId && String(riskCriteriaSelectedDrugId) === String(r.id);
                return `
                  <tr style="border-bottom:1px solid #f1f5f9; ${isSelected ? 'background:#fdf2f8;' : ''}">
                    <td style="text-align:center; font-weight:700; color:#64748b;">${seq}</td>
                    <td>
                      <div style="font-weight:700; color:#0f172a; font-size:13px;">${esc(r.generic_name || r.brand_name || '—')}</div>
                      <div style="font-size:11.5px; color:#64748b; margin-top:2px;">${esc(r.presentation || '—')}</div>
                    </td>
                    <td>
                      <span style="font-weight:600; color:#334155; font-size:12px;">🏢 ${esc(r.manufacturer || r.vendor || '—')}</span>
                    </td>
                    <td style="font-size:12px; color:#334155;">
                      <div style="line-height:1.45; font-weight:500;">${esc(item.reasonDisplay)}</div>
                    </td>
                    <td style="text-align:center;">
                      ${item.isMissing ? `
                        <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-weight:800; font-size:11px; padding:3px 8px;">
                          ⚠️ Eksik Veri
                        </span>
                      ` : (item.status === 'in_scope' ? `
                        <span class="badge" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; font-weight:800; font-size:11px; padding:3px 8px;">
                          ✓ Kapsamda (Evet)
                        </span>
                      ` : `
                        <span class="badge" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; font-weight:700; font-size:11px; padding:3px 8px;">
                          Kapsam Dışı (Hayır)
                        </span>
                      `)}
                    </td>
                    <td>
                      <span class="badge" style="background:${item.badgeBg}; color:${item.badgeColor}; border:1px solid ${item.border}; font-weight:700; font-size:11px; padding:3px 8px;">
                        ${esc(item.categoryTitle)}
                      </span>
                    </td>
                    <td style="text-align:center;">
                      <div style="display:inline-flex; align-items:center; gap:6px;">
                        <span class="badge" style="background:${item.badgeBg}; color:${item.badgeColor}; border:1px solid ${item.border}; font-weight:900; font-size:13px; padding:4px 10px;">
                          ${item.r4Score}/100
                        </span>
                      </div>
                    </td>
                    <td style="text-align:center;">
                      <button type="button" class="button secondary" style="font-size:11px; padding:5px 10px; font-weight:700; color:#be123c; border-color:#f9a8d4; background:#fff;" onclick="applySingleDrugR4ToCriterion('${esc(r.id)}')">
                        🎯 Bu Puanı (${item.r4Score}) R₄'e Ata
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <!-- Sayfalama Kontrolleri -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:14px;">
          <div style="font-size:12px; color:var(--muted); font-weight:600;">
            Filtrelenen <b>${r4TotalFiltered}</b> yeşil reçeteli ilaçtan <b>${r4StartIdx + 1} - ${r4EndIdx}</b> arası listeleniyor.
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button type="button" class="button secondary" style="font-size:11px; padding:5px 12px; font-weight:700;" onclick="handleR4DrugPage(${r4DrugFilterState.page - 1})" ${r4DrugFilterState.page <= 1 ? 'disabled' : ''}>
              ← Önceki
            </button>
            <span style="font-size:12px; font-weight:700; padding:0 8px; color:var(--ink);">
              ${r4DrugFilterState.page} / ${r4TotalPages}
            </span>
            <button type="button" class="button secondary" style="font-size:11px; padding:5px 12px; font-weight:700;" onclick="handleR4DrugPage(${r4DrugFilterState.page + 1})" ${r4DrugFilterState.page >= r4TotalPages ? 'disabled' : ''}>
              Sonraki →
            </button>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 4: KRİTER İÇİ ALT GÖSTERGE SİSTEMİ -->
      <div class="dsrds-boxed-formula" style="margin-bottom: 22px; border-color:#f9a8d4;">
        <div style="font-size:11px; font-weight:800; color:#db2777; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
          Kriter İçi Matematiksel Alt Gösterge Denklem Sistemi:
        </div>
        <div style="font-family:'DM Mono', monospace, Consolas; font-size:16px; font-weight:800; color:#9f1239; margin:8px 0; background:#fdf2f8; padding:12px 16px; border-radius:8px; border:1px solid #f9a8d4;">
          R₄ = [ ∑<sub>j=1</sub><sup>n₄</sup> ( a₄<sub>j</sub> × S₄<sub>j</sub> ) ] / [ ∑<sub>j=1</sub><sup>n₄</sup> a₄<sub>j</sub> ] = 0.35 S₄,₁ + 0.30 S₄,₂ + 0.35 S₄,₃
        </div>
        <div style="font-size:12px; color:#475569; line-height:1.6; margin-top:8px;">
          • <b>R₄</b>: Üretim, hammadde ve kalite kesintileri kriterinin nihai risk puanı (0–100).<br>
          • <b>a₄₁ (Hammadde / API sıkıntısı)</b>: %35 ağırlık · Aktif veya inaktif girdi temin kesintisi.<br>
          • <b>a₄₂ (GMP / kalite uyumsuzluğu)</b>: %30 ağırlık · İyi Üretim Uygulamaları ve kalite kısıtları.<br>
          • <b>a₄₃ (Ruhsat / çekilme / üretim kesintisi)</b>: %35 ağırlık · Ruhsat askısı, piyasadan çekilme veya terk.<br>
        </div>
      </div>

      <div class="crit-action-bar" style="margin-bottom: 20px;">
        <button type="button" class="button" style="font-size:12px; padding:9px 18px; font-weight:700; background:#db2777; border-color:#be123c;" onclick="addSubCriterion(4)">
          ➕ Yeni Alt Gösterge Ekle (S₄<sub>j</sub>)
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; font-weight:700;" onclick="distributeSubWeightsEqually(4)">
          ⚖ Alt Ağırlıkları Eşit Dağıt
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#fdf2f8; color:#be123c; border-color:#f9a8d4; font-weight:700;" onclick="applySubScoreToMainCriterion(4)">
          ✓ Alt Göstergelerden Hesaplananı Aktar
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#fdf2f8; color:#be123c; border-color:#f9a8d4; margin-left:auto; font-weight:700;" onclick="clearSubCriteriaOfCriterion(4)">
          🗑 Temizle
        </button>
      </div>

      <div class="data-table" style="background:#ffffff; border-radius:12px; border:1.5px solid #f9a8d4; overflow:hidden;">
        <table class="sub-crit-table">
          <thead>
            <tr style="background: #fdf2f8;">
              <th style="width:50px; text-align:center;">j</th>
              <th style="min-width:280px;">Alt Gösterge Tanımı</th>
              <th style="width:140px; text-align:center;">Veri Durumu</th>
              <th style="width:150px; text-align:center;">Alt Ağırlık (a₄<sub>j</sub>, %)</th>
              <th style="width:150px; text-align:center;">Risk Puanı (S₄<sub>j</sub>, 0-100)</th>
              <th style="width:140px; text-align:center;">Ağırlıklı Katkı</th>
              <th style="width:70px; text-align:center;">Sil</th>
            </tr>
          </thead>
          <tbody>
            ${c.subCriteria.map((sub, idx) => {
              const contrib = ((Number(sub.weight) || 0) * (Number(sub.score) || 0) / 100).toFixed(2);
              return `
                <tr>
                  <td style="text-align:center; font-weight:700; color:var(--muted);">${idx + 1}</td>
                  <td>
                    <input type="text" value="${esc(sub.name)}" placeholder="Alt gösterge adını girin..." onchange="updateSubCriterionName(4, ${sub.id}, this.value)" oninput="updateSubCriterionName(4, ${sub.id}, this.value)">
                  </td>
                  <td style="text-align:center;">
                    ${sub.dataStatus === 'insufficient' ? `
                      <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-weight:800; font-size:10.5px; padding:2px 7px;" title="Kriz nedeni bilinmediği için eksik veri uyarısı verilmiştir">⚠️ Eksik Veri</span>
                    ` : `
                      <span class="badge" style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-weight:800; font-size:10.5px; padding:2px 7px;">🟢 Mevcut</span>
                    `}
                  </td>
                  <td>
                    <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                      <input type="number" min="0" max="100" value="${sub.weight}" style="text-align:center; font-weight:700;" onchange="updateSubCriterionWeight(4, ${sub.id}, this.value)">
                      <span style="font-size:11px; font-weight:700; color:var(--muted)">%</span>
                    </div>
                  </td>
                  <td>
                    <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                      <input type="number" min="0" max="100" step="0.1" value="${sub.score}" style="text-align:center; font-weight:700; color:#be123c;" onchange="updateSubCriterionScore(4, ${sub.id}, this.value)">
                      <span style="font-size:11px; font-weight:700; color:var(--muted)">/100</span>
                    </div>
                  </td>
                  <td style="text-align:center; font-weight:800; color:#0f2942; font-family:'DM Mono', monospace;">
                    +${contrib}
                  </td>
                  <td style="text-align:center;">
                    <button type="button" title="Sil" style="border:0; background:none; cursor:pointer; font-size:16px; color:#ef4444;" onclick="removeSubCriterion(4, ${sub.id})">
                      🗑
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
          <tfoot>
            <tr style="background:#f8fafc; font-weight:800; border-top:2px solid #e2e8f0;">
              <td colspan="3" style="text-align:right; color:var(--ink);">Ağırlıklar Toplamı & Ağırlıklı Ortalama Risk:</td>
              <td style="text-align:center; color:${subWeightSum === 100 ? 'var(--green)' : '#ea580c'};">
                ${subWeightSum}% ${subWeightSum === 100 ? '✓' : '⚠️'}
              </td>
              <td style="text-align:center; font-size:15px; color:#be123c;">
                ${subScore.toFixed(2)} / 100
              </td>
              <td style="text-align:center; color:#be123c; font-family:'DM Mono', monospace;">
                ${subScore.toFixed(2)}
              </td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  `;
}

function renderCriterion5DetailPage(c) {
  const stats = getR5DistributionStats();
  const allDrugs = getV2Green400Records();

  let filteredR5Drugs = allDrugs.map(r => {
    const res = calculateDrugR5Score(r);
    return {
      record: r,
      r5Score: res.score,
      sL: res.sL,
      sLLabel: res.sLLabel,
      sV: res.sV,
      sVLabel: res.sVLabel,
      sG: res.sG,
      sGLabel: res.sGLabel,
      isMissingSg: res.isMissingSg,
      sB: res.sB,
      sBLabel: res.sBLabel,
      isImport: res.isImport,
      isSterileOrCold: res.isSterileOrCold,
      hasShippingDelay: res.hasShippingDelay,
      level: res.level,
      tierKey: res.tierKey,
      color: res.color,
      bg: res.bg,
      border: res.border,
      badgeBg: res.badgeBg,
      badgeColor: res.badgeColor
    };
  });

  if (r5DrugFilterState.query) {
    const q = r5DrugFilterState.query.toLowerCase().trim();
    filteredR5Drugs = filteredR5Drugs.filter(item => {
      const r = item.record;
      const gn = (r.generic_name || '').toLowerCase();
      const bn = (r.brand_name || '').toLowerCase();
      const mf = (r.manufacturer || r.vendor || '').toLowerCase();
      const pr = (r.presentation || '').toLowerCase();
      const sr = (r.shortage_reason || r.reasonText || '').toLowerCase();
      const orig = (r.greenData?.origin || '').toLowerCase();
      return gn.includes(q) || bn.includes(q) || mf.includes(q) || pr.includes(q) || sr.includes(q) || orig.includes(q);
    });
  }

  if (r5DrugFilterState.tierFilter !== 'all') {
    if (r5DrugFilterState.tierFilter === 'shipping_delay') {
      filteredR5Drugs = filteredR5Drugs.filter(item => item.hasShippingDelay);
    } else if (r5DrugFilterState.tierFilter === 'sterile') {
      filteredR5Drugs = filteredR5Drugs.filter(item => item.isSterileOrCold);
    } else if (r5DrugFilterState.tierFilter === 'import') {
      filteredR5Drugs = filteredR5Drugs.filter(item => item.isImport);
    } else {
      filteredR5Drugs = filteredR5Drugs.filter(item => item.tierKey === r5DrugFilterState.tierFilter);
    }
  }

  const r5TotalFiltered = filteredR5Drugs.length;
  const r5PageSize = r5DrugFilterState.pageSize || 15;
  const r5TotalPages = Math.max(1, Math.ceil(r5TotalFiltered / r5PageSize));
  if (r5DrugFilterState.page > r5TotalPages) r5DrugFilterState.page = r5TotalPages;
  const r5StartIdx = (r5DrugFilterState.page - 1) * r5PageSize;
  const r5EndIdx = Math.min(r5StartIdx + r5PageSize, r5TotalFiltered);
  const r5PaginatedDrugs = filteredR5Drugs.slice(r5StartIdx, r5EndIdx);

  const subWeightSum = c.subCriteria.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
  const subScore = c.subCriteria.length > 0
    ? (subWeightSum > 0
        ? c.subCriteria.reduce((sum, s) => sum + ((Number(s.weight) || 0) * (Number(s.score) || 0)), 0) / subWeightSum
        : c.subCriteria.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / c.subCriteria.length)
    : 0;

  page.innerHTML = `
    <div style="margin-bottom: 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
      <button type="button" class="button secondary" style="font-size:12.5px; padding:10px 20px; display:inline-flex; align-items:center; gap:8px; font-weight:700; border:1.5px solid #bae6fd;" onclick="leaveCriterion()">
        ← 8 Kriter Butonuna & Ana Ekrana Geri Dön
      </button>
      <div style="display:flex; align-items:center; gap:8px;">
        <span class="badge" style="background:#f0f9ff; color:#0284c7; border:1.5px solid #7dd3fc; font-weight:800; font-size:12px; padding:6px 14px;">
          🚢 R₅ Kriter Analiz & Alt Ağırlık Sistemi
        </span>
      </div>
    </div>

    <section class="glass panel" style="border-left: 6px solid #0284c7; border-color:#7dd3fc; padding: 26px; margin-bottom: 22px; background: linear-gradient(180deg, rgba(255,255,255,0.95) 0%, #f0f9ff 100%);">
      <!-- Kriter Başlık Bandı -->
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px; margin-bottom: 22px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <div class="dsrds-crit-badge" style="width:56px; height:56px; font-size:22px; background:linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%); box-shadow:0 4px 14px rgba(2, 132, 199, 0.35);">
            R₅
          </div>
          <div>
            <h1 style="margin:0; font-size:22px; font-family:Outfit; color:#0f2942; display:flex; align-items:center; gap:8px;">
              <span>🚢</span> Tedarik Süresi ve Lojistik Riskleri
            </h1>
            <p style="color:#5a7590; font-size:13px; margin:3px 0 0; font-style:italic;">
              Lead time and logistics · Değişken Kodu: <b style="color:#0284c7;">R5</b> · Ana Denklem Ağırlığı: <b style="color:#0284c7;">%10 (0.10)</b>
            </p>
          </div>
        </div>

        <!-- Ağırlık ve Katsayı Ayar Kutusu -->
        <div style="display:flex; gap:12px; align-items:center; background:#ffffff; padding:10px 18px; border-radius:12px; border:1.5px solid #7dd3fc; box-shadow:0 4px 12px rgba(2,132,199,0.08);">
          <div>
            <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">Kriter Ağırlığı (w₅):</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" value="${c.weight}" style="width:65px; height:32px; font-weight:800; text-align:center; border:1px solid #cbd5e1; border-radius:6px;" onchange="updateMainCriterionWeight(5, this.value)">
              <span style="font-weight:700; color:var(--muted); font-size:12px;">% (${(c.weight/100).toFixed(2)})</span>
            </div>
          </div>
          <div style="border-left:1px solid #cbd5e1; padding-left:12px;">
            <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">R₅ Risk Puanı:</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" value="${c.score}" id="r5MainScoreInput" style="width:65px; height:32px; font-weight:800; text-align:center; border:2px solid #0284c7; border-radius:6px; color:#0284c7;" onchange="updateMainCriterionScore(5, this.value)">
              <span style="font-weight:700; color:var(--muted); font-size:12px;">/100</span>
            </div>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 1: METODOLOJİ, 4 ALT BİLEŞEN VE MATEMATİKSEL MODEL -->
      <div style="background:#ffffff; border-radius:14px; border:1.5px solid #7dd3fc; padding:22px; margin-bottom:22px; box-shadow:0 4px 14px rgba(2, 132, 199, 0.05);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:17px; font-family:Outfit; color:#0369a1; display:flex; align-items:center; gap:8px;">
              <span>📋</span> 1. Metodoloji, 4 Alt Bileşen ve Matematiksel Model
            </h3>
            <p style="margin:0; font-size:12.5px; color:#64748b; line-height:1.5;">
              <b>R₅</b> kriteri, siparişten teslimata geçen süreyi, teslimat tarihlerindeki öngörülemezliği, sevkiyat kaynaklı gecikmeleri ve tek ülke/güzergâh bağımlılığını 4 alt bileşen üzerinden 0–100 skalasında ağırlıklandırarak değerlendirir.
            </p>
          </div>
          <span class="badge" style="background:#f0f9ff; color:#0284c7; border:1px solid #7dd3fc; font-weight:800; font-size:11.5px; padding:4px 10px;">
            4 Alt Bileşenli Lojistik Modeli
          </span>
        </div>

        <!-- 4 Alt Kriter Tablosu -->
        <div class="data-table" style="margin-bottom:16px; overflow-x:auto;">
          <table class="r5-tier-table">
            <thead>
              <tr>
                <th style="min-width:240px; text-align:left;">Alt Bileşen Tanımı</th>
                <th style="width:100px; text-align:center;">Değişken</th>
                <th style="width:120px; text-align:center;">İç Ağırlık</th>
                <th style="min-width:280px; text-align:left;">Ölçülen Gösterge & Veri Seti Eşleme Mantığı</th>
                <th style="width:130px; text-align:center;">Risk Puan Aralığı</th>
                <th style="width:130px; text-align:center;">400 İlaç Ortalaması</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="font-weight:700; color:#0f172a;">1. Tedarik Süresi (Lead Time)</td>
                <td style="text-align:center; font-family:'DM Mono', monospace; font-weight:800; color:#0284c7;">S_L</td>
                <td style="text-align:center; font-weight:800; color:#0284c7;">%35 (0.35)</td>
                <td style="font-size:12.5px; color:#334155;">
                  Siparişten teslimata kadar geçen süre: İthal & soğuk zincir/steril (95), standart ithal (85), yerli enjeksiyon (60), yerli oral katı (30)
                </td>
                <td style="text-align:center; font-weight:700; color:#0f172a;">30 – 95</td>
                <td style="text-align:center; font-weight:800; color:#0284c7;">${stats.avgL} / 100</td>
              </tr>
              <tr>
                <td style="font-weight:700; color:#0f172a;">2. Tedarik Süresindeki Değişkenlik</td>
                <td style="text-align:center; font-family:'DM Mono', monospace; font-weight:800; color:#0284c7;">S_V</td>
                <td style="text-align:center; font-weight:800; color:#0284c7;">%25 (0.25)</td>
                <td style="font-size:12.5px; color:#334155;">
                  Teslimat sürelerinin öngörülemezliği: İthal & FDA stok kısıtı (90), yerli stok kısıtı (70), ithal rutin (45), yerli rutin (20)
                </td>
                <td style="text-align:center; font-weight:700; color:#0f172a;">20 – 90</td>
                <td style="text-align:center; font-weight:800; color:#0284c7;">${stats.avgV} / 100</td>
              </tr>
              <tr>
                <td style="font-weight:700; color:#0f172a;">3. Lojistik Gecikme Riski</td>
                <td style="text-align:center; font-family:'DM Mono', monospace; font-weight:800; color:#0284c7;">S_G</td>
                <td style="text-align:center; font-weight:800; color:#0284c7;">%25 (0.25)</td>
                <td style="font-size:12.5px; color:#334155;">
                  Sevkiyat ve dağıtım kaynaklı aksamalar: FDA'da doğrudan "Delay in shipping" bildirilmiş (100), ithal soğuk zincir (50), standart ithal (35), yerli (20)
                </td>
                <td style="text-align:center; font-weight:700; color:#0f172a;">20 – 100</td>
                <td style="text-align:center; font-weight:800; color:#0284c7;">${stats.avgG} / 100</td>
              </tr>
              <tr>
                <td style="font-weight:700; color:#0f172a;">4. Tedarik Zinciri Bağımlılığı</td>
                <td style="text-align:center; font-family:'DM Mono', monospace; font-weight:800; color:#0284c7;">S_B</td>
                <td style="text-align:center; font-weight:800; color:#0284c7;">%15 (0.15)</td>
                <td style="font-size:12.5px; color:#334155;">
                  Coğrafi ve güzergâh bağımlılığı: Tek ithalatçı bağımlısı (%100 İthal & 0 Yerli Muadil) (100), kısmi ithal (65), yerli çoklu kanal (25)
                </td>
                <td style="text-align:center; font-weight:700; color:#0f172a;">25 – 100</td>
                <td style="text-align:center; font-weight:800; color:#0284c7;">${stats.avgB} / 100</td>
              </tr>
              <tr style="background:#f0f9ff; font-weight:800;">
                <td style="color:#0369a1;">TOPLAM AĞIRLIKLI R₅ MODELİ</td>
                <td style="text-align:center; color:#0369a1;">∑</td>
                <td style="text-align:center; color:#0369a1;">%100 (1.00)</td>
                <td colspan="2" style="font-family:'DM Mono', monospace; font-size:12.5px; color:#0369a1;">
                  R₅ = 0.35 S_L + 0.25 S_V + 0.25 S_G + 0.15 S_B
                </td>
                <td style="text-align:center; font-size:14px; color:#0369a1;">
                  ${stats.avgR5} / 100
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 4 Formül Kutusu -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:14px;">
          <div style="background:#f8fafc; padding:14px 18px; border-radius:10px; border:1.5px solid #cbd5e1;">
            <div style="font-size:11px; font-weight:800; color:#475569; text-transform:uppercase;">1. S_L — Tedarik Süresi (%35):</div>
            <div style="font-size:14px; font-weight:800; color:#0f172a; margin:6px 0; font-family:'DM Mono', monospace;">
              İthal/Soğuk: 95 · İthal: 85 · Yerli: 30
            </div>
            <div style="font-size:12px; color:#475569; line-height:1.45;">
              • Siparişten teslimata kadar geçen süre. Taşıma mesafesi ve soğuk zincir gereksinimi arttıkça puan yükselir.
            </div>
          </div>

          <div style="background:#eff6ff; padding:14px 18px; border-radius:10px; border:1.5px solid #bfdbfe;">
            <div style="font-size:11px; font-weight:800; color:#1d4ed8; text-transform:uppercase;">2. S_V — Değişkenlik (%25):</div>
            <div style="font-size:14px; font-weight:800; color:#1e40af; margin:6px 0; font-family:'DM Mono', monospace;">
              Kısıtlı: 70–90 · Rutin: 20–45
            </div>
            <div style="font-size:12px; color:#1e40af; line-height:1.45;">
              • Teslimat sürelerindeki belirsizlik ve termin sapmaları. FDA stok kısıtı ve gümrük değişkenliği puanlanır.
            </div>
          </div>

          <div style="background:#fef2f2; padding:14px 18px; border-radius:10px; border:1.5px solid #fecaca;">
            <div style="font-size:11px; font-weight:800; color:#b91c1c; text-transform:uppercase;">3. S_G — Lojistik Gecikme (%25):</div>
            <div style="font-size:14px; font-weight:800; color:#991b1b; margin:6px 0; font-family:'DM Mono', monospace;">
              Shipping Delay: 100 · Standart: 20–50
            </div>
            <div style="font-size:12px; color:#7f1d1d; line-height:1.45;">
              • FDA'da sevkiyat gecikmesi bildirilen ilaçlar 100 puan alır. Kriz nedeni boşsa eksik veri uyarısı verilir.
            </div>
          </div>

          <div style="background:#faf5ff; padding:14px 18px; border-radius:10px; border:1.5px solid #e9d5ff;">
            <div style="font-size:11px; font-weight:800; color:#7e22ce; text-transform:uppercase;">4. S_B — Coğrafi Bağımlılık (%15):</div>
            <div style="font-size:14px; font-weight:800; color:#6b21a8; margin:6px 0; font-family:'DM Mono', monospace;">
              0 Muadil İthal: 100 · Yerli: 25
            </div>
            <div style="font-size:12px; color:#581c87; line-height:1.45;">
              • Tek kaynak ülke veya dış güzergâha coğrafi bağımlılık. Yerli muadili olmayan ithal ilaçlar 100 puan alır.
            </div>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 2: 400 YEŞİL REÇETELİ İLAÇ İSTATİSTİK ÖZETİ & KOLEKTİF AKTARIM -->
      <div style="background:#ffffff; border:1.5px solid #7dd3fc; border-radius:14px; padding:22px; margin-bottom:22px; box-shadow:0 4px 14px rgba(2,132,199,0.04);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:16px;">
          <div>
            <div style="font-size:12px; font-weight:800; color:#0284c7; text-transform:uppercase; letter-spacing:0.5px;">
              2. 400 Yeşil Reçeteli İlaç Lojistik Risk Dağılımı ve Kolektif Puan:
            </div>
            <p style="font-size:13px; color:#64748b; margin:3px 0 0;">
              Veri tabanındaki 400 yeşil reçeteli ilacın tedarik menşei, soğuk zincir gereksinimi ve sevkiyat durumları analiz edilmiştir:
            </p>
          </div>

          <button type="button" class="button" style="background:#0284c7; border-color:#0369a1; font-weight:800; font-size:12.5px; padding:10px 22px; box-shadow:0 4px 12px rgba(2,132,199,0.25);" onclick="applyCollectiveR5ToCriterion()">
            🎯 400 İlacın Ağırlıklı Ortalama R₅ Puanını (${stats.avgR5}) Ata
          </button>
        </div>

        <!-- 5 Metrik Kartı -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:12px; margin-bottom:18px;">
          <div style="background:#f8fafc; padding:12px 14px; border-radius:10px; border:1px solid #e2e8f0;">
            <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">Ortalama S_L (%35):</div>
            <div style="font-size:18px; font-weight:800; color:#0f172a; margin-top:2px;">${stats.avgL} / 100</div>
            <small style="font-size:11px; color:#64748b; display:block; margin-top:2px;">Tedarik Süresi (Lead Time)</small>
          </div>

          <div style="background:#eff6ff; padding:12px 14px; border-radius:10px; border:1px solid #bfdbfe;">
            <div style="font-size:11px; font-weight:700; color:#1d4ed8; text-transform:uppercase;">Ortalama S_V (%25):</div>
            <div style="font-size:18px; font-weight:800; color:#1e40af; margin-top:2px;">${stats.avgV} / 100</div>
            <small style="font-size:11px; color:#3b82f6; display:block; margin-top:2px;">Tedarik Değişkenliği</small>
          </div>

          <div style="background:#fef2f2; padding:12px 14px; border-radius:10px; border:1px solid #fecaca;">
            <div style="font-size:11px; font-weight:700; color:#b91c1c; text-transform:uppercase;">Ortalama S_G (%25):</div>
            <div style="font-size:18px; font-weight:800; color:#991b1b; margin-top:2px;">${stats.avgG} / 100</div>
            <small style="font-size:11px; color:#b91c1c; display:block; margin-top:2px;">${stats.shippingDelayCount} İlaçta Sevkiyat Gecikmesi</small>
          </div>

          <div style="background:#faf5ff; padding:12px 14px; border-radius:10px; border:1px solid #e9d5ff;">
            <div style="font-size:11px; font-weight:700; color:#7e22ce; text-transform:uppercase;">Ortalama S_B (%15):</div>
            <div style="font-size:18px; font-weight:800; color:#6b21a8; margin-top:2px;">${stats.avgB} / 100</div>
            <small style="font-size:11px; color:#7e22ce; display:block; margin-top:2px;">${stats.importCount} İlaç İthal Menşeli</small>
          </div>

          <div style="background:linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%); padding:12px 14px; border-radius:10px; border:1.5px solid #7dd3fc; box-shadow:0 2px 8px rgba(2,132,199,0.1);">
            <div style="font-size:11px; font-weight:800; color:#0369a1; text-transform:uppercase;">Kolektif Ağırlıklı R₅:</div>
            <div style="font-size:19px; font-weight:800; color:#0c4a6e; margin-top:2px;">${stats.avgR5} / 100</div>
            <small style="font-size:11px; font-weight:700; color:#0369a1; display:block; margin-top:2px;">Çok Yüksek Risk Bandı</small>
          </div>
        </div>

        <!-- Risk Kademe ve Filtre Çipleri -->
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
          <span style="font-size:12px; font-weight:700; color:#64748b; margin-right:4px;">Lojistik Filtreleri:</span>
          <button type="button" class="r2-filter-btn ${r5DrugFilterState.tierFilter === 'all' ? 'active' : ''}" onclick="handleR5TierFilter('all')">
            🌐 Tümü (${stats.total})
          </button>
          <button type="button" class="r2-filter-btn ${r5DrugFilterState.tierFilter === 'shipping_delay' ? 'active' : ''}" style="${r5DrugFilterState.tierFilter === 'shipping_delay' ? 'background:#fee2e2; border-color:#fca5a5; color:#991b1b;' : 'border-color:#fecaca; color:#b91c1c;'}" onclick="handleR5TierFilter('shipping_delay')">
            🚨 Sevkiyat Gecikmesi Bildirilenler (${stats.shippingDelayCount})
          </button>
          <button type="button" class="r2-filter-btn ${r5DrugFilterState.tierFilter === 'sterile' ? 'active' : ''}" style="${r5DrugFilterState.tierFilter === 'sterile' ? 'background:#e0f2fe; border-color:#bae6fd; color:#0369a1;' : 'border-color:#bfdbfe; color:#0284c7;'}" onclick="handleR5TierFilter('sterile')">
            ❄️ Soğuk Zincir / Enjeksiyon (${stats.sterileCount})
          </button>
          <button type="button" class="r2-filter-btn ${r5DrugFilterState.tierFilter === 'import' ? 'active' : ''}" style="${r5DrugFilterState.tierFilter === 'import' ? 'background:#faf5ff; border-color:#e9d5ff; color:#6b21a8;' : 'border-color:#e9d5ff; color:#7e22ce;'}" onclick="handleR5TierFilter('import')">
            🚢 İthal Menşeliler (${stats.importCount})
          </button>
          ${stats.tiers.map(t => `
            <button type="button" class="r2-filter-btn ${r5DrugFilterState.tierFilter === t.key ? 'active' : ''}" onclick="handleR5TierFilter('${t.key}')">
              <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${t.color};"></span>
              ${t.label}: <b>${t.count}</b>
            </button>
          `).join('')}
        </div>
      </div>

      <!-- BÖLÜM 3: 400 İLAÇ BAZINDA 4 ALT GÖSTERGE VE NİHAİ R₅ TABLOSU -->
      <div style="background:#ffffff; border:1.5px solid #7dd3fc; border-radius:14px; padding:22px; margin-bottom:22px; box-shadow:0 4px 14px rgba(2,132,199,0.04);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:17px; font-family:Outfit; color:#0369a1; display:flex; align-items:center; gap:8px;">
              <span>📋</span> 400 Yeşil Reçeteli İlaç İçin Lojistik Alt Bileşenleri ve Nihai R₅ Tablosu
            </h3>
            <p style="margin:0; font-size:12.5px; color:#64748b;">
              Her ilacın tedarik süresi (S_L), değişkenliği (S_V), lojistik gecikmesi (S_G) ve güzergâh bağımlılığı (S_B) hesaplanmıştır.
            </p>
          </div>

          <div style="position:relative; width:260px;">
            <input type="text" value="${esc(r5DrugFilterState.query)}" placeholder="İlaç adı, üretici veya form ara..." style="width:100%; height:34px; padding:0 12px 0 30px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12px; outline:none; box-sizing:border-box;" oninput="handleR5DrugSearch(this.value)">
            <span style="position:absolute; left:9px; top:8px; font-size:13px; color:#94a3b8;">🔍</span>
          </div>
        </div>

        <div class="data-table" style="overflow-x:auto;">
          <table class="r5-table">
            <thead>
              <tr>
                <th style="width:40px; text-align:center;">#</th>
                <th style="min-width:180px;">İlaç / Etkin Madde & Dozaj Formu</th>
                <th style="min-width:150px;">Üretici Firma</th>
                <th style="min-width:140px; text-align:center;">Menşei & Soğuk Zincir</th>
                <th style="min-width:100px; text-align:center;">S_L (%35)</th>
                <th style="min-width:100px; text-align:center;">S_V (%25)</th>
                <th style="min-width:100px; text-align:center;">S_G (%25)</th>
                <th style="min-width:100px; text-align:center;">S_B (%15)</th>
                <th style="min-width:120px; text-align:center;">Nihai R₅ Skoru</th>
                <th style="min-width:130px; text-align:center;">İşlem</th>
              </tr>
            </thead>
            <tbody>
              ${r5PaginatedDrugs.length === 0 ? `
                <tr>
                  <td colspan="10" style="text-align:center; padding:32px; color:#64748b;">
                    Arama kriterlerine uygun yeşil reçeteli ilaç bulunamadı.
                  </td>
                </tr>
              ` : r5PaginatedDrugs.map((item, idx) => {
                const r = item.record;
                const seq = r5StartIdx + idx + 1;
                const isSelected = riskCriteriaSelectedDrugId && String(riskCriteriaSelectedDrugId) === String(r.id);
                return `
                  <tr style="border-bottom:1px solid #f1f5f9; ${isSelected ? 'background:#f0f9ff;' : ''}">
                    <td style="text-align:center; font-weight:700; color:#64748b;">${seq}</td>
                    <td>
                      <div style="font-weight:700; color:#0f172a; font-size:13px;">${esc(r.generic_name || r.brand_name || '—')}</div>
                      <div style="font-size:11.5px; color:#64748b; margin-top:2px;">${esc(r.presentation || '—')}</div>
                    </td>
                    <td>
                      <span style="font-weight:600; color:#334155; font-size:12px;">🏢 ${esc(r.manufacturer || r.vendor || '—')}</span>
                    </td>
                    <td style="text-align:center;">
                      <div style="display:flex; flex-direction:column; gap:3px; align-items:center;">
                        <span class="badge" style="background:${item.isImport ? '#faf5ff' : '#ecfdf5'}; color:${item.isImport ? '#7e22ce' : '#047857'}; border:1px solid ${item.isImport ? '#e9d5ff' : '#a7f3d0'}; font-weight:700; font-size:10.5px; padding:2px 7px;">
                          ${item.isImport ? 'İthal Menşeli' : 'Yerli İmalat'}
                        </span>
                        ${item.isSterileOrCold ? `
                          <span class="badge" style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; font-weight:700; font-size:10px; padding:1px 6px;">
                            ❄️ Soğuk Zincir/Steril
                          </span>
                        ` : ''}
                      </div>
                    </td>
                    <td style="text-align:center;">
                      <span class="badge" style="background:#f1f5f9; color:#0f172a; border:1px solid #cbd5e1; font-weight:800; font-size:11px; padding:3px 7px;" title="${esc(item.sLLabel)}">
                        ${item.sL}/100
                      </span>
                    </td>
                    <td style="text-align:center;">
                      <span class="badge" style="background:#f1f5f9; color:#0f172a; border:1px solid #cbd5e1; font-weight:800; font-size:11px; padding:3px 7px;" title="${esc(item.sVLabel)}">
                        ${item.sV}/100
                      </span>
                    </td>
                    <td style="text-align:center;">
                      <span class="badge" style="background:${item.hasShippingDelay ? '#fee2e2' : '#f1f5f9'}; color:${item.hasShippingDelay ? '#991b1b' : '#0f172a'}; border:1px solid ${item.hasShippingDelay ? '#fca5a5' : '#cbd5e1'}; font-weight:800; font-size:11px; padding:3px 7px;" title="${esc(item.sGLabel)}">
                        ${item.sG}/100
                      </span>
                    </td>
                    <td style="text-align:center;">
                      <span class="badge" style="background:#f1f5f9; color:#0f172a; border:1px solid #cbd5e1; font-weight:800; font-size:11px; padding:3px 7px;" title="${esc(item.sBLabel)}">
                        ${item.sB}/100
                      </span>
                    </td>
                    <td style="text-align:center;">
                      <div style="display:inline-flex; align-items:center; gap:6px;">
                        <span class="badge" style="background:${item.badgeBg}; color:${item.badgeColor}; border:1px solid ${item.border}; font-weight:900; font-size:13px; padding:4px 10px;">
                          ${item.r5Score}/100
                        </span>
                      </div>
                    </td>
                    <td style="text-align:center;">
                      <button type="button" class="button secondary" style="font-size:11px; padding:5px 10px; font-weight:700; color:#0284c7; border-color:#7dd3fc; background:#fff;" onclick="applySingleDrugR5ToCriterion('${esc(r.id)}')">
                        🎯 Bu Puanı (${item.r5Score}) R₅'e Ata
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <!-- Sayfalama Kontrolleri -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:14px;">
          <div style="font-size:12px; color:var(--muted); font-weight:600;">
            Filtrelenen <b>${r5TotalFiltered}</b> yeşil reçeteli ilaçtan <b>${r5StartIdx + 1} - ${r5EndIdx}</b> arası listeleniyor.
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button type="button" class="button secondary" style="font-size:11px; padding:5px 12px; font-weight:700;" onclick="handleR5DrugPage(${r5DrugFilterState.page - 1})" ${r5DrugFilterState.page <= 1 ? 'disabled' : ''}>
              ← Önceki
            </button>
            <span style="font-size:12px; font-weight:700; padding:0 8px; color:var(--ink);">
              ${r5DrugFilterState.page} / ${r5TotalPages}
            </span>
            <button type="button" class="button secondary" style="font-size:11px; padding:5px 12px; font-weight:700;" onclick="handleR5DrugPage(${r5DrugFilterState.page + 1})" ${r5DrugFilterState.page >= r5TotalPages ? 'disabled' : ''}>
              Sonraki →
            </button>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 4: KRİTER İÇİ ALT GÖSTERGE SİSTEMİ -->
      <div class="dsrds-boxed-formula" style="margin-bottom: 22px; border-color:#7dd3fc;">
        <div style="font-size:11px; font-weight:800; color:#0284c7; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
          Kriter İçi Matematiksel Alt Gösterge Denklem Sistemi:
        </div>
        <div style="font-family:'DM Mono', monospace, Consolas; font-size:16px; font-weight:800; color:#0369a1; margin:8px 0; background:#f0f9ff; padding:12px 16px; border-radius:8px; border:1px solid #7dd3fc;">
          R₅ = [ ∑<sub>j=1</sub><sup>n₅</sup> ( a₅<sub>j</sub> × S₅<sub>j</sub> ) ] / [ ∑<sub>j=1</sub><sup>n₅</sup> a₅<sub>j</sub> ] = 0.35 S_L + 0.25 S_V + 0.25 S_G + 0.15 S_B
        </div>
        <div style="font-size:12px; color:#475569; line-height:1.6; margin-top:8px;">
          • <b>R₅</b>: Tedarik süresi ve lojistik riskleri kriterinin nihai risk puanı (0–100).<br>
          • <b>a₅₁ (Tedarik süresi S_L)</b>: %35 ağırlık · Siparişten teslimata kadar geçen süre.<br>
          • <b>a₅₂ (Tedarik süresi değişkenliği S_V)</b>: %25 ağırlık · Teslimat sürelerindeki belirsizlik/termin sapması.<br>
          • <b>a₅₃ (Lojistik gecikme riski S_G)</b>: %25 ağırlık · Sevkiyat ve dağıtım kaynaklı aksama ve gecikmeler.<br>
          • <b>a₅₄ (Tedarik zinciri bağımlılığı S_B)</b>: %15 ağırlık · Tek ülke, tek tedarikçi veya tek güzergâha bağımlılık.<br>
        </div>
      </div>

      <div class="crit-action-bar" style="margin-bottom: 20px;">
        <button type="button" class="button" style="font-size:12px; padding:9px 18px; font-weight:700; background:#0284c7; border-color:#0369a1;" onclick="addSubCriterion(5)">
          ➕ Yeni Alt Gösterge Ekle (S₅<sub>j</sub>)
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; font-weight:700;" onclick="distributeSubWeightsEqually(5)">
          ⚖ Alt Ağırlıkları Eşit Dağıt
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#f0f9ff; color:#0369a1; border-color:#7dd3fc; font-weight:700;" onclick="applySubScoreToMainCriterion(5)">
          ✓ Alt Göstergelerden Hesaplananı Aktar
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#f0f9ff; color:#0369a1; border-color:#7dd3fc; margin-left:auto; font-weight:700;" onclick="clearSubCriteriaOfCriterion(5)">
          🗑 Temizle
        </button>
      </div>

      <div class="data-table" style="background:#ffffff; border-radius:12px; border:1.5px solid #7dd3fc; overflow:hidden;">
        <table class="sub-crit-table">
          <thead>
            <tr style="background: #f0f9ff;">
              <th style="width:50px; text-align:center;">j</th>
              <th style="min-width:280px;">Alt Gösterge Tanımı</th>
              <th style="width:140px; text-align:center;">Veri Durumu</th>
              <th style="width:150px; text-align:center;">Alt Ağırlık (a₅<sub>j</sub>, %)</th>
              <th style="width:150px; text-align:center;">Risk Puanı (S₅<sub>j</sub>, 0-100)</th>
              <th style="width:140px; text-align:center;">Ağırlıklı Katkı</th>
              <th style="width:70px; text-align:center;">Sil</th>
            </tr>
          </thead>
          <tbody>
            ${c.subCriteria.map((sub, idx) => {
              const contrib = ((Number(sub.weight) || 0) * (Number(sub.score) || 0) / 100).toFixed(2);
              return `
                <tr>
                  <td style="text-align:center; font-weight:700; color:var(--muted);">${idx + 1}</td>
                  <td>
                    <input type="text" value="${esc(sub.name)}" placeholder="Alt gösterge adını girin..." onchange="updateSubCriterionName(5, ${sub.id}, this.value)" oninput="updateSubCriterionName(5, ${sub.id}, this.value)">
                  </td>
                  <td style="text-align:center;">
                    ${sub.dataStatus === 'insufficient' ? `
                      <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-weight:800; font-size:10.5px; padding:2px 7px;" title="Veri eksikliği uyarısı">⚠️ Eksik Veri</span>
                    ` : `
                      <span class="badge" style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-weight:800; font-size:10.5px; padding:2px 7px;">🟢 Mevcut</span>
                    `}
                  </td>
                  <td>
                    <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                      <input type="number" min="0" max="100" value="${sub.weight}" style="text-align:center; font-weight:700;" onchange="updateSubCriterionWeight(5, ${sub.id}, this.value)">
                      <span style="font-size:11px; font-weight:700; color:var(--muted)">%</span>
                    </div>
                  </td>
                  <td>
                    <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                      <input type="number" min="0" max="100" step="0.1" value="${sub.score}" style="text-align:center; font-weight:700; color:#0284c7;" onchange="updateSubCriterionScore(5, ${sub.id}, this.value)">
                      <span style="font-size:11px; font-weight:700; color:var(--muted)">/100</span>
                    </div>
                  </td>
                  <td style="text-align:center; font-weight:800; color:#0f2942; font-family:'DM Mono', monospace;">
                    +${contrib}
                  </td>
                  <td style="text-align:center;">
                    <button type="button" title="Sil" style="border:0; background:none; cursor:pointer; font-size:16px; color:#ef4444;" onclick="removeSubCriterion(5, ${sub.id})">
                      🗑
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
          <tfoot>
            <tr style="background:#f8fafc; font-weight:800; border-top:2px solid #e2e8f0;">
              <td colspan="3" style="text-align:right; color:var(--ink);">Ağırlıklar Toplamı & Ağırlıklı Ortalama Risk:</td>
              <td style="text-align:center; color:${subWeightSum === 100 ? 'var(--green)' : '#ea580c'};">
                ${subWeightSum}% ${subWeightSum === 100 ? '✓' : '⚠️'}
              </td>
              <td style="text-align:center; font-size:15px; color:#0284c7;">
                ${subScore.toFixed(2)} / 100
              </td>
              <td style="text-align:center; color:#0284c7; font-family:'DM Mono', monospace;">
                ${subScore.toFixed(2)}
              </td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  `;
}

function renderCriterion6DetailPage(c) {
  const stats = getR6DistributionStats();
  const allDrugs = getV2Green400Records();

  let filteredR6Drugs = allDrugs.map(r => {
    const res = calculateDrugR6Score(r);
    return {
      record: r,
      r6Score: res.score,
      rawScore: res.rawScore,
      k: res.k,
      classes: res.classes,
      level: res.level,
      color: res.color,
      bg: res.bg,
      border: res.border
    };
  });

  if (r6DrugFilterState.query) {
    const q = r6DrugFilterState.query.toLowerCase().trim();
    filteredR6Drugs = filteredR6Drugs.filter(item => {
      const r = item.record;
      const gn = (r.generic_name || '').toLowerCase();
      const bn = (r.brand_name || '').toLowerCase();
      const mf = (r.manufacturer || r.vendor || '').toLowerCase();
      const pr = (r.presentation || '').toLowerCase();
      const tc = (r.therapeuticCategory || '').toLowerCase();
      return gn.includes(q) || bn.includes(q) || mf.includes(q) || pr.includes(q) || tc.includes(q);
    });
  }

  if (r6DrugFilterState.classFilter !== 'all') {
    if (r6DrugFilterState.classFilter === 'multi') {
      filteredR6Drugs = filteredR6Drugs.filter(item => item.k >= 2);
    } else {
      filteredR6Drugs = filteredR6Drugs.filter(item => item.classes.some(cls => cls.name === r6DrugFilterState.classFilter));
    }
  }

  const r6TotalFiltered = filteredR6Drugs.length;
  const r6PageSize = r6DrugFilterState.pageSize || 15;
  const r6TotalPages = Math.max(1, Math.ceil(r6TotalFiltered / r6PageSize));
  if (r6DrugFilterState.page > r6TotalPages) r6DrugFilterState.page = r6TotalPages;
  const r6StartIdx = (r6DrugFilterState.page - 1) * r6PageSize;
  const r6EndIdx = Math.min(r6StartIdx + r6PageSize, r6TotalFiltered);
  const r6PaginatedDrugs = filteredR6Drugs.slice(r6StartIdx, r6EndIdx);

  const subWeightSum = c.subCriteria.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
  const subScore = c.subCriteria.length > 0
    ? (subWeightSum > 0
        ? c.subCriteria.reduce((sum, s) => sum + ((Number(s.weight) || 0) * (Number(s.score) || 0)), 0) / subWeightSum
        : c.subCriteria.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / c.subCriteria.length)
    : 0;

  page.innerHTML = `
    <div style="margin-bottom: 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
      <button type="button" class="button secondary" style="font-size:12.5px; padding:10px 20px; display:inline-flex; align-items:center; gap:8px; font-weight:700; border:1.5px solid #bcdcfa;" onclick="leaveCriterion()">
        ← 8 Kriter Butonuna & Ana Ekrana Geri Dön
      </button>
      <div style="display:flex; align-items:center; gap:8px;">
        <span class="badge" style="background:#ecfdf5; color:#059669; border:1.5px solid #a7f3d0; font-weight:800; font-size:12px; padding:6px 14px;">
          💊 R₆ Terapötik Grup Kıtlık Yükü & Logaritmik Normalizasyon
        </span>
      </div>
    </div>

    <section class="glass panel" style="border-left: 6px solid #059669; border-color:#a7f3d0; padding: 26px; margin-bottom: 22px; background: linear-gradient(180deg, rgba(255,255,255,0.95) 0%, #ecfdf5 100%);">
      <!-- Kriter Başlık Bandı -->
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px; margin-bottom: 22px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <div class="dsrds-crit-badge" style="width:56px; height:56px; font-size:22px; background:linear-gradient(135deg, #10b981 0%, #059669 100%); box-shadow:0 4px 14px rgba(5, 150, 105, 0.35);">
            R₆
          </div>
          <div>
            <h1 style="margin:0; font-size:22px; font-family:Outfit; color:#0f2942; display:flex; align-items:center; gap:8px;">
              <span>💊</span> İlişkili Terapötik Gruptaki Kıtlıklar
            </h1>
            <p style="color:#5a7590; font-size:13px; margin:3px 0 0; font-style:italic;">
              Related therapeutic-group shortages · Değişken Kodu: <b style="color:#059669;">R6</b> · Ana Denklem Ağırlığı: <b style="color:#059669;">%10 (0.10)</b>
            </p>
          </div>
        </div>

        <!-- Ağırlık ve Katsayı Ayar Kutusu -->
        <div style="display:flex; gap:12px; align-items:center; background:#ffffff; padding:10px 18px; border-radius:12px; border:1.5px solid #a7f3d0; box-shadow:0 4px 12px rgba(5,150,105,0.08);">
          <div>
            <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">Kriter Ağırlığı (w₆):</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" value="${c.weight}" style="width:65px; height:32px; font-weight:800; text-align:center; border:1px solid #cbd5e1; border-radius:6px;" onchange="updateMainCriterionWeight(6, this.value)">
              <span style="font-weight:700; color:var(--muted); font-size:12px;">% (${(c.weight/100).toFixed(2)})</span>
            </div>
          </div>
          <div style="border-left:1px solid #cbd5e1; padding-left:12px;">
            <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">R₆ Risk Puanı:</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" value="${c.score}" id="r6MainScoreInput" style="width:65px; height:32px; font-weight:800; text-align:center; border:2px solid #059669; border-radius:6px; color:#059669;" onchange="updateMainCriterionScore(6, this.value)">
              <span style="font-weight:700; color:var(--muted); font-size:12px;">/100</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 1. BÖLÜM: AMAÇ VE MATEMATİKSEL LOGARİTMİK NORMALİZASYON FORMÜLÜ -->
      <div style="background:#ffffff; border-radius:14px; border:1.5px solid #a7f3d0; padding:22px; margin-bottom:22px; box-shadow:0 4px 14px rgba(5, 150, 105, 0.05);">
        <h3 style="margin:0 0 6px; font-size:17px; font-family:Outfit; color:#064e3b; display:flex; align-items:center; gap:8px;">
          <span>🎯</span> 1. Amaç ve Kriter Metodolojisi
        </h3>
        <p style="margin:0 0 16px; font-size:13px; color:#334155; line-height:1.6;">
          <b>R₆ kriterinin amacı</b>, yeşil reçeteli ilaç veri setimizde hangi terapötik gruplarda daha fazla kıtlık kaydı bulunan ilaç olduğunu belirlemek ve bu bilgiyi ilaçların toplam kıtlık risk puanına yansıtmaktır.<br>
          Bir ilaç birden fazla terapötik sınıfa atanabildiği için <b>her sınıfı ayrı değerlendiriyoruz</b>. İlaç birden fazla sınıfa aitse bu sınıfların puanlarının <b>aritmetik ortalamasını</b> alıyoruz.
        </p>

        <!-- Formül Kutuları Grid -->
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap:16px;">
          <!-- Kutu A: Logaritmik Normalizasyon -->
          <div style="background:#f0fdf4; border:1.5px solid #86efac; border-radius:12px; padding:16px;">
            <div style="font-size:11px; font-weight:800; color:#047857; text-transform:uppercase; letter-spacing:0.4px; margin-bottom:6px;">
              2. Terapötik Sınıf Risk Puanı Formülü (Logaritmik Normalizasyon):
            </div>
            <div style="font-family:'DM Mono', monospace, Consolas; font-size:17px; font-weight:900; color:#065f46; background:#ffffff; padding:10px 14px; border-radius:8px; border:1px solid #a7f3d0; text-align:center; margin:8px 0;">
              S<sub>g</sub> = 100 × [ ln(1 + N<sub>g</sub>) ] / [ ln(1 + N<sub>max</sub>) ]
            </div>
            <div style="font-size:12px; color:#334155; line-height:1.55; margin-top:6px;">
              • <b>S<sub>g</sub></b>: İlgili terapötik sınıfın risk puanı (0–100).<br>
              • <b>N<sub>g</sub></b>: İlgili sınıfta bulunan farklı yeşil reçeteli ilaç sayısı.<br>
              • <b>N<sub>max</sub></b>: İlaç bulunan sınıflar arasındaki en yüksek ilaç sayısı (<b>N<sub>max</sub> = 259</b>, <i>Psychiatry</i> sınıfına aittir, ln(1+259) ≈ 5.5607).<br>
              • <b>ln</b>: Doğal logaritma.<br>
              <span style="color:#047857; font-weight:600; font-size:11.5px;">* Sınıflardaki ilaç sayıları birbirinden farklı olduğu için logaritmik normalizasyon kullanılır; bu yöntem en fazla ilaca sahip sınıfın diğer sınıflar üzerindeki oransal etkisini dengeler.</span>
            </div>
          </div>

          <!-- Kutu B: Çoklu Sınıf Ortalama Formülü -->
          <div style="background:#f0fdf4; border:1.5px solid #86efac; border-radius:12px; padding:16px;">
            <div style="font-size:11px; font-weight:800; color:#047857; text-transform:uppercase; letter-spacing:0.4px; margin-bottom:6px;">
              4. Bir İlacın R₆ Puanının Hesaplanması (Çoklu Sınıf Ortalaması):
            </div>
            <div style="font-family:'DM Mono', monospace, Consolas; font-size:17px; font-weight:900; color:#065f46; background:#ffffff; padding:10px 14px; border-radius:8px; border:1px solid #a7f3d0; text-align:center; margin:8px 0;">
              R₆ = [ ∑<sub>g=1</sub><sup>k</sup> S<sub>g</sub> ] / k
            </div>
            <div style="font-size:12px; color:#334155; line-height:1.55; margin-top:6px;">
              • <b>R₆</b>: İlacın nihai terapötik grup risk puanı (0–100).<br>
              • <b>S<sub>g</sub></b>: İlacın dahil olduğu her terapötik sınıfın risk puanı.<br>
              • <b>k</b>: İlacın dahil olduğu toplam terapötik sınıf sayısı (Veri setimizde k = 1, 2 veya 3).<br>
              <span style="color:#047857; font-weight:600; font-size:11.5px;">* Bir ilaç birden fazla terapötik sınıfa aitse, eşleştiği tüm sınıfların puanlarının aritmetik ortalaması tam eşit ağırlıkla hesaplanır.</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 2. BÖLÜM: 6 TERAPÖTİK SINIF RESMİ RİSK PUANLAMA TABLOSU -->
      <div style="background:#ffffff; border-radius:14px; border:1.5px solid #a7f3d0; padding:22px; margin-bottom:22px; box-shadow:0 4px 14px rgba(5, 150, 105, 0.05);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:17px; font-family:Outfit; color:#064e3b; display:flex; align-items:center; gap:8px;">
              <span>📋</span> 3. Sınıflara Göre Hesaplanmış Resmi Puanlar Tablosu
            </h3>
            <p style="margin:0; font-size:12.5px; color:#64748b; line-height:1.5;">
              Logaritmik normalizasyon formülüne göre belirlenen terapötik sınıf risk puanları ve yeşil reçeteli ilaç sayıları:
            </p>
          </div>
          <span class="badge" style="background:#ecfdf5; color:#059669; border:1px solid #a7f3d0; font-weight:800; font-size:11.5px; padding:4px 10px;">
            Resmi Logaritmik Skala (N_max = 259)
          </span>
        </div>

        <div style="overflow-x:auto;">
          <table class="r6-class-table">
            <thead>
              <tr>
                <th style="text-align:left;">Terapötik Sınıf (Therapeutic Class)</th>
                <th style="text-align:left;">Klinik Alan / Açıklama (TR)</th>
                <th style="text-align:center;">İlaç Sayısı (N<sub>g</sub>)</th>
                <th style="text-align:center;">ln(1 + N<sub>g</sub>)</th>
                <th style="text-align:center;">Sınıf Risk Puanı (S<sub>g</sub>)</th>
                <th style="text-align:center;">Risk Düzeyi</th>
                <th style="text-align:center;">Filtrele</th>
              </tr>
            </thead>
            <tbody>
              ${Object.keys(THERAPEUTIC_CLASS_SCORES).map(key => {
                const item = THERAPEUTIC_CLASS_SCORES[key];
                const count = stats.classCounts[key] || item.ng;
                const lnVal = Math.log(1 + item.ng).toFixed(4);
                return `
                  <tr style="background:${r6DrugFilterState.classFilter === key ? '#ecfdf5' : 'transparent'};">
                    <td style="font-weight:800; font-size:13.5px; color:#0f172a;">
                      <span class="r6-class-chip" style="background:${item.badgeBg}; color:${item.badgeColor}; border:1px solid ${item.border};">
                        ${esc(item.name)}
                      </span>
                    </td>
                    <td style="font-size:12.5px; color:#334155; font-weight:600;">
                      ${esc(item.nameTr)}
                      <div style="font-size:11px; color:#64748b; font-weight:400; margin-top:2px;">${item.desc}</div>
                    </td>
                    <td style="text-align:center; font-weight:800; font-size:14px; color:#0f172a;">
                      ${count} ilaç
                    </td>
                    <td style="text-align:center; font-family:monospace; font-size:12px; color:#64748b;">
                      ${lnVal}
                    </td>
                    <td style="text-align:center;">
                      <span style="font-size:16px; font-weight:900; color:${item.color}; font-family:Outfit;">
                        ${item.sg.toFixed(1)}
                      </span>
                      <span style="font-size:11px; color:#64748b;">/100</span>
                    </td>
                    <td style="text-align:center;">
                      <span class="badge" style="background:${item.badgeBg}; color:${item.badgeColor}; border:1px solid ${item.border}; font-weight:800;">
                        ${item.sg >= 85 ? 'Kritik' : item.sg >= 70 ? 'Çok Yüksek' : item.sg >= 50 ? 'Yüksek' : 'Düşük'}
                      </span>
                    </td>
                    <td style="text-align:center;">
                      <button type="button" class="button secondary" style="font-size:10.5px; padding:3px 9px; font-weight:700;" onclick="handleR6ClassFilter('${key}')">
                        İlaçları Gör (${count})
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div style="margin-top:14px; padding:10px 14px; background:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; font-size:12px; color:#475569; line-height:1.5;">
          ℹ️ <i>Veri setinde yeşil reçeteli ilaç bulunmadığı için sıfır görünen diğer terapötik sınıflar (Cardiovascular, Dermatology vb.) hesaplamaya dahil edilmemiştir. Bu puanlar, veri setimizdeki terapötik grupların kıtlık yükünü karşılaştırır; tek başına gelecekte kıtlık yaşanma olasılığını göstermez.</i>
        </div>
      </div>

      <!-- 3. BÖLÜM: KOLEKTİF R6 ANALİZİ VE HIZLI AKTARIM KARTI -->
      <div style="background:linear-gradient(135deg, #ffffff 0%, #ecfdf5 100%); border:2px solid #059669; border-radius:14px; padding:20px 24px; margin-bottom:24px; box-shadow:0 4px 16px rgba(5,150,105,0.12);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">
          <div style="max-width:700px;">
            <div style="font-size:11px; font-weight:800; color:#059669; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
              📊 400 Yeşil Reçeteli İlaç Kapsamında Kolektif R₆ Analiz Sonucu:
            </div>
            <div style="font-size:19px; font-weight:800; color:#0f172a; margin-bottom:4px; font-family:Outfit;">
              Hesaplanan Kolektif R₆ Puanı: <span style="color:#059669; font-size:26px;">${stats.roundedAvg}</span> / 100
              <span class="badge" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; font-size:12px; margin-left:8px; vertical-align:middle;">
                Kritik Risk Düzeyi
              </span>
            </div>
            <p style="font-size:12.5px; color:#475569; margin:0; line-height:1.55;">
              Bu değer, 400 yeşil reçeteli ilacın dahil olduğu terapötik sınıfların risk puanları (Psychiatry: 100.0, Analgesia: 78.5, Neurology: 77.5, Pediatric: 68.3, Anesthesia: 55.1, Oncology: 12.6) üzerinden hesaplanan ağırlıklı ortalamadır.
              Yeşil reçeteli ilaçların %64.8'i kıtlık yükünün en yüksek olduğu <b>Psychiatry</b> sınıfında kümelendiği için veri setinin genel terapötik risk seviyesi <b>89.3</b> olarak hesaplanmıştır.
            </p>
          </div>

          <div>
            <button type="button" class="button" style="font-size:13px; padding:12px 24px; font-weight:800; background:linear-gradient(135deg, #10b981 0%, #059669 100%); border:0; box-shadow:0 4px 14px rgba(5, 150, 105, 0.35); display:inline-flex; align-items:center; gap:8px;" onclick="applyCollectiveR6ToCriterion()">
              🎯 400 İlacın Verilerinden R₆ Puanını (${stats.roundedAvg}) Ata
            </button>
          </div>
        </div>
      </div>

      <!-- 4. BÖLÜM: 400 İLAÇ BAZINDA BİREYSEL R6 RİSK ATAMA TABLOSU -->
      <div style="background:#ffffff; border-radius:14px; border:1.5px solid #cbd5e1; padding:22px; margin-bottom:24px; box-shadow:0 4px 14px rgba(0,0,0,0.04);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:16px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:17px; font-family:Outfit; color:#0f172a; display:flex; align-items:center; gap:8px;">
              <span>🔍</span> 400 Yeşil Reçeteli İlaç Bazında Terapötik Sınıf Eşleşmeleri & Bireysel R₆ Puanları
            </h3>
            <p style="margin:0; font-size:12.5px; color:#64748b; line-height:1.5;">
              Aşağıda 400 ilacın her birine eşleştiği terapötik sınıfların ortalaması alınarak (<code style="background:#f1f5f9; padding:2px 6px; border-radius:4px;">R₆ = ∑ S_g / k</code>) atanmış resmi R₆ risk puanı gösterilmektedir. Dilediğiniz ilacın puanını tek tıkla ana denklemdeki R₆ puanı olarak atayabilirsiniz.
            </p>
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <input type="text" placeholder="İlaç adı, etken madde veya kategori ara..." value="${esc(r6DrugFilterState.query)}" style="padding:8px 14px; font-size:12.5px; border-radius:8px; border:1.5px solid #cbd5e1; width:280px;" oninput="handleR6DrugSearch(this.value)">
          </div>
        </div>

        <!-- Terapötik Sınıf Filtre Butonları -->
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:14px;">
          <button type="button" class="r6-filter-btn ${r6DrugFilterState.classFilter === 'all' ? 'active' : ''}" onclick="handleR6ClassFilter('all')">
            Tümü (400)
          </button>
          <button type="button" class="r6-filter-btn ${r6DrugFilterState.classFilter === 'Psychiatry' ? 'active' : ''}" style="${r6DrugFilterState.classFilter === 'Psychiatry' ? '' : 'color:#6d28d9; border-color:#c4b5fd;'}" onclick="handleR6ClassFilter('Psychiatry')">
            🟣 Psychiatry (259)
          </button>
          <button type="button" class="r6-filter-btn ${r6DrugFilterState.classFilter === 'Analgesia/Addiction' ? 'active' : ''}" style="${r6DrugFilterState.classFilter === 'Analgesia/Addiction' ? '' : 'color:#ea580c; border-color:#fed7aa;'}" onclick="handleR6ClassFilter('Analgesia/Addiction')">
            🟠 Analgesia/Addiction (96)
          </button>
          <button type="button" class="r6-filter-btn ${r6DrugFilterState.classFilter === 'Neurology' ? 'active' : ''}" style="${r6DrugFilterState.classFilter === 'Neurology' ? '' : 'color:#0284c7; border-color:#bae6fd;'}" onclick="handleR6ClassFilter('Neurology')">
            🔵 Neurology (91)
          </button>
          <button type="button" class="r6-filter-btn ${r6DrugFilterState.classFilter === 'Pediatric' ? 'active' : ''}" style="${r6DrugFilterState.classFilter === 'Pediatric' ? '' : 'color:#db2777; border-color:#fbcfe8;'}" onclick="handleR6ClassFilter('Pediatric')">
            🌸 Pediatric (59)
          </button>
          <button type="button" class="r6-filter-btn ${r6DrugFilterState.classFilter === 'Anesthesia' ? 'active' : ''}" style="${r6DrugFilterState.classFilter === 'Anesthesia' ? '' : 'color:#059669; border-color:#a7f3d0;'}" onclick="handleR6ClassFilter('Anesthesia')">
            🟢 Anesthesia (28)
          </button>
          <button type="button" class="r6-filter-btn ${r6DrugFilterState.classFilter === 'Oncology' ? 'active' : ''}" style="${r6DrugFilterState.classFilter === 'Oncology' ? '' : 'color:#dc2626; border-color:#fca5a5;'}" onclick="handleR6ClassFilter('Oncology')">
            🔴 Oncology (1)
          </button>
          <button type="button" class="r6-filter-btn ${r6DrugFilterState.classFilter === 'multi' ? 'active' : ''}" style="${r6DrugFilterState.classFilter === 'multi' ? '' : 'color:#4338ca; border-color:#c7d2fe;'}" onclick="handleR6ClassFilter('multi')">
            ⚡ Çoklu Sınıf (k ≥ 2) (94)
          </button>
        </div>

        <!-- İlaç Tablosu -->
        <div class="data-table" style="overflow-x:auto;">
          <table style="width:100%; border-collapse:collapse; font-size:12.5px;">
            <thead>
              <tr style="background:#f1f5f9; border-bottom:2px solid #cbd5e1;">
                <th style="width:40px; text-align:center; padding:10px 8px;">#</th>
                <th style="min-width:230px; padding:10px 12px; text-align:left;">İlaç / Sunum Formu</th>
                <th style="min-width:170px; padding:10px 12px; text-align:left;">Etkin Madde (FDA)</th>
                <th style="min-width:240px; padding:10px 12px; text-align:left;">Eşleşen Terapötik Sınıflar & Puanlar (S<sub>g</sub>)</th>
                <th style="width:80px; padding:10px 12px; text-align:center;">Sınıf (k)</th>
                <th style="min-width:120px; padding:10px 12px; text-align:center;">Hesaplanan R₆ Puanı</th>
                <th style="min-width:120px; padding:10px 12px; text-align:center;">Risk Düzeyi</th>
                <th style="min-width:150px; padding:10px 12px; text-align:center;">Kriter Puanı Atama</th>
              </tr>
            </thead>
            <tbody>
              ${r6PaginatedDrugs.length === 0 ? `
                <tr>
                  <td colspan="8" style="text-align:center; padding:30px; color:#64748b;">
                    Arama kriterine uygun yeşil reçeteli ilaç bulunamadı.
                  </td>
                </tr>
              ` : r6PaginatedDrugs.map((item, idx) => {
                const seq = r6StartIdx + idx + 1;
                const r = item.record;
                const isSelected = riskCriteriaSelectedDrugId && String(riskCriteriaSelectedDrugId) === String(r.id);
                return `
                  <tr style="border-bottom:1px solid #f1f5f9; ${isSelected ? 'background:#ecfdf5;' : ''}">
                    <td style="text-align:center; font-weight:700; color:#64748b; padding:10px 8px;">${seq}</td>
                    <td style="padding:10px 12px;">
                      <div style="font-weight:700; color:#0f172a; font-size:13px;">${esc(r.generic_name || r.brand_name || '—')}</div>
                      <div style="font-size:11.5px; color:#64748b; margin-top:2px;">${esc(r.presentation || '—')}</div>
                    </td>
                    <td style="padding:10px 12px;">
                      <span style="font-weight:600; color:#0369a1;">${esc(r.active_ingredient || r.molecule_name || '—')}</span>
                    </td>
                    <td style="padding:10px 12px;">
                      <div style="display:flex; flex-wrap:wrap; gap:5px;">
                        ${item.classes.map(cls => `
                          <span class="r6-class-chip" style="background:${cls.badgeBg}; color:${cls.badgeColor}; border:1px solid ${cls.border};" title="${esc(cls.nameTr)}">
                            <span>${esc(cls.name)}</span>
                            <span style="font-weight:900; background:rgba(255,255,255,0.7); padding:1px 5px; border-radius:4px; margin-left:3px;">${cls.sg.toFixed(1)}</span>
                          </span>
                        `).join('')}
                      </div>
                    </td>
                    <td style="text-align:center; padding:10px 12px;">
                      <span class="badge" style="background:#f1f5f9; color:#334155; border:1px solid #cbd5e1; font-weight:800;">
                        k = ${item.k}
                      </span>
                    </td>
                    <td style="text-align:center; padding:10px 12px;">
                      <span style="font-size:16px; font-weight:900; color:${item.color}; font-family:Outfit;">
                        ${item.r6Score.toFixed(1)}
                      </span>
                      <span style="font-size:11px; color:#64748b;">/100</span>
                    </td>
                    <td style="text-align:center; padding:10px 12px;">
                      <span class="badge" style="background:${item.bg}; color:${item.color}; border:1px solid ${item.border}; font-weight:800;">
                        ${item.level}
                      </span>
                    </td>
                    <td style="text-align:center; padding:10px 12px;">
                      <button type="button" class="dsrds-apply-btn" style="font-size:11px; padding:5px 12px; background:${isSelected ? '#047857' : '#059669'}; border-color:#047857;" onclick="applySingleDrugR6ToCriterion('${esc(r.id)}')">
                        ${isSelected ? '✓ R₆ Atandı' : `🎯 Bu Puanı (${item.r6Score.toFixed(1)}) Ata`}
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <!-- Pagination Controls -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:14px;">
          <div style="font-size:12px; color:var(--muted); font-weight:600;">
            Filtrelenen <b>${r6TotalFiltered}</b> yeşil reçeteli ilaçtan <b>${r6StartIdx + 1} - ${r6EndIdx}</b> arası listeleniyor.
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button type="button" class="button secondary" style="font-size:11px; padding:5px 12px; font-weight:700;" onclick="handleR6DrugPage(${r6DrugFilterState.page - 1})" ${r6DrugFilterState.page <= 1 ? 'disabled' : ''}>
              ← Önceki
            </button>
            <span style="font-size:12px; font-weight:700; padding:0 8px; color:var(--ink);">
              ${r6DrugFilterState.page} / ${r6TotalPages}
            </span>
            <button type="button" class="button secondary" style="font-size:11px; padding:5px 12px; font-weight:700;" onclick="handleR6DrugPage(${r6DrugFilterState.page + 1})" ${r6DrugFilterState.page >= r6TotalPages ? 'disabled' : ''}>
              Sonraki →
            </button>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 5: KRİTER İÇİ ALT GÖSTERGE SİSTEMİ (OPSİYONEL / GENİŞLETİLEBİLİR) -->
      <div class="dsrds-boxed-formula" style="margin-bottom: 22px; border-color:#a7f3d0;">
        <div style="font-size:11px; font-weight:800; color:#059669; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
          Kriter İçi Matematiksel Alt Gösterge Denklem Sistemi:
        </div>
        <div style="font-family:'DM Mono', monospace, Consolas; font-size:16px; font-weight:800; color:#065f46; margin:8px 0; background:#ecfdf5; padding:12px 16px; border-radius:8px; border:1px solid #a7f3d0;">
          R₆ = [ ∑<sub>j=1</sub><sup>n₆</sup> ( a₆<sub>j</sub> × S₆<sub>j</sub> ) ] / [ ∑<sub>j=1</sub><sup>n₆</sup> a₆<sub>j</sub> ]
        </div>
        <div style="font-size:12px; color:#475569; line-height:1.6; margin-top:8px;">
          • <b>R₆</b>: İlişkili terapötik gruptaki kıtlıklar kriterinin nihai risk puanı (0–100).<br>
          • <b>n₆</b>: Kriterdeki alt gösterge sayısı (Şu an: <b>${c.subCriteria.length}</b>).<br>
          • <b>a₆<sub>j</sub></b>: Alt göstergenin kriter içindeki ağırlık yüzdesi.<br>
          • <b>S₆<sub>j</sub></b>: Alt göstergenin 0–100 arasındaki risk puanı.<br>
        </div>
      </div>

      <div class="crit-action-bar" style="margin-bottom: 20px;">
        <button type="button" class="button" style="font-size:12px; padding:9px 18px; font-weight:700; background:#059669; border-color:#047857;" onclick="addSubCriterion(6)">
          ➕ Yeni Alt Gösterge Ekle (S₆<sub>j</sub>)
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; font-weight:700;" onclick="distributeSubWeightsEqually(6)">
          ⚖ Alt Ağırlıkları Eşit Dağıt
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#ecfdf5; color:#065f46; border-color:#a7f3d0; font-weight:700;" onclick="applySubScoreToMainCriterion(6)">
          ✓ Alt Göstergelerden Hesaplananı Aktar
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#fff1f2; color:#be123c; border-color:#fecdd3; margin-left:auto; font-weight:700;" onclick="clearSubCriteriaOfCriterion(6)">
          🗑 Temizle
        </button>
      </div>

      ${c.subCriteria.length === 0 ? `
        <div style="padding: 24px; text-align:center; background:rgba(255,255,255,0.7); border:1.5px dashed #a7f3d0; border-radius:12px;">
          <p style="color:#64748b; font-size:13px; margin:0;">
            İsteğe bağlı ek alt göstergeler (örn: Terapötik İkame Hızı, Tedavi Protokolü Hassasiyeti) tanımlamak isterseniz yukarıdaki <b>"➕ Yeni Alt Gösterge Ekle"</b> butonunu kullanabilirsiniz.
          </p>
        </div>
      ` : `
        <div class="data-table" style="background:#ffffff; border-radius:12px; border:1.5px solid #a7f3d0; overflow:hidden;">
          <table class="sub-crit-table">
            <thead>
              <tr style="background: #ecfdf5;">
                <th style="width:50px; text-align:center;">j</th>
                <th style="min-width:280px;">Alt Gösterge Tanımı</th>
                <th style="width:150px; text-align:center;">Alt Ağırlık (a₆<sub>j</sub>, %)</th>
                <th style="width:150px; text-align:center;">Risk Puanı (S₆<sub>j</sub>, 0-100)</th>
                <th style="width:140px; text-align:center;">Ağırlıklı Katkı</th>
                <th style="width:70px; text-align:center;">Sil</th>
              </tr>
            </thead>
            <tbody>
              ${c.subCriteria.map((sub, idx) => {
                const contrib = ((Number(sub.weight) || 0) * (Number(sub.score) || 0) / 100).toFixed(2);
                return `
                  <tr>
                    <td style="text-align:center; font-weight:700; color:var(--muted);">${idx + 1}</td>
                    <td>
                      <input type="text" value="${esc(sub.name)}" placeholder="Alt gösterge adını girin..." onchange="updateSubCriterionName(6, ${sub.id}, this.value)" oninput="updateSubCriterionName(6, ${sub.id}, this.value)">
                    </td>
                    <td>
                      <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                        <input type="number" min="0" max="100" value="${sub.weight}" style="text-align:center; font-weight:700;" onchange="updateSubCriterionWeight(6, ${sub.id}, this.value)">
                        <span style="font-size:11px; font-weight:700; color:var(--muted)">%</span>
                      </div>
                    </td>
                    <td>
                      <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                        <input type="number" min="0" max="100" value="${sub.score}" style="text-align:center; font-weight:700;" onchange="updateSubCriterionScore(6, ${sub.id}, this.value)">
                        <span style="font-size:11px; font-weight:700; color:var(--muted)">/100</span>
                      </div>
                    </td>
                    <td style="text-align:center; font-weight:700; color:#059669;">
                      +${contrib}
                    </td>
                    <td style="text-align:center;">
                      <button type="button" title="Sil" style="border:0; background:none; cursor:pointer; font-size:16px; color:#ef4444;" onclick="removeSubCriterion(6, ${sub.id})">
                        🗑
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `}
    </section>
  `;
}

function renderCriterion7DetailPage(c) {
  const stats = getR7DistributionStats();
  const allDrugs = getV2Green400Records();

  let filteredR7Drugs = allDrugs.map(r => {
    const res = calculateDrugR7Score(r);
    return {
      record: r,
      r7Score: res.score,
      sF: res.sF,
      sFLabel: res.sFLabel,
      isMissingSf: res.isMissingSf,
      sD: res.sD,
      sDLabel: res.sDLabel,
      isMissingSd: res.isMissingSd,
      sU: res.sU,
      sULabel: res.sULabel,
      isMissingSu: res.isMissingSu,
      isMissing: res.isMissing,
      isXR: res.isXR,
      isSpecialForm: res.isSpecialForm,
      isInjection: res.isInjection,
      isMcg: res.isMcg,
      isPF: res.isPF,
      hasMgMl: res.hasMgMl,
      isParenteral: res.isParenteral,
      isRectalMucosal: res.isRectalMucosal,
      level: res.level,
      tierKey: res.tierKey,
      color: res.color,
      bg: res.bg,
      border: res.border,
      badgeBg: res.badgeBg,
      badgeColor: res.badgeColor
    };
  });

  if (r7DrugFilterState.query) {
    const q = r7DrugFilterState.query.toLowerCase().trim();
    filteredR7Drugs = filteredR7Drugs.filter(item => {
      const r = item.record;
      const gn = (r.generic_name || '').toLowerCase();
      const bn = (r.brand_name || '').toLowerCase();
      const mf = (r.manufacturer || r.vendor || '').toLowerCase();
      const pr = (r.presentation || '').toLowerCase();
      const df = (r.dosage_form || '').toLowerCase();
      return gn.includes(q) || bn.includes(q) || mf.includes(q) || pr.includes(q) || df.includes(q);
    });
  }

  if (r7DrugFilterState.tierFilter !== 'all') {
    if (r7DrugFilterState.tierFilter === 'xr') {
      filteredR7Drugs = filteredR7Drugs.filter(item => item.isXR);
    } else if (r7DrugFilterState.tierFilter === 'sterile') {
      filteredR7Drugs = filteredR7Drugs.filter(item => item.isInjection);
    } else if (r7DrugFilterState.tierFilter === 'mcg') {
      filteredR7Drugs = filteredR7Drugs.filter(item => item.isMcg);
    } else if (r7DrugFilterState.tierFilter === 'pf') {
      filteredR7Drugs = filteredR7Drugs.filter(item => item.isPF);
    } else if (r7DrugFilterState.tierFilter === 'special') {
      filteredR7Drugs = filteredR7Drugs.filter(item => item.isSpecialForm);
    } else if (r7DrugFilterState.tierFilter === 'missing') {
      filteredR7Drugs = filteredR7Drugs.filter(item => item.isMissing);
    } else {
      filteredR7Drugs = filteredR7Drugs.filter(item => item.tierKey === r7DrugFilterState.tierFilter);
    }
  }

  const r7TotalFiltered = filteredR7Drugs.length;
  const r7PageSize = r7DrugFilterState.pageSize || 15;
  const r7TotalPages = Math.max(1, Math.ceil(r7TotalFiltered / r7PageSize));
  if (r7DrugFilterState.page > r7TotalPages) r7DrugFilterState.page = r7TotalPages;
  const r7StartIdx = (r7DrugFilterState.page - 1) * r7PageSize;
  const r7EndIdx = Math.min(r7StartIdx + r7PageSize, r7TotalFiltered);
  const r7PaginatedDrugs = filteredR7Drugs.slice(r7StartIdx, r7EndIdx);

  const subWeightSum = c.subCriteria.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
  const subScore = c.subCriteria.length > 0
    ? (subWeightSum > 0
        ? c.subCriteria.reduce((sum, s) => sum + ((Number(s.weight) || 0) * (Number(s.score) || 0)), 0) / subWeightSum
        : c.subCriteria.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / c.subCriteria.length)
    : 0;

  page.innerHTML = `
    <div style="margin-bottom: 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
      <button type="button" class="button secondary" style="font-size:12.5px; padding:10px 20px; display:inline-flex; align-items:center; gap:8px; font-weight:700; border:1.5px solid #c7d2fe;" onclick="leaveCriterion()">
        ← 8 Kriter Butonuna & Ana Ekrana Geri Dön
      </button>
      <div style="display:flex; align-items:center; gap:8px;">
        <span class="badge" style="background:#eef2ff; color:#4f46e5; border:1.5px solid #a5b4fc; font-weight:800; font-size:12px; padding:6px 14px;">
          🔄 R₇ Kriter Analiz & Alt Ağırlık Sistemi
        </span>
      </div>
    </div>

    <section class="glass panel" style="border-left: 6px solid #4f46e5; border-color:#a5b4fc; padding: 26px; margin-bottom: 22px; background: linear-gradient(180deg, rgba(255,255,255,0.95) 0%, #eef2ff 100%);">
      <!-- Kriter Başlık Bandı -->
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px; margin-bottom: 22px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <div class="dsrds-crit-badge" style="width:56px; height:56px; font-size:22px; background:linear-gradient(135deg, #6366f1 0%, #4f46e5 100%); box-shadow:0 4px 14px rgba(79, 70, 229, 0.35);">
            R₇
          </div>
          <div>
            <h1 style="margin:0; font-size:22px; font-family:Outfit; color:#0f172a; display:flex; align-items:center; gap:8px;">
              <span>🔄</span> Ürün Özellikleri ve İkame Edilebilirlik
            </h1>
            <p style="color:#64748b; font-size:13px; margin:3px 0 0; font-style:italic;">
              Product characteristics and substitutability · Değişken Kodu: <b style="color:#4f46e5;">R7</b> · Ana Denklem Ağırlığı: <b style="color:#4f46e5;">%7 (0.07)</b>
            </p>
          </div>
        </div>

        <!-- Ağırlık ve Katsayı Ayar Kutusu -->
        <div style="display:flex; gap:12px; align-items:center; background:#ffffff; padding:10px 18px; border-radius:12px; border:1.5px solid #a5b4fc; box-shadow:0 4px 12px rgba(79,70,229,0.08);">
          <div>
            <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">Kriter Ağırlığı (w₇):</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" value="${c.weight}" style="width:65px; height:32px; font-weight:800; text-align:center; border:1px solid #cbd5e1; border-radius:6px;" onchange="updateMainCriterionWeight(7, this.value)">
              <span style="font-weight:700; color:var(--muted); font-size:12px;">% (${(c.weight/100).toFixed(2)})</span>
            </div>
          </div>
          <div style="border-left:1px solid #cbd5e1; padding-left:12px;">
            <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">R₇ Risk Puanı:</small>
            <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
              <input type="number" min="0" max="100" value="${c.score}" id="r7MainScoreInput" style="width:65px; height:32px; font-weight:800; text-align:center; border:2px solid #4f46e5; border-radius:6px; color:#4f46e5;" onchange="updateMainCriterionScore(7, this.value)">
              <span style="font-weight:700; color:var(--muted); font-size:12px;">/100</span>
            </div>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 1: METODOLOJİ, 3 ALT BİLEŞEN VE GEREKÇELİ PUANLAMA MODELİ -->
      <div style="background:#ffffff; border-radius:14px; border:1.5px solid #a5b4fc; padding:22px; margin-bottom:22px; box-shadow:0 4px 14px rgba(79, 70, 229, 0.05);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:17px; font-family:Outfit; color:#3730a3; display:flex; align-items:center; gap:8px;">
              <span>📋</span> 1. Metodoloji, 3 Alt Bileşen ve Gerekçeli Puanlama Modeli
            </h3>
            <p style="margin:0; font-size:12.5px; color:#64748b; line-height:1.5;">
              <b>R₇</b> kriteri, bir ilacın dozaj formunu (%50), doz/konsantrasyon hassasiyetini (%30) ve uygulama yolunu (%20) değerlendirir. <b>Temel Puanlama İlkesi:</b> Bir formun, dozun veya yolun tek başına yüksek risk yarattığı varsayılmaz. Yüksek puan yalnızca alternatif klinik ikameyi gerçekten zorlaştıran teknik ve farmakolojik kurallarla gerekçelendirilir; veri yetersizse uydurulmaz, <b>⚠️ Eksik Veri</b> olarak işaretlenir.
            </p>
          </div>
          <span class="badge" style="background:#eef2ff; color:#4f46e5; border:1px solid #a5b4fc; font-weight:800; font-size:11.5px; padding:4px 10px;">
            3 Alt Göstergeli İkame Modeli
          </span>
        </div>

        <!-- 3 Alt Kriter Tablosu -->
        <div class="data-table" style="margin-bottom:16px; overflow-x:auto;">
          <table class="r5-tier-table">
            <thead>
              <tr>
                <th style="min-width:240px; text-align:left;">Alt Bileşen Tanımı</th>
                <th style="width:100px; text-align:center;">Değişken</th>
                <th style="width:120px; text-align:center;">İç Ağırlık</th>
                <th style="min-width:300px; text-align:left;">Ölçülen Gösterge & Gerekçeli İkame Kuralı</th>
                <th style="width:130px; text-align:center;">Risk Puan Aralığı</th>
                <th style="width:130px; text-align:center;">400 İlaç Ortalaması</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="font-weight:700; color:#0f172a;">1. Dozaj Formu İkame Riski</td>
                <td style="text-align:center; font-family:'DM Mono', monospace; font-weight:800; color:#4f46e5;">S_F</td>
                <td style="text-align:center; font-weight:800; color:#4f46e5;">%50 (0.50)</td>
                <td style="font-size:12.5px; color:#334155;">
                  Uzatılmış/Modifiye salım (XR/ER) (90 Puan), Nadir/Özel form (Süpozituvar/Film) (85 Puan), Steril Enjeksiyon (60 Puan), Standart Oral IR Tablet/Kapsül (25 Puan), Eksik Veri (0 Puan)
                </td>
                <td style="text-align:center; font-weight:700; color:#0f172a;">25 – 90</td>
                <td style="text-align:center; font-weight:800; color:#4f46e5;">${stats.avgF} / 100</td>
              </tr>
              <tr>
                <td style="font-weight:700; color:#0f172a;">2. Doz ve Konsantrasyon Özgüllüğü</td>
                <td style="text-align:center; font-family:'DM Mono', monospace; font-weight:800; color:#4f46e5;">S_D</td>
                <td style="text-align:center; font-weight:800; color:#4f46e5;">%30 (0.30)</td>
                <td style="font-size:12.5px; color:#334155;">
                  Mikrogram (mcg) dar terapötik indeks (95 Puan), Koruyucusuz (PF) steril form (90 Puan), Belirli mg/mL infüzyon konsantrasyonu (65 Puan), Standart sabit miligram oral doz (25 Puan), Eksik Veri (0 Puan)
                </td>
                <td style="text-align:center; font-weight:700; color:#0f172a;">25 – 95</td>
                <td style="text-align:center; font-weight:800; color:#4f46e5;">${stats.avgD} / 100</td>
              </tr>
              <tr>
                <td style="font-weight:700; color:#0f172a;">3. Uygulama Yolunun Özgüllüğü</td>
                <td style="text-align:center; font-family:'DM Mono', monospace; font-weight:800; color:#4f46e5;">S_U</td>
                <td style="text-align:center; font-weight:800; color:#4f46e5;">%20 (0.20)</td>
                <td style="font-size:12.5px; color:#334155;">
                  Parenteral / İntravenöz / İntramüsküler acil alternatifsiz yol (90 Puan), Rektal/Transmükozal klinik şart (80 Puan), Oral ağız yolu rutin ikame (25 Puan), Eksik Veri (0 Puan)
                </td>
                <td style="text-align:center; font-weight:700; color:#0f172a;">25 – 90</td>
                <td style="text-align:center; font-weight:800; color:#4f46e5;">${stats.avgU} / 100</td>
              </tr>
              <tr style="background:#eef2ff; font-weight:800;">
                <td style="color:#3730a3;">TOPLAM AĞIRLIKLI R₇ MODELİ</td>
                <td style="text-align:center; color:#3730a3;">∑</td>
                <td style="text-align:center; color:#3730a3;">%100 (1.00)</td>
                <td colspan="2" style="font-family:'DM Mono', monospace; font-size:12.5px; color:#3730a3;">
                  R₇ = 0.50 S_F + 0.30 S_D + 0.20 S_U
                </td>
                <td style="text-align:center; font-size:14px; color:#3730a3;">
                  ${stats.avgR7} / 100
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 3 Gerekçeli Kural Kutusu -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:14px;">
          <div style="background:#f8fafc; padding:14px 18px; border-radius:10px; border:1.5px solid #cbd5e1;">
            <div style="font-size:11px; font-weight:800; color:#475569; text-transform:uppercase;">1. S_F — Dozaj Formu (%50):</div>
            <div style="font-size:14px; font-weight:800; color:#0f172a; margin:6px 0; font-family:'DM Mono', monospace;">
              XR/ER: 90 · Nadir: 85 · Steril: 60 · IR: 25
            </div>
            <div style="font-size:12px; color:#475569; line-height:1.45;">
              • Uzatılmış salım formu bölünemez, ani salımla ikame toksisiteye (dose dumping) yol açar. Standart oral tabletler piyasada en kolay ikame edilir.
            </div>
          </div>

          <div style="background:#eff6ff; padding:14px 18px; border-radius:10px; border:1.5px solid #bfdbfe;">
            <div style="font-size:11px; font-weight:800; color:#1d4ed8; text-transform:uppercase;">2. S_D — Doz / Konsantrasyon (%30):</div>
            <div style="font-size:14px; font-weight:800; color:#1e40af; margin:6px 0; font-family:'DM Mono', monospace;">
              mcg: 95 · PF: 90 · mg/mL: 65 · Sabit: 25
            </div>
            <div style="font-size:12px; color:#1e40af; line-height:1.45;">
              • Mikrogram düzeyindeki dar terapötik aralık ve koruyucusuz (PF) steril formlar hayati risk taşır; standart miligram tabletler kolayca bölünebilir.
            </div>
          </div>

          <div style="background:#fdf4ff; padding:14px 18px; border-radius:10px; border:1.5px solid #f0abfc;">
            <div style="font-size:11px; font-weight:800; color:#86198f; text-transform:uppercase;">3. S_U — Uygulama Yolu (%20):</div>
            <div style="font-size:14px; font-weight:800; color:#701a75; margin:6px 0; font-family:'DM Mono', monospace;">
              Parenteral: 90 · Rektal: 80 · Oral: 25
            </div>
            <div style="font-size:12px; color:#701a75; line-height:1.45;">
              • Yoğun bakım ve acilde intravenöz yol alternatifsizdir; oral yola çevrilemez. Oral yol ayaktan tedavide en tolere edilebilir ve ikame edilebilir yoldur.
            </div>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 2: 400 YEŞİL REÇETELİ İLAÇ İSTATİSTİK ÖZETİ & KOLEKTİF PUAN -->
      <div style="background:#ffffff; border-radius:14px; border:1.5px solid #a5b4fc; padding:22px; margin-bottom:22px; box-shadow:0 4px 14px rgba(79, 70, 229, 0.05);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:16px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:17px; font-family:Outfit; color:#3730a3; display:flex; align-items:center; gap:8px;">
              <span>📊</span> 2. Alt Bileşenler & Dağılım İstatistikleri (400 Yeşil Reçeteli İlaç)
            </h3>
            <p style="margin:0; font-size:12.5px; color:#64748b;">
              Türkiye yeşil reçete listesindeki 400 ilacın form, doz ve uygulama yolu bazlı ikame riski analizi.
            </p>
          </div>
          <button type="button" class="button" style="background:#4f46e5; border-color:#3730a3; font-size:12.5px; padding:10px 20px; font-weight:700; box-shadow:0 2px 10px rgba(79,70,229,0.3); display:inline-flex; align-items:center; gap:8px;" onclick="applyCollectiveR7ToCriterion()">
            <span>🎯</span> 400 İlacın Kolektif İkame Risk Puanını (${stats.avgR7}) ve Alt Göstergeleri Ata
          </button>
        </div>

        <!-- 5 Metrik Kartı -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:12px; margin-bottom:18px;">
          <div style="background:#f8fafc; padding:12px 14px; border-radius:10px; border:1px solid #cbd5e1;">
            <div style="font-size:11px; font-weight:700; color:#475569; text-transform:uppercase;">Ortalama S_F (%50):</div>
            <div style="font-size:18px; font-weight:800; color:#0f172a; margin-top:2px;">${stats.avgF} / 100</div>
            <small style="font-size:11px; color:#64748b; display:block; margin-top:2px;">${stats.xrCount} İlaç XR/ER Formda</small>
          </div>

          <div style="background:#eff6ff; padding:12px 14px; border-radius:10px; border:1px solid #bfdbfe;">
            <div style="font-size:11px; font-weight:700; color:#1e40af; text-transform:uppercase;">Ortalama S_D (%30):</div>
            <div style="font-size:18px; font-weight:800; color:#1d4ed8; margin-top:2px;">${stats.avgD} / 100</div>
            <small style="font-size:11px; color:#2563eb; display:block; margin-top:2px;">${stats.mcgCount} Mcg + ${stats.pfCount} PF Form</small>
          </div>

          <div style="background:#fdf4ff; padding:12px 14px; border-radius:10px; border:1px solid #f0abfc;">
            <div style="font-size:11px; font-weight:700; color:#86198f; text-transform:uppercase;">Ortalama S_U (%20):</div>
            <div style="font-size:18px; font-weight:800; color:#701a75; margin-top:2px;">${stats.avgU} / 100</div>
            <small style="font-size:11px; color:#9333ea; display:block; margin-top:2px;">${stats.sterileCount} Parenteral / IV İlaç</small>
          </div>

          <div style="background:linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%); padding:12px 14px; border-radius:10px; border:1.5px solid #a5b4fc; box-shadow:0 2px 8px rgba(79,70,229,0.1);">
            <div style="font-size:11px; font-weight:800; color:#3730a3; text-transform:uppercase;">Kolektif Ağırlıklı R₇:</div>
            <div style="font-size:19px; font-weight:800; color:#1e1b4b; margin-top:2px;">${stats.avgR7} / 100</div>
            <small style="font-size:11px; font-weight:700; color:#4338ca; display:block; margin-top:2px;">Orta-Yüksek Risk Bandı</small>
          </div>

          <div style="background:#fffbeb; padding:12px 14px; border-radius:10px; border:1px solid #fde68a;">
            <div style="font-size:11px; font-weight:700; color:#b45309; text-transform:uppercase;">Eksik Veri Durumu:</div>
            <div style="font-size:18px; font-weight:800; color:#92400e; margin-top:2px;">${stats.missingCount} İlaç</div>
            <small style="font-size:11px; color:#b45309; display:block; margin-top:2px;">
              ${stats.missingCount > 0 ? '⚠️ Eksik veri tespit edildi' : '🟢 400 İlacın Tümü Tanımlı'}
            </small>
          </div>
        </div>

        <!-- Risk Kademe ve Filtre Çipleri -->
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
          <span style="font-size:12px; font-weight:700; color:#64748b; margin-right:4px;">Ürün Özelliği Filtreleri:</span>
          <button type="button" class="r2-filter-btn ${r7DrugFilterState.tierFilter === 'all' ? 'active' : ''}" onclick="handleR7TierFilter('all')">
            🌐 Tümü (${stats.total})
          </button>
          <button type="button" class="r2-filter-btn ${r7DrugFilterState.tierFilter === 'xr' ? 'active' : ''}" style="${r7DrugFilterState.tierFilter === 'xr' ? 'background:#fee2e2; border-color:#fca5a5; color:#991b1b;' : 'border-color:#fecaca; color:#b91c1c;'}" onclick="handleR7TierFilter('xr')">
            ⏱️ Uzatılmış Salımlı (XR/ER) (${stats.xrCount})
          </button>
          <button type="button" class="r2-filter-btn ${r7DrugFilterState.tierFilter === 'sterile' ? 'active' : ''}" style="${r7DrugFilterState.tierFilter === 'sterile' ? 'background:#e0f2fe; border-color:#bae6fd; color:#0369a1;' : 'border-color:#bfdbfe; color:#0284c7;'}" onclick="handleR7TierFilter('sterile')">
            💉 Steril Enjeksiyonluk (${stats.sterileCount})
          </button>
          <button type="button" class="r2-filter-btn ${r7DrugFilterState.tierFilter === 'mcg' ? 'active' : ''}" style="${r7DrugFilterState.tierFilter === 'mcg' ? 'background:#fef3c7; border-color:#fde68a; color:#92400e;' : 'border-color:#fed7aa; color:#b45309;'}" onclick="handleR7TierFilter('mcg')">
            🔬 Mikrogram / Dar İndeks (${stats.mcgCount})
          </button>
          <button type="button" class="r2-filter-btn ${r7DrugFilterState.tierFilter === 'pf' ? 'active' : ''}" style="${r7DrugFilterState.tierFilter === 'pf' ? 'background:#faf5ff; border-color:#e9d5ff; color:#6b21a8;' : 'border-color:#e9d5ff; color:#7e22ce;'}" onclick="handleR7TierFilter('pf')">
            🛡️ Koruyucusuz (PF) (${stats.pfCount})
          </button>
          <button type="button" class="r2-filter-btn ${r7DrugFilterState.tierFilter === 'special' ? 'active' : ''}" style="${r7DrugFilterState.tierFilter === 'special' ? 'background:#fdf2f8; border-color:#fbcfe8; color:#9d174d;' : 'border-color:#fbcfe8; color:#be185d;'}" onclick="handleR7TierFilter('special')">
            💊 Rektal / Özel (${stats.specialCount})
          </button>
          ${stats.tiers.map(t => `
            <button type="button" class="r2-filter-btn ${r7DrugFilterState.tierFilter === t.key ? 'active' : ''}" onclick="handleR7TierFilter('${t.key}')">
              <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${t.color};"></span>
              ${t.label}: <b>${t.count}</b>
            </button>
          `).join('')}
        </div>
      </div>

      <!-- BÖLÜM 3: 400 İLAÇ BAZINDA 3 ALT GÖSTERGE VE NİHAİ R₇ TABLOSU -->
      <div style="background:#ffffff; border:1.5px solid #a5b4fc; border-radius:14px; padding:22px; margin-bottom:22px; box-shadow:0 4px 14px rgba(79,70,229,0.04);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:17px; font-family:Outfit; color:#3730a3; display:flex; align-items:center; gap:8px;">
              <span>📋</span> 400 Yeşil Reçeteli İlaç İçin Ürün Özellikleri ve Nihai R₇ Tablosu
            </h3>
            <p style="margin:0; font-size:12.5px; color:#64748b;">
              Her ilacın dozaj formu (S_F), doz ve konsantrasyonu (S_D) ile uygulama yolu (S_U) gerekçeli kurallarla puanlanmıştır.
            </p>
          </div>

          <div style="position:relative; width:260px;">
            <input type="text" value="${esc(r7DrugFilterState.query)}" placeholder="İlaç adı, üretici veya form ara..." style="width:100%; height:34px; padding:0 12px 0 30px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12px; outline:none; box-sizing:border-box;" oninput="handleR7DrugSearch(this.value)">
            <span style="position:absolute; left:9px; top:8px; font-size:13px; color:#94a3b8;">🔍</span>
          </div>
        </div>

        <div class="data-table" style="overflow-x:auto;">
          <table class="dsrds-crit-detail-table">
            <thead>
              <tr>
                <th style="width:40px; text-align:center;">#</th>
                <th style="min-width:200px;">İlaç / Etkin Madde & Marka (FDA)</th>
                <th style="min-width:220px;">Sunum, Dozaj Formu & Paket (FDA)</th>
                <th style="min-width:140px; text-align:center;">Dozaj Formu (S_F, %50)</th>
                <th style="min-width:150px; text-align:center;">Doz / Konsantrasyon (S_D, %30)</th>
                <th style="min-width:140px; text-align:center;">Uygulama Yolu (S_U, %20)</th>
                <th style="min-width:140px; text-align:center;">Nihai R₇ Skoru</th>
                <th style="width:120px; text-align:center;">İşlem</th>
              </tr>
            </thead>
            <tbody>
              ${r7PaginatedDrugs.length === 0 ? `
                <tr>
                  <td colspan="8" style="text-align:center; padding:30px; color:#94a3b8;">
                    Arama kriterlerine uygun yeşil reçeteli ilaç bulunamadı.
                  </td>
                </tr>
              ` : r7PaginatedDrugs.map((item, idx) => {
                const seq = r7StartIdx + idx + 1;
                const r = item.record;
                return `
                  <tr>
                    <td style="text-align:center; font-weight:700; color:#64748b;">${seq}</td>
                    <td>
                      <div style="font-weight:700; font-size:13px; color:#0f172a;">
                        ${esc(r.generic_name || r.brand_name)}
                      </div>
                      ${r.brand_name && r.generic_name !== r.brand_name ? `
                        <div style="font-size:11px; color:#64748b; font-style:italic;">
                          ${esc(r.brand_name)}
                        </div>
                      ` : ''}
                      <div style="font-size:10.5px; color:#94a3b8; margin-top:2px;">
                        ${esc(r.manufacturer || r.vendor || '—')}
                      </div>
                    </td>
                    <td>
                      <div style="font-size:12px; color:#334155; line-height:1.45;">
                        ${esc(r.presentation)}
                      </div>
                      <div style="margin-top:4px; display:flex; flex-wrap:wrap; gap:4px;">
                        <span class="badge" style="background:#f1f5f9; color:#475569; border:1px solid #e2e8f0; font-size:10px; padding:2px 6px;">
                          Form: <b>${esc(r.dosage_form || 'Standart')}</b>
                        </span>
                        ${item.isXR ? `<span class="badge" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; font-size:10px; padding:2px 6px; font-weight:800;">⏱️ XR/ER</span>` : ''}
                        ${item.isInjection ? `<span class="badge" style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; font-size:10px; padding:2px 6px; font-weight:800;">💉 Enjeksiyon</span>` : ''}
                        ${item.isMcg ? `<span class="badge" style="background:#fef3c7; color:#92400e; border:1px solid #fde68a; font-size:10px; padding:2px 6px; font-weight:800;">🔬 Mcg</span>` : ''}
                        ${item.isPF ? `<span class="badge" style="background:#faf5ff; color:#6b21a8; border:1px solid #e9d5ff; font-size:10px; padding:2px 6px; font-weight:800;">🛡️ PF</span>` : ''}
                      </div>
                    </td>
                    <td style="text-align:center;">
                      ${item.isMissingSf ? `
                        <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-weight:800; font-size:11px; padding:3px 8px;">
                          ⚠️ Eksik Veri
                        </span>
                      ` : `
                        <div style="font-size:13px; font-weight:800; color:${item.sF >= 85 ? '#dc2626' : (item.sF >= 60 ? '#ea580c' : '#16a34a')}; font-family:'DM Mono', monospace;">
                          ${item.sF} / 100
                        </div>
                        <small style="font-size:10px; color:#64748b; display:block; margin-top:2px;">
                          ${esc(item.sFLabel)}
                        </small>
                      `}
                    </td>
                    <td style="text-align:center;">
                      ${item.isMissingSd ? `
                        <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-weight:800; font-size:11px; padding:3px 8px;">
                          ⚠️ Eksik Veri
                        </span>
                      ` : `
                        <div style="font-size:13px; font-weight:800; color:${item.sD >= 90 ? '#dc2626' : (item.sD >= 65 ? '#ea580c' : '#16a34a')}; font-family:'DM Mono', monospace;">
                          ${item.sD} / 100
                        </div>
                        <small style="font-size:10px; color:#64748b; display:block; margin-top:2px;">
                          ${esc(item.sDLabel)}
                        </small>
                      `}
                    </td>
                    <td style="text-align:center;">
                      ${item.isMissingSu ? `
                        <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-weight:800; font-size:11px; padding:3px 8px;">
                          ⚠️ Eksik Veri
                        </span>
                      ` : `
                        <div style="font-size:13px; font-weight:800; color:${item.sU >= 80 ? '#dc2626' : '#16a34a'}; font-family:'DM Mono', monospace;">
                          ${item.sU} / 100
                        </div>
                        <small style="font-size:10px; color:#64748b; display:block; margin-top:2px;">
                          ${esc(item.sULabel)}
                        </small>
                      `}
                    </td>
                    <td style="text-align:center;">
                      <div style="display:inline-block; padding:4px 10px; border-radius:8px; background:${item.bg}; border:1.5px solid ${item.border};">
                        <div style="font-size:14px; font-weight:800; color:${item.color}; font-family:'DM Mono', monospace;">
                          ${item.r7Score}
                        </div>
                        <div style="font-size:9.5px; font-weight:800; color:${item.color}; margin-top:1px;">
                          ${item.level}
                        </div>
                      </div>
                    </td>
                    <td style="text-align:center;">
                      <button type="button" class="button" style="font-size:11px; padding:6px 12px; background:#4f46e5; border-color:#3730a3; white-space:nowrap; font-weight:700;" onclick="applySingleDrugR7ToCriterion('${item.record.id}')" title="Bu ilacın S_F, S_D, S_U değerlerini Criterion 7'ye aktar">
                        🎯 R₇'ye Ata
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <!-- Sayfalama Kontrolleri -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:16px; padding-top:12px; border-top:1px solid #e2e8f0;">
          <div style="font-size:12px; color:#64748b;">
            Toplam <b>${r7TotalFiltered}</b> ilaçtan <b>${r7TotalFiltered === 0 ? 0 : r7StartIdx + 1}–${r7EndIdx}</b> arası gösteriliyor.
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button type="button" class="button secondary" style="font-size:11.5px; padding:5px 12px;" ${r7DrugFilterState.page <= 1 ? 'disabled' : ''} onclick="handleR7DrugPage(${r7DrugFilterState.page - 1})">
              ← Önceki
            </button>
            <span style="font-size:12px; font-weight:700; color:#3730a3; padding:0 8px;">
              Sayfa ${r7DrugFilterState.page} / ${r7TotalPages}
            </span>
            <button type="button" class="button secondary" style="font-size:11.5px; padding:5px 12px;" ${r7DrugFilterState.page >= r7TotalPages ? 'disabled' : ''} onclick="handleR7DrugPage(${r7DrugFilterState.page + 1})">
              Sonraki →
            </button>
          </div>
        </div>
      </div>

      <!-- BÖLÜM 4: KRİTER İÇİ ALT GÖSTERGE SİSTEMİ -->
      <div class="dsrds-boxed-formula" style="margin-bottom: 22px; border-color:#a5b4fc;">
        <div style="font-size:11px; font-weight:800; color:#4f46e5; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
          Kriter İçi Matematiksel Alt Gösterge Denklem Sistemi:
        </div>
        <div style="font-family:'DM Mono', monospace, Consolas; font-size:16px; font-weight:800; color:#3730a3; margin:8px 0; background:#eef2ff; padding:12px 16px; border-radius:8px; border:1px solid #a5b4fc;">
          R₇ = [ ∑<sub>j=1</sub><sup>n₇</sup> ( a₇<sub>j</sub> × S₇<sub>j</sub> ) ] / [ ∑<sub>j=1</sub><sup>n₇</sup> a₇<sub>j</sub> ] = 0.50 S_F + 0.30 S_D + 0.20 S_U
        </div>
        <div style="font-size:12px; color:#475569; line-height:1.6; margin-top:8px;">
          • <b>R₇</b>: Ürün özellikleri ve ikame edilebilirlik kriterinin nihai risk puanı (0–100).<br>
          • <b>a₇₁ (Dozaj formu ikame riski S_F)</b>: %50 ağırlık · Uzatılmış salım (XR/ER), steril enjeksiyon veya standart oral ikame güçlüğü.<br>
          • <b>a₇₂ (Doz ve konsantrasyon özgüllüğü S_D)</b>: %30 ağırlık · Mikrogram hassas dozaj, koruyucusuz (PF) sterilite ve mg/mL oranı.<br>
          • <b>a₇₃ (Uygulama yolunun özgüllüğü S_U)</b>: %20 ağırlık · Parenteral/IV acil alternatifsizlik, rektal veya rutin oral uygulama yolu.<br>
        </div>
      </div>

      <div class="crit-action-bar" style="margin-bottom: 20px;">
        <button type="button" class="button" style="font-size:12px; padding:9px 18px; font-weight:700; background:#4f46e5; border-color:#3730a3;" onclick="addSubCriterion(7)">
          ➕ Yeni Alt Gösterge Ekle (S₇<sub>j</sub>)
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; font-weight:700;" onclick="distributeSubWeightsEqually(7)">
          ⚖ Alt Ağırlıkları Eşit Dağıt
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#eef2ff; color:#3730a3; border-color:#a5b4fc; font-weight:700;" onclick="applySubScoreToMainCriterion(7)">
          ✓ Alt Göstergelerden Hesaplananı Aktar
        </button>
        <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#eef2ff; color:#3730a3; border-color:#a5b4fc; margin-left:auto; font-weight:700;" onclick="clearSubCriteriaOfCriterion(7)">
          🗑 Temizle
        </button>
      </div>

      <div class="data-table" style="background:#ffffff; border-radius:12px; border:1.5px solid #a5b4fc; overflow:hidden;">
        <table class="sub-crit-table">
          <thead>
            <tr style="background: #eef2ff;">
              <th style="width:50px; text-align:center;">j</th>
              <th style="min-width:280px;">Alt Gösterge Tanımı</th>
              <th style="width:140px; text-align:center;">Veri Durumu</th>
              <th style="width:150px; text-align:center;">Alt Ağırlık (a₇<sub>j</sub>, %)</th>
              <th style="width:150px; text-align:center;">Risk Puanı (S₇<sub>j</sub>, 0-100)</th>
              <th style="width:140px; text-align:center;">Ağırlıklı Katkı</th>
              <th style="width:70px; text-align:center;">Sil</th>
            </tr>
          </thead>
          <tbody>
            ${c.subCriteria.map((sub, idx) => {
              const contrib = ((Number(sub.weight) || 0) * (Number(sub.score) || 0) / 100).toFixed(2);
              return `
                <tr>
                  <td style="text-align:center; font-weight:700; color:var(--muted);">${idx + 1}</td>
                  <td>
                    <input type="text" value="${esc(sub.name)}" placeholder="Alt gösterge adını girin..." onchange="updateSubCriterionName(7, ${sub.id}, this.value)" oninput="updateSubCriterionName(7, ${sub.id}, this.value)">
                  </td>
                  <td style="text-align:center;">
                    ${sub.dataStatus === 'insufficient' ? `
                      <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-weight:800; font-size:10.5px; padding:2px 7px;" title="Veri eksikliği uyarısı">⚠️ Eksik Veri</span>
                    ` : `
                      <span class="badge" style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-weight:800; font-size:10.5px; padding:2px 7px;">🟢 Mevcut</span>
                    `}
                  </td>
                  <td style="text-align:center;">
                    <div style="display:inline-flex; align-items:center; gap:4px;">
                      <input type="number" min="0" max="100" value="${sub.weight}" style="width:65px; height:32px; font-weight:700; text-align:center; border:1px solid #cbd5e1; border-radius:6px;" onchange="updateSubCriterionWeight(7, ${sub.id}, this.value)">
                      <span style="font-weight:700; color:var(--muted); font-size:12px;">%</span>
                    </div>
                  </td>
                  <td style="text-align:center;">
                    <div style="display:inline-flex; align-items:center; gap:4px;">
                      <input type="number" min="0" max="100" value="${sub.score}" style="width:65px; height:32px; font-weight:800; text-align:center; border:1.5px solid #a5b4fc; border-radius:6px; color:#4f46e5;" onchange="updateSubCriterionScore(7, ${sub.id}, this.value)">
                      <span style="font-weight:700; color:var(--muted); font-size:12px;">/100</span>
                    </div>
                  </td>
                  <td style="text-align:center; font-family:'DM Mono', monospace; font-weight:800; color:#4f46e5;">
                    +${contrib}
                  </td>
                  <td style="text-align:center;">
                    <button type="button" title="Sil" style="border:0; background:none; cursor:pointer; font-size:16px; color:#ef4444;" onclick="removeSubCriterion(7, ${sub.id})">
                      🗑
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
          <tfoot>
            <tr style="background: #eef2ff; font-weight:800;">
              <td></td>
              <td style="color:#3730a3;">Alt Ağırlıklı Ortalama Risk Skoru (R₇)</td>
              <td></td>
              <td style="text-align:center; color:${subWeightSum === 100 ? '#16a34a' : '#d97706'}; font-size:13px;">
                ${subWeightSum}% ${subWeightSum === 100 ? '✓' : '⚠️'}
              </td>
              <td style="text-align:center; font-size:15px; color:#4f46e5;">
                ${subScore.toFixed(2)} / 100
              </td>
              <td style="text-align:center; color:#4f46e5; font-family:'DM Mono', monospace;">
                ${subScore.toFixed(2)}
              </td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  `;
}

function renderCriterion8DetailPage(c) {
  const stats = getR8DistributionStats();
  const allDrugs = getV2Green400Records();

  let filteredR8Drugs = allDrugs.map(r => {
    const res = calculateDrugR8Score(r);
    return {
      record: r,
      r8Score: res.score,
      sF: res.sF,
      sFLabel: res.sFLabel,
      isMissingSf: res.isMissingSf,
      sR: res.sR,
      sRLabel: res.sRLabel,
      isMissingSr: res.isMissingSr,
      sB: res.sB,
      sBLabel: res.sBLabel,
      isMissingSb: res.isMissingSb,
      hasDataReliabilityWarning: res.hasDataReliabilityWarning,
      reliabilityWarningText: res.reliabilityWarningText,
      isFinancialExit: res.isFinancialExit,
      isRegulatoryDelay: res.isRegulatoryDelay,
      isImport: res.isImport,
      isHybrid: res.isHybrid,
      isLocal: res.isLocal,
      level: res.level,
      tierKey: res.tierKey,
      color: res.color,
      bg: res.bg,
      border: res.border,
      badgeBg: res.badgeBg,
      badgeColor: res.badgeColor
    };
  });

  if (r8DrugFilterState.query) {
    const q = r8DrugFilterState.query.toLowerCase().trim();
    filteredR8Drugs = filteredR8Drugs.filter(item => {
      const r = item.record;
      const gn = (r.generic_name || '').toLowerCase();
      const bn = (r.brand_name || '').toLowerCase();
      const mf = (r.manufacturer || r.vendor || '').toLowerCase();
      const pr = (r.presentation || '').toLowerCase();
      const sr = (r.shortage_reason || r.reasonText || '').toLowerCase();
      const st = (r.shortage_status || '').toLowerCase();
      return gn.includes(q) || bn.includes(q) || mf.includes(q) || pr.includes(q) || sr.includes(q) || st.includes(q);
    });
  }

  if (r8DrugFilterState.tierFilter !== 'all') {
    if (r8DrugFilterState.tierFilter === 'exit') {
      filteredR8Drugs = filteredR8Drugs.filter(item => item.isFinancialExit);
    } else if (r8DrugFilterState.tierFilter === 'reg') {
      filteredR8Drugs = filteredR8Drugs.filter(item => item.isRegulatoryDelay);
    } else if (r8DrugFilterState.tierFilter === 'warning') {
      filteredR8Drugs = filteredR8Drugs.filter(item => item.hasDataReliabilityWarning);
    } else if (r8DrugFilterState.tierFilter === 'import') {
      filteredR8Drugs = filteredR8Drugs.filter(item => item.isImport);
    } else if (r8DrugFilterState.tierFilter === 'hybrid') {
      filteredR8Drugs = filteredR8Drugs.filter(item => item.isHybrid);
    } else {
      filteredR8Drugs = filteredR8Drugs.filter(item => item.tierKey === r8DrugFilterState.tierFilter);
    }
  }

  const totalFiltered = filteredR8Drugs.length;
  const pageSize = r8DrugFilterState.pageSize || 15;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  if (r8DrugFilterState.page > totalPages) r8DrugFilterState.page = totalPages;
  const startIdx = (r8DrugFilterState.page - 1) * pageSize;
  const pageItems = filteredR8Drugs.slice(startIdx, startIdx + pageSize);

  const subWeightSum = c.subCriteria.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
  const subScore = c.subCriteria.length > 0
    ? (subWeightSum > 0
        ? c.subCriteria.reduce((sum, s) => sum + ((Number(s.weight) || 0) * (Number(s.score) || 0)), 0) / subWeightSum
        : c.subCriteria.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / c.subCriteria.length)
    : 0;

  const page = document.querySelector('#page') || document.body;

  page.innerHTML = `
    <!-- Geri Dön Butonu -->
    <div style="margin-bottom: 18px;">
      <button type="button" class="button secondary" style="font-size:12.5px; padding:10px 20px; display:inline-flex; align-items:center; gap:8px; font-weight:700; border:1.5px solid #fcd34d; background:#fffbeb; color:#92400e;" onclick="leaveCriterion()">
        ← 8 Kriter Butonuna & Ana Ekrana Geri Dön
      </button>
    </div>

    <!-- Kriter Başlık Bandı (Amber Theme) -->
    <section class="glass panel" style="border-left: 6px solid #d97706; border-color:#fcd34d; padding: 24px; margin-bottom: 22px; background: linear-gradient(180deg, rgba(255,255,255,0.98) 0%, #fffbeb 100%); box-shadow: 0 4px 18px rgba(217, 119, 6, 0.08);">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px;">
        <div>
          <div style="display:flex; align-items:center; gap:14px;">
            <div class="dsrds-crit-badge" style="width:54px; height:54px; font-size:22px; background:linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color:#fff; box-shadow:0 4px 14px rgba(217, 119, 6, 0.4); display:flex; align-items:center; justify-content:center; border-radius:12px; font-weight:800;">
              ${c.symbol}
            </div>
            <div>
              <h1 style="margin:0; font-size:22px; font-family:Outfit; color:#0f2942; display:flex; align-items:center; gap:8px;">
                <span>${c.icon}</span> ${esc(c.name)}
              </h1>
              <p style="color:#5a7590; font-size:13px; margin:3px 0 0; font-style:italic;">
                ${esc(c.nameEn)} · Değişken Kodu: <b style="color:#d97706;">${c.code}</b>
              </p>
            </div>
          </div>
          <div style="margin-top:12px; display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <span class="badge" style="background:#fef3c7; color:#92400e; border:1px solid #fcd34d; font-size:11.5px; font-weight:700; padding:4px 10px;">
              Ana Model Ağırlığı: <b>%${c.weight}</b> (w₈ = ${c.weightDec})
            </span>
            <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-size:11.5px; font-weight:700; padding:4px 10px;">
              3 Alt Gösterge: <b>S_F (%35), S_R (%25), S_B (%40)</b>
            </span>
            <span class="badge" style="background:#ecfdf5; color:#065f46; border:1px solid #a7f3d0; font-size:11.5px; font-weight:700; padding:4px 10px;">
              Kapsam: <b>400 Yeşil Reçeteli İlaç</b>
            </span>
          </div>
        </div>

        <div style="text-align:right; display:flex; flex-direction:column; align-items:flex-end; gap:6px;">
          <div style="font-size:11px; text-transform:uppercase; font-weight:800; color:#92400e; letter-spacing:0.5px;">Mevcut Kriter Risk Puanı (R₈)</div>
          <div style="display:flex; align-items:center; gap:8px;">
            <input type="number" min="0" max="100" step="0.1" value="${c.score}" style="font-size:24px; font-weight:900; width:100px; text-align:center; padding:6px 8px; border-radius:10px; border:2px solid #fcd34d; color:#92400e; background:#fff;" onchange="updateMainCriterionScore(8, this.value)">
            <span style="font-size:16px; font-weight:800; color:#94a3b8;">/ 100</span>
          </div>
          ${(() => {
            const t = getCriteriaRiskTier(c.score);
            return `<span class="badge" style="background:${t.bg}; color:${t.color}; border:1.5px solid ${t.border}; font-weight:800; font-size:11px; padding:3px 10px;">${t.label}</span>`;
          })()}
        </div>
      </div>
    </section>

    <!-- 1. BÖLÜM: METODOLOJİ, 3 ALT BİLEŞEN VE BİLGİ GÜVENİLİRLİĞİ İLKESİ -->
    <section class="glass panel" style="padding: 22px; margin-bottom: 22px; border-radius:14px; border:1.5px solid #fcd34d; background:#ffffff;">
      <h3 style="margin:0 0 12px; font-size:16.5px; font-family:Outfit; color:#92400e; display:flex; align-items:center; gap:8px;">
        <span>📐</span> 1. Metodoloji, 3 Alt Bileşen ve Gerekçeli Puanlama Matrisi
      </h3>
      <p style="font-size:13px; color:#475569; line-height:1.6; margin:0 0 14px;">
        <b>R₈ (Finansal, Düzenleyici ve Bilgi Akışı Riskleri)</b> kriteri; üreticinin ekonomik sürdürülebilirliğini, kamu geri ödeme sabit kur baskısını, psikotropik/narkotik yeşil reçete ilaçlarına özgü uluslararası kotaları (INCB/TİTCK) ve kriz bildirimlerindeki bilgi şeffaflığını ölçer. 
        Kullanıcı tarafından belirlenen 3 alt bileşen ve iç ağırlıklar şu şekildedir:
      </p>

      <!-- KRİTİK METODOLOJİK AYRIM UYARISI -->
      <div style="background:#fffbeb; border-left:5px solid #d97706; padding:14px 16px; border-radius:8px; margin-bottom:18px; border-top:1px solid #fde68a; border-right:1px solid #fde68a; border-bottom:1px solid #fde68a;">
        <div style="font-weight:800; color:#92400e; font-size:13px; display:flex; align-items:center; gap:6px; margin-bottom:4px;">
          <span>⚠️</span> Önemli Metodolojik İlke: Bilgi Akışı ve Veri Güvenilirliği Ayrımı
        </div>
        <div style="font-size:12.5px; color:#78350f; line-height:1.55;">
          Verinin eksik veya muğlak olması, <b>tek başına ilacın bulunamayacağı veya tedarik krizinin kaçınılmaz olduğu anlamına gelmez</b>; karar verici için bilgi belirsizliğini artırır. 
          Bu nedenle bilgi kalitesi düştüğünde (örneğin kriz nedeni veri tabanında muğlak olarak <i>"Other / Unknown"</i> bildirildiğinde), doğrudan yapay olarak kıtlık riski puanı tavan yaptırılmaz; 
          sistemde ayrı bir <b>"⚠️ Düşük Bilgi Güvenilirliği / Veri Belirsizliği Uyarısı"</b> tetiklenir ve karar verici ek teyit almaya yönlendirilir.
        </div>
      </div>

      <!-- 3 Alt Bileşen Puanlama Kuralları Matrisi Tablosu -->
      <div style="overflow-x:auto;">
        <table class="dsrds-drug-table" style="width:100%; border-collapse:collapse; font-size:12.5px;">
          <thead>
            <tr style="background:#fef3c7; color:#92400e;">
              <th style="padding:10px 12px; text-align:left; border:1px solid #fde68a;">Alt Gösterge</th>
              <th style="padding:10px 12px; text-align:center; border:1px solid #fde68a; width:80px;">Ağırlık</th>
              <th style="padding:10px 12px; text-align:center; border:1px solid #fde68a; width:70px;">Puan</th>
              <th style="padding:10px 12px; text-align:left; border:1px solid #fde68a;">Gerekçeli Değerlendirme Kuralı & Göstergeler</th>
              <th style="padding:10px 12px; text-align:center; border:1px solid #fde68a; width:110px;">400 İlaç Dağılımı</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td rowspan="3" style="font-weight:800; color:#0f2942; border:1px solid #fde68a; vertical-align:top; padding:10px 12px; background:#fffdf5;">
                <span style="color:#d97706;">S_F</span><br>Finansal Riskler
              </td>
              <td rowspan="3" style="text-align:center; font-weight:800; border:1px solid #fde68a; color:#d97706; vertical-align:top; padding:10px 12px;">%35</td>
              <td style="text-align:center; font-weight:800; color:#dc2626; border:1px solid #fde68a;">95</td>
              <td style="border:1px solid #fde68a; padding:8px 12px;">
                <b>Ticarî / Ekonomik Üretim Terki (Discontinuation / Çekilme):</b> Üretici maliyet enflasyonu veya kârsızlık nedeniyle ürünü piyasadan çekmiş ya da üretimi durdurmuş.
              </td>
              <td style="text-align:center; font-weight:800; border:1px solid #fde68a; color:#dc2626;">28 İlaç</td>
            </tr>
            <tr>
              <td style="text-align:center; font-weight:800; color:#ea580c; border:1px solid #fde68a;">75</td>
              <td style="border:1px solid #fde68a; padding:8px 12px;">
                <b>%100 Dışa Bağımlı İthal İlaçlar (Döviz Kuru Baskısı):</b> SGK sabit kamu euro kuru ile reel serbest piyasa kuru makası nedeniyle ithalatçı firmanın maliyet zararı ve tedarik kısıtı riski.
              </td>
              <td style="text-align:center; font-weight:800; border:1px solid #fde68a; color:#ea580c;">283 İlaç</td>
            </tr>
            <tr>
              <td style="text-align:center; font-weight:800; color:#0284c7; border:1px solid #fde68a;">60 / 25</td>
              <td style="border:1px solid #fde68a; padding:8px 12px;">
                <b>Karma / Yerli İmalat (Düşük-Orta Kur Riski):</b> Kısmi ithalat/imalat (60 puan) veya tamamen yerli üretim (25 puan) kanalları sayesinde finansal sürdürülebilirliği yüksek olan ürünler.
              </td>
              <td style="text-align:center; font-weight:800; border:1px solid #fde68a; color:#0284c7;">89 İlaç</td>
            </tr>

            <tr style="border-top:2px solid #fcd34d;">
              <td rowspan="3" style="font-weight:800; color:#0f2942; border:1px solid #fde68a; vertical-align:top; padding:10px 12px; background:#fffdf5;">
                <span style="color:#d97706;">S_R</span><br>Düzenleyici Riskler
              </td>
              <td rowspan="3" style="text-align:center; font-weight:800; border:1px solid #fde68a; color:#d97706; vertical-align:top; padding:10px 12px;">%25</td>
              <td style="text-align:center; font-weight:800; color:#dc2626; border:1px solid #fde68a;">95</td>
              <td style="border:1px solid #fde68a; padding:8px 12px;">
                <b>Aktif Ruhsat / Mevzuat Onay Gecikmesi (Regulatory Delay):</b> Kriz bildirim gerekçesinde doğrudan ruhsat yenileme, mevzuat değişikliği veya onay gecikmesi belirtilmiş.
              </td>
              <td style="text-align:center; font-weight:800; border:1px solid #fde68a; color:#dc2626;">6 İlaç</td>
            </tr>
            <tr>
              <td style="text-align:center; font-weight:800; color:#ea580c; border:1px solid #fde68a;">65</td>
              <td style="border:1px solid #fde68a; padding:8px 12px;">
                <b>Uluslararası Yeşil Reçete Kota Rejimi:</b> INCB (Uluslararası Narkotik Kontrol Kurulu) ve TİTCK psikotrop/narkotik yıllık ithalat kota tahsisleri ve sıkı izin bürokrasisi.
              </td>
              <td style="text-align:center; font-weight:800; border:1px solid #fde68a; color:#ea580c;">283 İlaç</td>
            </tr>
            <tr>
              <td style="text-align:center; font-weight:800; color:#0284c7; border:1px solid #fde68a;">50 / 30</td>
              <td style="border:1px solid #fde68a; padding:8px 12px;">
                <b>Karma / Yerli Ruhsat Rejimi:</b> Karma ithal/imal izinleri (50 puan) veya rutin ulusal kota tahsisi ve denetimi altındaki yerli ruhsatlar (30 puan).
              </td>
              <td style="text-align:center; font-weight:800; border:1px solid #fde68a; color:#0284c7;">111 İlaç</td>
            </tr>

            <tr style="border-top:2px solid #fcd34d;">
              <td rowspan="2" style="font-weight:800; color:#0f2942; border:1px solid #fde68a; vertical-align:top; padding:10px 12px; background:#fffdf5;">
                <span style="color:#d97706;">S_B</span><br>Bilgi Akışı & Güvenilirlik
              </td>
              <td rowspan="2" style="text-align:center; font-weight:800; border:1px solid #fde68a; color:#d97706; vertical-align:top; padding:10px 12px;">%40</td>
              <td style="text-align:center; font-weight:800; color:#16a34a; border:1px solid #fde68a;">25</td>
              <td style="border:1px solid #fde68a; padding:8px 12px;">
                <b>Şeffaf Bilgi Akışı & Doğrulanmış Kök Neden:</b> Doğrulanmış üretici iletişim kanalı (telefon/e-posta) ve net tanımlanmış kriz gerekçesi mevcut.
              </td>
              <td style="text-align:center; font-weight:800; border:1px solid #fde68a; color:#16a34a;">368 İlaç</td>
            </tr>
            <tr>
              <td style="text-align:center; font-weight:800; color:#b45309; border:1px solid #fde68a;">65</td>
              <td style="border:1px solid #fde68a; padding:8px 12px;">
                <b>Muğlak Kriz Bildirimi ("Other/Unknown") [⚠️ Veri Belirsizliği]:</b> Kriz nedeni muğlak olduğundan bilgi kalitesi düşüktür; <u>kıtlık riskini doğrudan tavan yaptırmaz, veri güvenilirliği uyarısı tetikler</u>.
              </td>
              <td style="text-align:center; font-weight:800; border:1px solid #fde68a; color:#b45309;">32 İlaç ⚠️</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 2. BÖLÜM: 400 YEŞİL REÇETELİ İLAÇ İSTATİSTİK ÖZETİ & KOLEKTİF PUAN -->
    <section class="glass panel" style="padding: 22px; margin-bottom: 22px; border-radius:14px; border:1.5px solid #fcd34d; background:#ffffff;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:16px;">
        <div>
          <h3 style="margin:0 0 4px; font-size:16.5px; font-family:Outfit; color:#92400e; display:flex; align-items:center; gap:8px;">
            <span>📊</span> 2. 400 Yeşil Reçeteli İlaç İstatistik Özeti & Kolektif R₈ Puanı
          </h3>
          <p style="margin:0; font-size:12.5px; color:#64748b;">
            400 yeşil reçeteli ilacın finansal sürdürülebilirlik, düzenleyici kota rejimleri ve bilgi güvenilirliği dağılımı:
          </p>
        </div>
        <button type="button" class="button" style="background:linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color:#ffffff; font-weight:800; padding:10px 20px; border-radius:8px; border:none; cursor:pointer; font-size:12.5px; box-shadow:0 4px 12px rgba(217, 119, 6, 0.3); display:inline-flex; align-items:center; gap:8px;" onclick="applyCollectiveR8ToCriterion()">
          <span>🎯</span> 400 İlacın Kolektif Risk Puanını (${stats.avgR8}) Kriter 8'e Ata
        </button>
      </div>

      <!-- 5 KPI Kartı -->
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:14px; margin-bottom:18px;">
        <div style="background:#fffbeb; border:1.5px solid #fde68a; border-radius:10px; padding:14px 16px;">
          <div style="font-size:11px; font-weight:700; color:#b45309; text-transform:uppercase;">Ort. Finansal Risk (S_F)</div>
          <div style="font-size:24px; font-weight:900; color:#92400e; margin:4px 0 2px;">${stats.avgF} <span style="font-size:13px; font-weight:600; color:#b45309;">/ 100</span></div>
          <div style="font-size:11px; color:#78350f;">Ağırlık: %35 · Kur & Maliyet Baskısı</div>
        </div>

        <div style="background:#fffbeb; border:1.5px solid #fde68a; border-radius:10px; padding:14px 16px;">
          <div style="font-size:11px; font-weight:700; color:#b45309; text-transform:uppercase;">Ort. Düzenleyici Risk (S_R)</div>
          <div style="font-size:24px; font-weight:900; color:#92400e; margin:4px 0 2px;">${stats.avgR} <span style="font-size:13px; font-weight:600; color:#b45309;">/ 100</span></div>
          <div style="font-size:11px; color:#78350f;">Ağırlık: %25 · INCB & Kota Rejimi</div>
        </div>

        <div style="background:#f0fdf4; border:1.5px solid #bbf7d0; border-radius:10px; padding:14px 16px;">
          <div style="font-size:11px; font-weight:700; color:#15803d; text-transform:uppercase;">Ort. Bilgi Akışı (S_B)</div>
          <div style="font-size:24px; font-weight:900; color:#166534; margin:4px 0 2px;">${stats.avgB} <span style="font-size:13px; font-weight:600; color:#15803d;">/ 100</span></div>
          <div style="font-size:11px; color:#14532d;">Ağırlık: %40 · %92 Doğrulanmış</div>
        </div>

        <div style="background:linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); border:2px solid #f59e0b; border-radius:10px; padding:14px 16px;">
          <div style="font-size:11px; font-weight:800; color:#78350f; text-transform:uppercase;">Kolektif Ağırlıklı R₈</div>
          <div style="font-size:26px; font-weight:900; color:#92400e; margin:4px 0 2px;">${stats.avgR8} <span style="font-size:14px; font-weight:700; color:#78350f;">/ 100</span></div>
          <div style="font-size:11.5px; font-weight:800; color:#b45309;">0.35S_F + 0.25S_R + 0.40S_B</div>
        </div>

        <div style="background:#fff7ed; border:1.5px solid #fed7aa; border-radius:10px; padding:14px 16px;">
          <div style="font-size:11px; font-weight:700; color:#c2410c; text-transform:uppercase;">Veri Güvenilirliği Uyarısı</div>
          <div style="font-size:24px; font-weight:900; color:#9a3412; margin:4px 0 2px;">${stats.warningCount} <span style="font-size:13px; font-weight:600; color:#c2410c;">İlaç (⚠️)</span></div>
          <div style="font-size:11px; color:#7c2d12;">Muğlak Kriz Nedeni ("Other")</div>
        </div>
      </div>

      <!-- Filtre Çipleri -->
      <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
        <span style="font-size:12px; font-weight:700; color:#64748b;">Hızlı Filtre:</span>
        <button type="button" class="button secondary" style="font-size:11px; padding:4px 10px; border-radius:20px; ${r8DrugFilterState.tierFilter === 'all' ? 'background:#d97706; color:#fff; border-color:#d97706;' : ''}" onclick="handleR8TierFilter('all')">
          Tümü (${stats.total})
        </button>
        <button type="button" class="button secondary" style="font-size:11px; padding:4px 10px; border-radius:20px; ${r8DrugFilterState.tierFilter === 'exit' ? 'background:#dc2626; color:#fff; border-color:#dc2626;' : 'border-color:#fca5a5; color:#991b1b; background:#fee2e2;'}" onclick="handleR8TierFilter('exit')">
          🚨 Ekonomik Çekilme (${stats.exitCount})
        </button>
        <button type="button" class="button secondary" style="font-size:11px; padding:4px 10px; border-radius:20px; ${r8DrugFilterState.tierFilter === 'reg' ? 'background:#ea580c; color:#fff; border-color:#ea580c;' : 'border-color:#fed7aa; color:#9a3412; background:#ffedd5;'}" onclick="handleR8TierFilter('reg')">
          ⚖️ Mevzuat Gecikmesi (${stats.regCount})
        </button>
        <button type="button" class="button secondary" style="font-size:11px; padding:4px 10px; border-radius:20px; ${r8DrugFilterState.tierFilter === 'warning' ? 'background:#b45309; color:#fff; border-color:#b45309;' : 'border-color:#fde68a; color:#78350f; background:#fffbeb;'}" onclick="handleR8TierFilter('warning')">
          ⚠️ Veri Güvenilirliği Uyarısı (${stats.warningCount})
        </button>
        ${stats.tiers.map(t => `
          <button type="button" class="button secondary" style="font-size:11px; padding:4px 10px; border-radius:20px; ${r8DrugFilterState.tierFilter === t.key ? `background:${t.color}; color:#fff; border-color:${t.color};` : `background:${t.bg}; color:${t.color}; border-color:${t.border};`}" onclick="handleR8TierFilter('${t.key}')">
            ${t.label.split(' ')[0]} (${t.count})
          </button>
        `).join('')}
      </div>
    </section>

    <!-- 3. BÖLÜM: 400 İLAÇ BAZINDA 3 ALT GÖSTERGE VE NİHAİ R8 TABLOSU -->
    <section class="glass panel" style="padding: 22px; margin-bottom: 22px; border-radius:14px; border:1.5px solid #fcd34d; background:#ffffff;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:16px;">
        <div>
          <h3 style="margin:0 0 4px; font-size:16.5px; font-family:Outfit; color:#92400e; display:flex; align-items:center; gap:8px;">
            <span>📋</span> 3. 400 Yeşil Reçeteli İlaç İçin Finansal & Düzenleyici Riskler Tablosu
          </h3>
          <p style="margin:0; font-size:12.5px; color:#64748b;">
            Listelenen: <b>${totalFiltered} / ${allDrugs.length} İlaç</b> · Sayfa: <b>${r8DrugFilterState.page} / ${totalPages}</b>
          </p>
        </div>

        <div style="display:flex; gap:10px; align-items:center;">
          <input type="text" placeholder="İlaç adı, üretici veya gerekçe ara..." value="${esc(r8DrugFilterState.query)}" style="padding:8px 14px; border-radius:8px; border:1.5px solid #fcd34d; font-size:12.5px; width:260px;" oninput="handleR8DrugSearch(this.value)">
        </div>
      </div>

      <div style="overflow-x:auto;">
        <table class="dsrds-drug-table" style="width:100%; border-collapse:collapse; font-size:12px;">
          <thead>
            <tr style="background:#fef3c7; color:#92400e;">
              <th style="padding:10px 8px; text-align:center; width:40px; border:1px solid #fde68a;">#</th>
              <th style="padding:10px 12px; text-align:left; min-width:200px; border:1px solid #fde68a;">İlaç / Etkin Madde & Marka</th>
              <th style="padding:10px 12px; text-align:left; min-width:180px; border:1px solid #fde68a;">Üretici Firma & Menşe Durumu</th>
              <th style="padding:10px 10px; text-align:center; min-width:150px; border:1px solid #fde68a;">Finansal Risk (S_F, %35)</th>
              <th style="padding:10px 10px; text-align:center; min-width:150px; border:1px solid #fde68a;">Düzenleyici Risk (S_R, %25)</th>
              <th style="padding:10px 10px; text-align:center; min-width:160px; border:1px solid #fde68a;">Bilgi Akışı (S_B, %40)</th>
              <th style="padding:10px 10px; text-align:center; min-width:120px; border:1px solid #fde68a;">Nihai R₈ Skoru</th>
              <th style="padding:10px 10px; text-align:center; width:130px; border:1px solid #fde68a;">İşlem</th>
            </tr>
          </thead>
          <tbody>
            ${pageItems.map((item, idx) => {
              const r = item.record;
              const seq = startIdx + idx + 1;
              const isSelected = riskCriteriaSelectedDrugId && String(riskCriteriaSelectedDrugId) === String(r.id);
              const drugName = r.generic_name || r.brand_name || 'İsimsiz İlaç';
              const orig = (r.greenData && r.greenData.origin || 'İTHAL').toUpperCase();
              return `
                <tr style="background:${isSelected ? '#fffbeb' : (idx % 2 === 0 ? '#ffffff' : '#fffdf5')}; border-bottom:1px solid #fef3c7;">
                  <td style="text-align:center; font-weight:700; color:#64748b; padding:10px 8px; border:1px solid #fde68a;">
                    ${seq}
                  </td>
                  <td style="padding:10px 12px; border:1px solid #fde68a;">
                    <div style="font-weight:800; color:#0f2942; font-size:13px;">${esc(drugName)}</div>
                    ${r.brand_name && r.brand_name !== r.generic_name ? `<div style="font-size:11px; color:#5a7590;">Marka: ${esc(r.brand_name)}</div>` : ''}
                    <div style="font-size:10.5px; color:#64748b; margin-top:2px;">
                      Durum: <b style="color:${r.shortage_status === 'Discontinued' ? '#dc2626' : '#d97706'};">${esc(r.shortage_status || 'Current')}</b>
                    </div>
                  </td>
                  <td style="padding:10px 12px; border:1px solid #fde68a;">
                    <div style="font-weight:700; color:#334155; font-size:12px;">${esc(r.manufacturer || r.vendor || 'Bilinmiyor')}</div>
                    <div style="margin-top:3px; display:inline-block;">
                      <span class="badge" style="background:${orig === 'İMAL' ? '#dcfce7' : (orig.includes('İMAL') ? '#e0f2fe' : '#ffedd5')}; color:${orig === 'İMAL' ? '#166534' : (orig.includes('İMAL') ? '#0369a1' : '#9a3412')}; border:1px solid ${orig === 'İMAL' ? '#86efac' : (orig.includes('İMAL') ? '#bae6fd' : '#fed7aa')}; font-size:10px; font-weight:800; padding:2px 6px;">
                        ${orig}
                      </span>
                    </div>
                  </td>
                  <td style="text-align:center; padding:10px 8px; border:1px solid #fde68a;">
                    <span style="font-size:14px; font-weight:900; color:${item.sF >= 80 ? '#dc2626' : (item.sF >= 60 ? '#ea580c' : '#16a34a')};">
                      ${item.sF}
                    </span>
                    <span style="font-size:11px; color:#94a3b8;">/100</span>
                    <div style="font-size:10px; color:#64748b; margin-top:2px; max-width:140px; margin-left:auto; margin-right:auto; line-height:1.25;">
                      ${item.isFinancialExit ? '<span style="color:#dc2626; font-weight:700;">🚨 Ekonomik Çekilme</span>' : item.isLocal ? '<span style="color:#16a34a; font-weight:700;">Yerli Üretim</span>' : '<span style="color:#ea580c; font-weight:700;">İthal Kur Riski</span>'}
                    </div>
                  </td>
                  <td style="text-align:center; padding:10px 8px; border:1px solid #fde68a;">
                    <span style="font-size:14px; font-weight:900; color:${item.sR >= 80 ? '#dc2626' : (item.sR >= 60 ? '#ea580c' : '#16a34a')};">
                      ${item.sR}
                    </span>
                    <span style="font-size:11px; color:#94a3b8;">/100</span>
                    <div style="font-size:10px; color:#64748b; margin-top:2px; max-width:140px; margin-left:auto; margin-right:auto; line-height:1.25;">
                      ${item.isRegulatoryDelay ? '<span style="color:#dc2626; font-weight:700;">🚨 Mevzuat Gecikmesi</span>' : '<span style="color:#ea580c; font-weight:700;">INCB/TİTCK Kota</span>'}
                    </div>
                  </td>
                  <td style="text-align:center; padding:10px 8px; border:1px solid #fde68a;">
                    <span style="font-size:14px; font-weight:900; color:${item.sB >= 60 ? '#b45309' : '#16a34a'};">
                      ${item.sB}
                    </span>
                    <span style="font-size:11px; color:#94a3b8;">/100</span>
                    <div style="margin-top:2px;">
                      ${item.hasDataReliabilityWarning ? `
                        <span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-size:9.5px; font-weight:800; padding:1px 5px;" title="${esc(item.reliabilityWarningText)}">
                          ⚠️ Veri Belirsizliği
                        </span>
                      ` : `
                        <span class="badge" style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-size:9.5px; font-weight:800; padding:1px 5px;">
                          ✓ Doğrulanmış
                        </span>
                      `}
                    </div>
                  </td>
                  <td style="text-align:center; padding:10px 8px; border:1px solid #fde68a;">
                    <span style="font-size:16px; font-weight:900; color:${item.color}; font-family:Outfit;">
                      ${item.r8Score}
                    </span>
                    <span style="font-size:11px; color:#94a3b8;">/100</span>
                    <div>
                      <span class="badge" style="background:${item.badgeBg}; color:${item.badgeColor}; border:1px solid ${item.border}; font-size:9.5px; font-weight:800; padding:1px 6px;">
                        ${item.level.split(' ')[0]}
                      </span>
                    </div>
                  </td>
                  <td style="text-align:center; padding:10px 8px; border:1px solid #fde68a;">
                    <button type="button" class="button secondary" style="font-size:11px; padding:5px 10px; font-weight:700; width:100%; border-color:#fcd34d; background:#fff; color:#92400e;" onclick="applySingleDrugR8ToCriterion('${r.id}')">
                      🎯 Kriter 8'e Aktar
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      <!-- Sayfalama -->
      ${totalPages > 1 ? `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:16px; flex-wrap:wrap; gap:10px;">
          <div style="font-size:12px; color:#64748b;">
            Toplam <b>${totalFiltered}</b> ilaçtan <b>${startIdx + 1}–${Math.min(startIdx + pageSize, totalFiltered)}</b> arası gösteriliyor.
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button type="button" class="button secondary" style="font-size:11.5px; padding:4px 10px;" ${r8DrugFilterState.page <= 1 ? 'disabled' : ''} onclick="handleR8DrugPage(${r8DrugFilterState.page - 1})">
              ‹ Önceki
            </button>
            <span style="font-size:12px; font-weight:700; color:#0f2942; padding:0 8px;">
              ${r8DrugFilterState.page} / ${totalPages}
            </span>
            <button type="button" class="button secondary" style="font-size:11.5px; padding:4px 10px;" ${r8DrugFilterState.page >= totalPages ? 'disabled' : ''} onclick="handleR8DrugPage(${r8DrugFilterState.page + 1})">
              Sonraki ›
            </button>
          </div>
        </div>
      ` : ''}
    </section>

    <!-- 4. BÖLÜM: KRİTER İÇİ ALT GÖSTERGE SİSTEMİ VE MATEMATİKSEL DENKLEM -->
    <section class="glass panel" style="padding: 22px; border-radius:14px; border:1.5px solid #fcd34d; background:#ffffff;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
        <div>
          <h3 style="margin:0 0 4px; font-size:16.5px; font-family:Outfit; color:#92400e; display:flex; align-items:center; gap:8px;">
            <span>🧮</span> 4. Kriter İçi Alt Gösterge Sistemi ve Matematiksel Denklem
          </h3>
          <p style="margin:0; font-size:12.5px; color:#64748b;">
            Kullanıcının belirlediği iç ağırlık modeliyle hesaplanan formül ve dinamik katsayı kontrolü:
          </p>
        </div>
        <div style="display:flex; gap:8px;">
          <button type="button" class="button secondary" style="font-size:11px; padding:6px 12px; font-weight:700; border-color:#fcd34d;" onclick="distributeSubWeightsEqually(8, true)">
            ⚖️ Alt Ağırlıkları Eşit Dağıt
          </button>
          <button type="button" class="button" style="font-size:11px; padding:6px 12px; font-weight:700; background:#d97706; color:#fff; border:none;" onclick="addSubCriterion(8)">
            + Alt Gösterge Ekle
          </button>
        </div>
      </div>

      <!-- LaTeX Formül Kutusu -->
      <div style="background:#fffbeb; border:1.5px solid #fde68a; border-radius:10px; padding:14px 18px; margin-bottom:16px; font-family:'DM Mono', monospace; font-size:13px; color:#78350f;">
        <div style="font-weight:800; margin-bottom:6px; color:#92400e;">Matematiksel Eşitlik:</div>
        <div style="font-size:14px; font-weight:700; color:#0f2942;">
          R₈ = 0.35 · S_F + 0.25 · S_R + 0.40 · S_B
        </div>
        <div style="font-size:11.5px; color:#64748b; margin-top:4px;">
          Burada: S_F = Finansal Riskler (%35), S_R = Düzenleyici Riskler (%25), S_B = Bilgi Akışı & Güvenilirlik (%40).
        </div>
      </div>

      <!-- Alt Göstergeler Tablosu -->
      <div style="overflow-x:auto;">
        <table class="dsrds-subcrit-table" style="width:100%; border-collapse:collapse; font-size:12.5px;">
          <thead>
            <tr style="background:#fef3c7; color:#92400e;">
              <th style="padding:10px 8px; text-align:center; width:45px; border:1px solid #fde68a;">#</th>
              <th style="padding:10px 12px; text-align:left; border:1px solid #fde68a;">Alt Gösterge Tanımı</th>
              <th style="padding:10px 10px; text-align:center; width:120px; border:1px solid #fde68a;">Veri Durumu</th>
              <th style="padding:10px 10px; text-align:center; width:100px; border:1px solid #fde68a;">İç Ağırlık (%)</th>
              <th style="padding:10px 10px; text-align:center; width:130px; border:1px solid #fde68a;">Risk Puanı (0–100)</th>
              <th style="padding:10px 10px; text-align:center; width:110px; border:1px solid #fde68a;">Kriter Katkısı</th>
              <th style="padding:10px 8px; text-align:center; width:50px; border:1px solid #fde68a;">Sil</th>
            </tr>
          </thead>
          <tbody>
            ${c.subCriteria.map((sub, idx) => {
              const contrib = ((Number(sub.weight) || 0) * (Number(sub.score) || 0) / 100).toFixed(2);
              return `
                <tr style="border-bottom:1px solid #fef3c7;">
                  <td style="text-align:center; font-weight:800; color:#64748b; padding:10px 8px; border:1px solid #fde68a;">
                    S_{8,${idx + 1}}
                  </td>
                  <td style="padding:10px 12px; border:1px solid #fde68a;">
                    <input type="text" value="${esc(sub.name)}" style="width:100%; padding:6px 10px; border-radius:6px; border:1.5px solid #fcd34d; font-size:12.5px; font-weight:600;" onchange="updateSubCriterionName(8, ${sub.id}, this.value)">
                  </td>
                  <td style="text-align:center; padding:10px 8px; border:1px solid #fde68a;">
                    <span class="badge" style="background:${sub.dataStatus === 'warning' ? '#fffbeb' : '#ecfdf5'}; color:${sub.dataStatus === 'warning' ? '#b45309' : '#065f46'}; border:1px solid ${sub.dataStatus === 'warning' ? '#fde68a' : '#a7f3d0'}; font-weight:800; font-size:10.5px; padding:3px 8px;">
                      ${sub.dataStatus === 'warning' ? '⚠️ Belirsizlik' : '✓ Mevcut'}
                    </span>
                  </td>
                  <td style="text-align:center; padding:10px 8px; border:1px solid #fde68a;">
                    <div style="display:flex; align-items:center; justify-content:center; gap:4px;">
                      <input type="number" min="0" max="100" value="${sub.weight}" style="width:60px; text-align:center; padding:5px 6px; border-radius:6px; border:1.5px solid #fcd34d; font-weight:700;" onchange="updateSubCriterionWeight(8, ${sub.id}, this.value)">
                      <span style="font-weight:700; color:#64748b;">%</span>
                    </div>
                  </td>
                  <td style="text-align:center; padding:10px 8px; border:1px solid #fde68a;">
                    <div style="display:flex; align-items:center; justify-content:center; gap:4px;">
                      <input type="number" min="0" max="100" step="0.1" value="${sub.score}" style="width:70px; text-align:center; padding:5px 6px; border-radius:6px; border:1.5px solid #fcd34d; font-weight:800; color:#d97706;" onchange="updateSubCriterionScore(8, ${sub.id}, this.value)">
                      <span style="font-size:11px; color:#94a3b8;">/100</span>
                    </div>
                  </td>
                  <td style="text-align:center; font-family:'DM Mono', monospace; font-weight:800; color:#d97706; padding:10px 8px; border:1px solid #fde68a;">
                    +${contrib}
                  </td>
                  <td style="text-align:center; padding:10px 8px; border:1px solid #fde68a;">
                    <button type="button" title="Sil" style="border:0; background:none; cursor:pointer; font-size:16px; color:#ef4444;" onclick="removeSubCriterion(8, ${sub.id})">
                      🗑
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
          <tfoot>
            <tr style="background:#fffbeb; font-weight:800; border-top:2px solid #fcd34d;">
              <td colspan="3" style="padding:10px 12px; color:#92400e;">
                Alt Ağırlıklı Ortalama Risk Skoru (R₈):
              </td>
              <td style="text-align:center; color:${subWeightSum === 100 ? '#16a34a' : '#dc2626'}; font-size:13px; padding:10px 8px; border:1px solid #fde68a;">
                ${subWeightSum}% ${subWeightSum === 100 ? '✓' : '⚠️'}
              </td>
              <td style="text-align:center; font-size:15px; color:#d97706; padding:10px 8px; border:1px solid #fde68a;">
                ${subScore.toFixed(2)} / 100
              </td>
              <td style="text-align:center; color:#d97706; font-family:'DM Mono', monospace; padding:10px 8px; border:1px solid #fde68a;">
                ${subScore.toFixed(2)}
              </td>
              <td style="border:1px solid #fde68a;"></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  `;
}

function riskCriteriaPage() {
  riskCriteriaDrugScoreMode = 'default';
  const { totalWeightPercent, totalWeightDecimal, rTotal, isBalanced } = calculateOverallRiskScores();
  const tier = getCriteriaRiskTier(rTotal);

  // --------------------------------------------------------------------------
  // DURUM A: BİR KRİTERİN İÇİNE GİRİLDİYSE (currentOpenCriterionId !== null)
  // --------------------------------------------------------------------------
  if (riskCriteriaState.currentOpenCriterionId !== null) {
    const c = riskCriteriaState.criteria.find(item => item.id === riskCriteriaState.currentOpenCriterionId) || riskCriteriaState.criteria[0];
    if (c.id === 1) {
      renderCriterion1DetailPage(c);
      return;
    }
    if (c.id === 2) {
      renderCriterion2DetailPage(c);
      return;
    }
    if (c.id === 3) {
      renderCriterion3DetailPage(c);
      return;
    }
    if (c.id === 4) {
      renderCriterion4DetailPage(c);
      return;
    }
    if (c.id === 5) {
      renderCriterion5DetailPage(c);
      return;
    }
    if (c.id === 6) {
      renderCriterion6DetailPage(c);
      return;
    }
    if (c.id === 7) {
      renderCriterion7DetailPage(c);
      return;
    }
    if (c.id === 8) {
      renderCriterion8DetailPage(c);
      return;
    }
    const subWeightSum = c.subCriteria.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
    const subScore = c.subCriteria.length > 0
      ? (subWeightSum > 0
          ? c.subCriteria.reduce((sum, s) => sum + ((Number(s.weight) || 0) * (Number(s.score) || 0)), 0) / subWeightSum
          : c.subCriteria.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / c.subCriteria.length)
      : 0;

    page.innerHTML = `
      <div style="margin-bottom: 18px;">
        <button type="button" class="button secondary" style="font-size:12.5px; padding:10px 20px; display:inline-flex; align-items:center; gap:8px; font-weight:700; border:1.5px solid #bcdcfa;" onclick="leaveCriterion()">
          ← 8 Kriter Butonuna & Ana Ekrana Geri Dön
        </button>
      </div>

      <section class="glass panel" style="border-left: 6px solid ${c.color}; border-color:${c.colorBorder}; padding: 26px; margin-bottom: 22px; background: linear-gradient(180deg, rgba(255,255,255,0.95) 0%, ${c.colorBg} 100%);">
        <!-- Kriter Başlık Bandı -->
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px; margin-bottom: 20px;">
          <div>
            <div style="display:flex; align-items:center; gap:14px;">
              <div class="dsrds-crit-badge" style="width:52px; height:52px; font-size:20px; background:${c.colorGradient}; box-shadow:0 4px 14px ${c.color}40;">${c.symbol}</div>
              <div>
                <h1 style="margin:0; font-size:22px; font-family:Outfit; color:#0f2942; display:flex; align-items:center; gap:8px;">
                  <span>${c.icon}</span> ${esc(c.name)}
                </h1>
                <p style="color:#5a7590; font-size:13px; margin:3px 0 0; font-style:italic;">
                  ${esc(c.nameEn)} · Değişken Kodu: <b style="color:${c.color};">${c.code}</b>
                </p>
              </div>
            </div>
          </div>

          <!-- Ağırlık ve Katsayı Ayar Kutusu -->
          <div style="display:flex; gap:12px; align-items:center; background:#ffffff; padding:10px 18px; border-radius:12px; border:1.5px solid #bcdcfa; box-shadow:0 4px 12px rgba(24,126,229,0.06);">
            <div>
              <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">Kriter Ağırlığı (w<sub>${c.id}</sub>):</small>
              <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
                <input type="number" min="0" max="100" value="${c.weight}" style="width:65px; height:32px; font-weight:800; text-align:center; border:1px solid #cbd5e1; border-radius:6px;" onchange="updateMainCriterionWeight(${c.id}, this.value)">
                <span style="font-weight:700; color:var(--muted); font-size:12px;">% (${(c.weight/100).toFixed(2)})</span>
              </div>
            </div>
            <div style="border-left:1px solid #cbd5e1; padding-left:12px;">
              <small style="display:block; font-size:10px; color:var(--muted); font-weight:800; text-transform:uppercase;">Risk Puanı (${c.symbol}):</small>
              <div style="display:flex; align-items:center; gap:4px; margin-top:2px;">
                <input type="number" min="0" max="100" value="${c.score}" style="width:65px; height:32px; font-weight:800; text-align:center; border:1px solid #cbd5e1; border-radius:6px;" onchange="updateMainCriterionScore(${c.id}, this.value)">
                <span style="font-weight:700; color:var(--muted); font-size:12px;">/100</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Kriterin Kendi İçindeki Matematiksel Hesaplama Formülü Kutusu -->
        <div class="dsrds-boxed-formula" style="margin-bottom: 22px;">
          <div style="font-size:11px; font-weight:800; color:#187ce5; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
            Kriter İçi Alt Gösterge Hesaplama Formülü:
          </div>
          <div style="font-family:'DM Mono', monospace, Consolas; font-size:16px; font-weight:800; color:#0f4c81; margin:8px 0; background:#f0f9ff; padding:12px 16px; border-radius:8px; border:1px solid #bae6fd;">
            ${c.symbol} = [ ∑<sub>j=1</sub><sup>n<sub>${c.id}</sub></sup> ( a<sub>${c.id}j</sub> × S<sub>${c.id}j</sub> ) ] / [ ∑<sub>j=1</sub><sup>n<sub>${c.id}</sub></sup> a<sub>${c.id}j</sub> ]
          </div>
          <div style="font-size:12px; color:#475569; line-height:1.6; margin-top:8px;">
            • <b>${c.symbol}</b>: Ana kriterin nihai risk puanı (0–100).<br>
            • <b>n<sub>${c.id}</sub></b>: İlgili kriterdeki alt gösterge sayısı (Şu an: <b>${c.subCriteria.length}</b>).<br>
            • <b>a<sub>${c.id}j</sub></b>: Alt göstergenin kriter içindeki ağırlığı.<br>
            • <b>S<sub>${c.id}j</sub></b>: Alt göstergenin 0–100 arasındaki risk puanı.<br>
            <span style="color:#0369a1; font-weight:600;">* Alt göstergelerin ağırlıkları toplamı 100 olacak şekilde belirlendiğinde formül, tam ağırlıklı ortalama olarak uygulanır.</span>
          </div>
        </div>

        <!-- Kriter İçi Eylem Butonları -->
        <div class="crit-action-bar" style="margin-bottom: 20px;">
          <button type="button" class="button" style="font-size:12px; padding:9px 18px; font-weight:700;" onclick="addSubCriterion(${c.id})">
            ➕ Yeni Alt Gösterge Ekle (S<sub>${c.id}j</sub>)
          </button>
          <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; font-weight:700;" onclick="distributeSubWeightsEqually(${c.id})">
            ⚖ Alt Ağırlıkları Eşit Dağıt (∑ a<sub>${c.id}j</sub> = 100)
          </button>
          <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#e0f2fe; color:#0369a1; border-color:#7dd3fc; font-weight:700;" onclick="applySubScoreToMainCriterion(${c.id})">
            ✓ ${c.symbol} Puanını Hesapla ve Ana Denkleme Aktar
          </button>
          <button type="button" class="button secondary" style="font-size:12px; padding:9px 18px; background:#fff1f2; color:#be123c; border-color:#fecdd3; margin-left:auto; font-weight:700;" onclick="clearSubCriteriaOfCriterion(${c.id})">
            🗑 Temizle (Boşalt)
          </button>
        </div>

        <!-- Butonun İçi: Şimdilik Boş Gözüksün veya Alt Gösterge Tablosu -->
        ${c.subCriteria.length === 0 ? `
          <div style="padding: 56px 24px; text-align:center; background:rgba(255,255,255,0.45); border:2px dashed rgba(24, 126, 229, 0.3); border-radius:16px;">
            <div style="font-size: 46px; margin-bottom: 12px;">📭</div>
            <h3 style="margin:0 0 6px; font-size:18px; font-family:Outfit; color:var(--ink);">Bu Kriterin İçi Şimdilik Boştur</h3>
            <p style="color:var(--muted); font-size:13.5px; max-width:580px; margin:0 auto 20px; line-height:1.6;">
              Bu butonun içi, <b>${esc(c.name)} (${c.symbol})</b> kriteri için alt göstergeler (S<sub>${c.id}j</sub>) ve alt ağırlıklar (a<sub>${c.id}j</sub>) tanımlayabilmeniz amacıyla hazırlanmıştır.
              Şimdilik içi boştur. İhtiyaç duyduğunuzda yukarıdaki <b>"➕ Yeni Alt Gösterge Ekle"</b> butonuna basarak göstergeleri tanımlayabilirsiniz.
            </p>
            <button type="button" class="button" style="font-size:12.5px; padding:10px 22px; font-weight:700;" onclick="addSubCriterion(${c.id})">
              ➕ İlk Alt Göstergeyi Ekle
            </button>
          </div>
        ` : `
          <div class="data-table" style="background:#ffffff; border-radius:12px; border:1.5px solid #bcdcfa; overflow:hidden;">
            <table class="sub-crit-table">
              <thead>
                <tr style="background: #f1f8fe;">
                  <th style="width:50px; text-align:center;">j</th>
                  <th style="min-width:280px;">Alt Gösterge Tanımı</th>
                  <th style="width:150px; text-align:center;">Alt Ağırlık (a<sub>${c.id}j</sub>, %)</th>
                  <th style="width:150px; text-align:center;">Risk Puanı (S<sub>${c.id}j</sub>, 0-100)</th>
                  <th style="width:140px; text-align:center;">Ağırlıklı Katkı</th>
                  <th style="width:70px; text-align:center;">Sil</th>
                </tr>
              </thead>
              <tbody>
                ${c.subCriteria.map((sub, idx) => {
                  const contrib = ((Number(sub.weight) || 0) * (Number(sub.score) || 0) / 100).toFixed(2);
                  return `
                    <tr>
                      <td style="text-align:center; font-weight:700; color:var(--muted);">${idx + 1}</td>
                      <td>
                        <input type="text" value="${esc(sub.name)}" placeholder="Alt gösterge adını girin..." onchange="updateSubCriterionName(${c.id}, ${sub.id}, this.value)" oninput="updateSubCriterionName(${c.id}, ${sub.id}, this.value)">
                      </td>
                      <td>
                        <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                          <input type="number" min="0" max="100" value="${sub.weight}" style="text-align:center; font-weight:700;" onchange="updateSubCriterionWeight(${c.id}, ${sub.id}, this.value)">
                          <span style="font-size:11px; font-weight:700; color:var(--muted)">%</span>
                        </div>
                      </td>
                      <td>
                        <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                          <input type="number" min="0" max="100" value="${sub.score}" style="text-align:center; font-weight:700;" onchange="updateSubCriterionScore(${c.id}, ${sub.id}, this.value)">
                          <span style="font-size:11px; font-weight:700; color:var(--muted)">/100</span>
                        </div>
                      </td>
                      <td style="text-align:center; font-weight:700; color:var(--blue);">
                        +${contrib}
                      </td>
                      <td style="text-align:center;">
                        <button type="button" title="Sil" style="border:0; background:none; cursor:pointer; font-size:16px; color:#ef4444;" onclick="removeSubCriterion(${c.id}, ${sub.id})">
                          🗑
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <div class="crit-summary-box">
            <div style="display:flex; align-items:center; gap:16px; flex-wrap:wrap;">
              <div>
                <small style="display:block; font-size:10px; color:var(--muted); font-weight:800;">TOPLAM ALT AĞIRLIK (∑ a<sub>${c.id}j</sub>):</small>
                <span style="font-size:16px; font-weight:800; color:${subWeightSum === 100 ? 'var(--blue)' : 'var(--red)'}">
                  %${subWeightSum}
                </span>
                ${subWeightSum === 100
                  ? '<span class="badge resolved" style="margin-left:6px;">✓ %100 Dengeli</span>'
                  : `<span class="badge current" style="margin-left:6px;">⚠ Fark: %${100 - subWeightSum}</span>`}
              </div>
              <div style="border-left:1px solid #cbd5e1; padding-left:16px;">
                <small style="display:block; font-size:10px; color:var(--muted); font-weight:800;">HESAPLANAN RİSK PUANI (${c.symbol}):</small>
                <b style="font-size:18px; color:var(--ink);">${subScore.toFixed(1)} <span style="font-size:12px; color:var(--muted)">/ 100</span></b>
              </div>
            </div>

            <button type="button" class="button" style="font-size:12px; padding:9px 20px; font-weight:700;" onclick="applySubScoreToMainCriterion(${c.id})">
              ✓ Bu Puanı (${Math.round(subScore)}) Ana Denkleme Aktar
            </button>
          </div>
        `}
      </section>
    `;
    return;
  }

  // --------------------------------------------------------------------------
  // DURUM B: ANA EKRAN (8 ADET BUTON GİBİ BUTON + TOPLAM RİSK DENKLEMİ)
  // --------------------------------------------------------------------------
  if (!v2FdaRecordsCache || v2FdaRecordsCache.length < 1500) {
    if (!riskCriteriaFdaLoading) {
      riskCriteriaFdaLoading = true;
      ensureV2FdaDataLoaded().then(() => {
        riskCriteriaFdaLoading = false;
        if (location.hash === '#riskcriteria') {
          riskCriteriaPage();
        }
      });
    }
  }

  const allGreenRecords = getV2Green400Records();
  const selectedDrug = riskCriteriaSelectedDrugId ? allGreenRecords.find(r => String(r.id) === String(riskCriteriaSelectedDrugId)) : null;
  const guide = guideBanner(
    'İlaç tedarik riskini 8 ana kriter ve bunların alt göstergeleriyle ölçen karar destek dashboardudur.',
    'Her kriter; finansal, operasyonel, lojistik, talep ve tedarik kırılganlığını ayrı bir risk puanına dönüştürür. Ağırlıklar toplam risk puanını belirler.',
    'Bir kriter kartına girerek alt göstergeleri inceleyin, ağırlıkları düzenleyin ve hesaplanan puanı toplam risk denklemine aktarın.'
  );

  page.innerHTML = header('Toplam İlaç Kıtlığı Risk Puanı (DSRDS)', '8 ana risk kriteri, ondalık ağırlıklı toplam risk denklemi ve kriter bazlı alt hesaplama mimarisi.') + guide + `
    <!-- 1. BÖLÜM: 8 ADET GERÇEK BUTON ŞEKLİNDE KRİTERLER -->
    <section class="glass panel" style="margin-bottom: 24px; padding: 24px;">
      <div class="panel-head" style="margin-bottom: 6px;">
        <div>
          <h2 style="margin:0 0 4px; font-size:18px; font-family:Outfit;">1. Ana Risk Kriterleri (İçine Girmek İçin Butona Tıklayın)</h2>
          <p style="color:var(--muted); font-size:13px; margin:0;">
            Aşağıdaki 8 butonun her biri bağımsız bir kriterdir. Üzerlerinde değişken sembolleri (R₁–R₈), isimleri ve ağırlık yüzdeleri yer alır.
          </p>
        </div>
      </div>

      <!-- 8 Buton Izgarası (Gerçek Buton Tasarımı - Renkli & Göze Hitap Eden) -->
      <div class="dsrds-crit-grid">
        ${riskCriteriaState.criteria.map(c => `
          <button type="button" class="dsrds-crit-btn" onclick="enterCriterion(${c.id})" style="border-color:${c.colorBorder}; background: linear-gradient(180deg, #ffffff 0%, ${c.colorBg} 100%);">
            <div style="display:flex; align-items:center; gap:14px; min-width:0; flex:1;">
              <div class="dsrds-crit-badge" style="background:${c.colorGradient}; box-shadow:0 4px 14px ${c.color}40;">
                ${c.symbol}
              </div>
              <div class="dsrds-crit-text">
                <div style="display:flex; align-items:center; gap:6px; margin-bottom:2px;">
                  <span style="font-size:15px;">${c.icon}</span>
                  <div class="dsrds-crit-title" style="color:#0f2942;">${esc(c.name)}</div>
                </div>
                <div class="dsrds-crit-sub" style="color:#5a7590;">${esc(c.nameEn)}</div>
              </div>
            </div>
            <div class="dsrds-crit-meta">
              <div style="display:flex; align-items:center; gap:6px;">
                <span class="dsrds-crit-pill-weight" style="background:${c.colorBg}; color:${c.color}; border:1px solid ${c.colorBorder};">
                  %${c.weight} <small style="font-weight:700; opacity:0.85;">(0.${c.weight < 10 ? '0' + c.weight : c.weight})</small>
                </span>
                <span style="font-size:11.5px; font-weight:800; background:#ffffff; color:#334155; border:1px solid #cbd5e1; padding:3px 8px; border-radius:8px;">
                  ${c.symbol}: <b style="color:${c.color};">${c.score}</b>
                </span>
              </div>
              <span class="dsrds-crit-pill-action" style="border-color:${c.colorBorder}; color:${c.color};">
                Kriteri Aç & Hesapla ➔
              </span>
            </div>
          </button>
        `).join('')}
      </div>
    </section>

    <!-- 2. BÖLÜM: TOPLAM RİSK DENKLEMİ VE HESAPLAMA SİSTEMİ -->
    <section class="glass panel" id="dsrdsFormulaSection" style="padding: 24px; margin-bottom: 24px;">
      ${selectedDrug ? `
        <div class="dsrds-active-drug-banner" style="margin-bottom:18px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <span style="font-size:24px;">🎯</span>
            <div>
              <div style="font-size:11px; font-weight:800; color:#1d4ed8; text-transform:uppercase;">Seçili İlaç Parametreleri Denklem Puanlarına Yansıtıldı:</div>
              <div style="font-size:15px; font-weight:800; color:#1e3a8a;">${esc(selectedDrug.brand_name || selectedDrug.generic_name)} <span style="font-weight:600; font-size:12px; color:#475569;">(${esc(selectedDrug.generic_name || '')})</span></div>
            </div>
          </div>
          <button type="button" class="button secondary" style="font-size:11px; padding:6px 12px; font-weight:700; background:#fff;" onclick="clearSelectedRiskDrug()">
            ✕ İlaç Seçimini Kaldır
          </button>
        </div>
      ` : ''}
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:16px;">
        <div>
          <h2 style="margin:0 0 4px; font-size:18px; font-family:Outfit;">2. Toplam İlaç Kıtlığı Risk Puanı Denklemi</h2>
          <p style="color:var(--muted); font-size:13px; margin:0;">
            Ağırlıklar ondalık biçimde kullanılır ve toplamları 1'dir. Kriter puanları (R<sub>i</sub>) 0–100 arasındadır.
          </p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="button secondary" style="font-size:11px; padding:7px 14px; font-weight:700;" onclick="resetAllCriteriaWeightsToDefault()">
            🔄 Ağırlıkları Sıfırla (0.18, 0.18...)
          </button>
          <button type="button" class="button secondary" style="font-size:11px; padding:7px 14px; font-weight:700;" onclick="setAllCriteriaScoresValue(50)">
            ⚖ Puanları 50 (Nötr) Yap
          </button>
          <button type="button" class="button secondary" style="font-size:11px; padding:7px 14px; font-weight:700;" onclick="setAllCriteriaScoresValue(0)">
            0️⃣ Puanları Sıfırla (0)
          </button>
          <button type="button" class="button" style="font-size:11px; padding:7px 14px; font-weight:700;" onclick="exportRiskCriteriaMatrixCSV()">
            📥 CSV İndir
          </button>
        </div>
      </div>

      <!-- Kullanıcının İstediği Resmi Matematiksel Denklem Kutusu -->
      <div class="dsrds-boxed-formula">
        <div style="font-size:12px; font-weight:800; color:#187ce5; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:8px;">
          Matematiksel Model: Toplam İlaç Kıtlığı Risk Puanı (R<sub>total</sub>)
        </div>
        <div style="font-family:'DM Mono', monospace, Consolas; font-size:15px; font-weight:800; color:#0f4c81; line-height:1.7; background:#f0f9ff; padding:14px 18px; border-radius:10px; border:1px solid #bae6fd;">
          R<sub>total</sub> = 0.18 R₁ + 0.18 R₂ + 0.15 R₃ + 0.15 R₄ + 0.10 R₅ + 0.10 R₆ + 0.07 R₇ + 0.07 R₈
        </div>
        <div style="font-size:12px; color:#475569; margin-top:8px;">
          Her <b>R<sub>i</sub></b>, ilgili kriterin 0–100 arasındaki risk puanıdır. Ağırlıklar ondalık biçimde kullanılır ve toplamları 1'dir (∑ w<sub>i</sub> = 1.00).
        </div>
      </div>

      <!-- Canlı Değiştirilebilir Terimler Kartları -->
      <div style="background:#ffffff; border:1.5px solid #bcdcfa; border-radius:14px; padding:18px; margin-bottom:20px;">
        <div style="font-size:12px; font-weight:800; color:var(--ink); margin-bottom:12px; text-transform:uppercase; letter-spacing:0.4px;">
          Denklem Terimlerini Değiştirin (Ağırlıklar w<sub>i</sub> ve Puanlar R<sub>i</sub>):
        </div>
        <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:12px;">
          ${riskCriteriaState.criteria.map(c => {
            const wDec = (c.weight / 100).toFixed(2);
            const contrib = (wDec * c.score).toFixed(2);
            return `
              <div style="background:${c.colorBg}; border:1.5px solid ${c.colorBorder}; border-top:3.5px solid ${c.color}; border-radius:10px; padding:12px; display:flex; flex-direction:column; justify-content:space-between; box-shadow:0 2px 6px rgba(0,0,0,0.03);">
                <div>
                  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                    <span style="font-weight:800; color:${c.color}; font-size:13px;">${c.icon} ${c.symbol} (${c.code})</span>
                    <span style="font-size:11px; font-weight:800; color:${c.color}; background:#ffffff; padding:2px 7px; border-radius:6px; border:1px solid ${c.colorBorder};">Katkı: +${contrib}</span>
                  </div>
                  <div style="font-size:12px; font-weight:700; color:var(--ink); margin-bottom:8px; line-height:1.3;">
                    ${esc(c.name)}
                  </div>
                </div>

                <div style="display:flex; gap:8px; align-items:center; background:#ffffff; padding:8px; border-radius:8px; border:1px solid ${c.colorBorder};">
                  <div style="flex:1;">
                    <small style="display:block; font-size:9.5px; font-weight:800; color:var(--muted);">AĞIRLIK (%):</small>
                    <div style="display:flex; align-items:center; gap:2px;">
                      <input type="number" min="0" max="100" value="${c.weight}" style="width:100%; height:28px; text-align:center; font-weight:700; font-size:12px; border:1px solid #cbd5e1; border-radius:5px;" onchange="updateMainCriterionWeight(${c.id}, this.value)">
                      <span style="font-size:10px; font-weight:700; color:var(--muted);">%</span>
                    </div>
                  </div>
                  <span style="font-weight:800; color:${c.color}; font-size:14px; margin-top:10px;">×</span>
                  <div style="flex:1;">
                    <small style="display:block; font-size:9.5px; font-weight:800; color:var(--muted);">PUAN (${c.symbol}):</small>
                    <div style="display:flex; align-items:center; gap:2px;">
                      <input type="number" min="0" max="100" value="${c.score}" style="width:100%; height:28px; text-align:center; font-weight:700; font-size:12px; border:1px solid #cbd5e1; border-radius:5px;" onchange="updateMainCriterionScore(${c.id}, this.value)">
                      <span style="font-size:10px; font-weight:700; color:var(--muted);">/100</span>
                    </div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Canlı Hesaplanan Nihai Sonuç Paneli -->
      <div style="display:flex; justify-content:space-between; align-items:center; background:linear-gradient(135deg, #f0f9ff 0%, #ffffff 100%); border:2px solid #187ce5; border-radius:16px; padding:22px 30px; flex-wrap:wrap; gap:16px; box-shadow:0 8px 25px rgba(24,126,229,0.12);">
        <div>
          <span style="font-size:11px; font-weight:800; color:var(--muted); text-transform:uppercase; letter-spacing:0.5px;">
            HESAPLANAN TOPLAM RİSK PUANI (R<sub>total</sub>):
          </span>
          <div style="font-size:34px; font-weight:800; color:${tier.color}; font-family:Outfit; margin-top:2px; display:flex; align-items:baseline; gap:6px;">
            ${rTotal.toFixed(2)}
            <span style="font-size:16px; color:var(--muted); font-weight:500;">/ 100</span>
          </div>
        </div>

        <div style="text-align:center;">
          <span style="font-size:11px; font-weight:800; color:var(--muted); display:block; margin-bottom:5px; text-transform:uppercase; letter-spacing:0.5px;">
            RİSK SEVİYESİ:
          </span>
          <span style="background:${tier.bg}; color:${tier.color}; border:1.5px solid ${tier.border}; padding:7px 20px; border-radius:22px; font-weight:800; font-size:14px; display:inline-block; letter-spacing:0.4px;">
            ${tier.label}
          </span>
        </div>

        <div style="text-align:right;">
          <span style="font-size:11px; font-weight:800; color:var(--muted); display:block; margin-bottom:5px; text-transform:uppercase; letter-spacing:0.5px;">
            AĞIRLIKLAR TOPLAMI (∑ w<sub>i</sub>):
          </span>
          <b style="font-size:22px; color:${isBalanced ? 'var(--blue)' : 'var(--red)'};">
            ${totalWeightDecimal.toFixed(2)} (%${totalWeightPercent})
          </b>
          <small style="display:block; font-size:11px; color:${isBalanced ? 'var(--green)' : 'var(--red)'}; font-weight:800; margin-top:2px;">
            ${isBalanced ? '✓ 1.00 Tam Dengeli' : '⚠ Dengesiz (∑ ≠ 1.00)'}
          </small>
        </div>
      </div>
    </section>

    <!-- 3. BÖLÜM: KULLANICININ VERDİĞİ AKADEMİK DEĞİŞKENLER TABLOSU -->
    <section class="glass panel" style="display:none; padding: 24px; margin-bottom: 24px;">
      <h2 style="margin:0 0 12px; font-size:17px; font-family:Outfit;">3. Kriter Değişkenleri, Anlamları ve Ağırlık Dağılımı</h2>
      <div class="data-table" style="background:#ffffff; border-radius:12px; border:1.5px solid #bcdcfa; overflow:hidden;">
        <table>
          <thead>
            <tr style="background:#f1f8fe;">
              <th style="width:100px; text-align:center;">Değişken</th>
              <th>Anlamı (Kriter Adı)</th>
              <th style="width:130px; text-align:center;">Ağırlığı (% / Ondalık)</th>
              <th style="width:130px; text-align:center;">Mevcut Puan (R<sub>i</sub>)</th>
              <th style="width:140px; text-align:center;">Ağırlıklı Katkı (w<sub>i</sub> × R<sub>i</sub>)</th>
              <th style="width:110px; text-align:center;">Kriter İçi</th>
            </tr>
          </thead>
          <tbody>
            ${riskCriteriaState.criteria.map(c => {
              const wDec = (c.weight / 100).toFixed(2);
              const contrib = (wDec * c.score).toFixed(2);
              return `
                <tr>
                  <td style="text-align:center; font-weight:800; color:#187ce5; font-size:14px;">
                    ${c.symbol}
                  </td>
                  <td>
                    <b>${esc(c.name)}</b><br>
                    <small style="color:var(--muted); font-style:italic;">${esc(c.nameEn)}</small>
                  </td>
                  <td style="text-align:center; font-weight:700;">
                    %${c.weight} <small style="color:var(--muted);">(${wDec})</small>
                  </td>
                  <td style="text-align:center; font-weight:800;">
                    ${c.score} <small style="color:var(--muted);">/100</small>
                  </td>
                  <td style="text-align:center; font-weight:800; color:var(--blue);">
                    +${contrib}
                  </td>
                  <td style="text-align:center;">
                    <button type="button" class="button secondary" style="font-size:11px; padding:4px 10px; font-weight:700;" onclick="enterCriterion(${c.id})">
                      Aç ➔
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
          <tfoot>
            <tr style="background:#f8fafc; font-weight:800; font-size:13px; border-top:2px solid #bcdcfa;">
              <td style="text-align:center; color:#187ce5; font-size:14px;">R<sub>total</sub></td>
              <td>TOPLAM İLAÇ KITLIĞI RİSK PUANI</td>
              <td style="text-align:center; color:${isBalanced ? 'var(--blue)' : 'var(--red)'};">
                %${totalWeightPercent} (${totalWeightDecimal.toFixed(2)})
              </td>
              <td style="text-align:center; color:var(--muted); font-size:11px;">(0–100 Skalası)</td>
              <td style="text-align:center; font-size:16px; color:#187ce5;">
                ${rTotal.toFixed(2)}
              </td>
              <td style="text-align:center;">
                <span style="background:${tier.bg}; color:${tier.color}; border:1px solid ${tier.border}; padding:3px 8px; border-radius:10px; font-size:10px;">
                  ${tier.label}
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <!-- Kullanıcının İstediği Resmi Önemli Notu -->
      <div class="dsrds-warning-callout">
        <b>⚠️ Önemli:</b> Bunlar sistemin başlangıç hesaplama denklemleridir. Ana kriter ağırlıkları ve alt gösterge ağırlıkları tasarım önerileridir; modelin tahmin başarısı gerçek kıtlık verileriyle test edilerek doğrulanmalıdır. Eksik veriler de otomatik olarak sıfır risk kabul edilmemelidir.
      </div>
    </section>

    <!-- 4. BÖLÜM: YEŞİL REÇETE KAPSAMINDAKİ 400 İLAÇ VE RİSK ANALİZ VERİ KÜMESİ -->
    ${renderRiskCriteriaDrugSection()}
  `;

  renderRiskCriteriaDrugTableOnly();
}




// ==========================================================================
function renderEmptyRiskCriteriaDashboard(title) {
  page.innerHTML = header(title, 'Risk Analiz Kriterleri dashboardu.') + `
    <section class="glass panel" style="min-height:320px; padding:24px; margin-bottom:24px;"></section>
  `;
}

let equalRiskDrugQuery = '';
let equalRiskDrugPage = 1;
let equalRiskDrugPageSize = 25;
let equalRiskDrugSort = 'desc';
let equalRiskDrugLoading = false;
let equalOpenCriterionId = null;

function enterEqualCriterion(id) {
  equalOpenCriterionId = Number(id);
  location.hash === '#riskcriteriaohal' ? riskCriteriaOhalPage() : riskCriteriaEqualPage();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function leaveEqualCriterion() {
  equalOpenCriterionId = null;
  location.hash === '#riskcriteriaohal' ? riskCriteriaOhalPage() : riskCriteriaEqualPage();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderEqualCriterionDetail(c) {
  const subCriteria = Array.isArray(c.subCriteria) ? c.subCriteria : [];
  const subWeightSum = subCriteria.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
  const subScore = subCriteria.length
    ? (subWeightSum > 0 ? subCriteria.reduce((sum, s) => sum + (Number(s.weight) || 0) * (Number(s.score) || 0), 0) / subWeightSum : subCriteria.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / subCriteria.length)
    : 0;
  page.innerHTML = header(`Risk Analiz Kriterleri Eşit Dağılım · ${c.symbol}`, `${c.name} alt kriterleri ve hesaplama bileşenleri.`) + `
    <section class="glass panel" style="padding:24px; margin-bottom:24px; border-left:6px solid ${c.color}; border-color:${c.colorBorder}; background:linear-gradient(180deg,#fff 0%,${c.colorBg} 100%);">
      <button type="button" class="button secondary" style="font-size:12px; padding:8px 16px; margin-bottom:18px;" onclick="leaveEqualCriterion()">← Eşit Dağılım Dashboarduna Dön</button>
      <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap;">
        <div class="dsrds-crit-badge" style="width:52px; height:52px; font-size:20px; background:${c.colorGradient};">${c.symbol}</div>
        <div style="flex:1; min-width:240px;"><h1 style="margin:0; font-size:24px; font-family:Outfit; color:#0f2942;">${c.icon} ${esc(c.name)}</h1><p style="margin:4px 0 0; color:#5a7590; font-style:italic;">${esc(c.nameEn)}</p></div>
        <span class="badge" style="background:${c.colorBg}; color:${c.color}; border:1px solid ${c.colorBorder}; font-size:15px; padding:9px 14px; font-weight:800;">Eşit ana ağırlık: %12,5</span>
      </div>
    </section>
    <section class="glass panel" style="padding:24px; margin-bottom:24px;">
      <h2 style="margin:0 0 6px; font-size:19px; font-family:Outfit;">${c.symbol} Alt Kriterleri</h2>
      <p style="margin:0 0 16px; color:var(--muted); font-size:13px;">Alt kriterler Risk Analiz Kriterleri dashboardundaki yapıdan alınmıştır.</p>
      ${subCriteria.length ? `<div class="data-table" style="background:#fff; border-radius:12px; border:1.5px solid ${c.colorBorder}; overflow-x:auto;"><table><thead><tr><th>Alt kriter</th><th style="text-align:center;">Değişken</th><th style="text-align:center;">Ağırlık</th><th style="text-align:center;">Puan</th><th style="text-align:center;">Katkı</th></tr></thead><tbody>${subCriteria.map(s => `<tr><td><b>${esc(s.name)}</b></td><td style="text-align:center; font-weight:800;">${esc(s.code || '—')}</td><td style="text-align:center; font-weight:800;">%${Number(s.weight || 0).toFixed(1)}</td><td style="text-align:center; font-weight:800;">${Number(s.score || 0).toFixed(1)} / 100</td><td style="text-align:center; color:${c.color}; font-weight:800;">${((Number(s.weight || 0) / 100) * Number(s.score || 0)).toFixed(2)}</td></tr>`).join('')}</tbody><tfoot><tr style="font-weight:800; background:${c.colorBg};"><td colspan="2">Alt kriter toplamı</td><td style="text-align:center;">%${subWeightSum.toFixed(1)}</td><td style="text-align:center;">${subScore.toFixed(2)} / 100</td><td style="text-align:center;">Ana katkı: ${(subScore * 0.125).toFixed(2)}</td></tr></tfoot></table></div>` : `<div style="padding:34px; text-align:center; background:#fff; border:1px solid ${c.colorBorder}; border-radius:12px; color:var(--muted);">Bu kriter için henüz alt kriter tanımlanmamıştır.</div>`}
    </section>
  `;
}

function renderEqualCriterionNativeDetail(c) {
  const equalCriterion = JSON.parse(JSON.stringify(c));
  equalCriterion.weight = getScenarioRiskWeight(equalCriterion.id);
  equalCriterion.weightDec = equalCriterion.weight / 100;
  if (equalCriterion.id === 1) return renderCriterion1DetailPage(equalCriterion);
  if (equalCriterion.id === 2) return renderCriterion2DetailPage(equalCriterion);
  if (equalCriterion.id === 3) return renderCriterion3DetailPage(equalCriterion);
  if (equalCriterion.id === 4) return renderCriterion4DetailPage(equalCriterion);
  if (equalCriterion.id === 5) return renderCriterion5DetailPage(equalCriterion);
  if (equalCriterion.id === 6) return renderCriterion6DetailPage(equalCriterion);
  if (equalCriterion.id === 7) return renderCriterion7DetailPage(equalCriterion);
  if (equalCriterion.id === 8) return renderCriterion8DetailPage(equalCriterion);
  renderEqualCriterionDetail(equalCriterion);
}

function calculateEqualDrugTotalRiskScore(record) {
  const result = calculateDrugTotalRiskScore(record);
  const values = Object.values(result.scores || {}).map(Number).filter(Number.isFinite);
  const score = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  return { ...result, score: Math.round(score * 100) / 100 };
}

function renderEqualRiskDrugTable() {
  const tableWrap = document.getElementById('equalRiskDrugTableWrap');
  const paginationWrap = document.getElementById('equalRiskDrugPaginationWrap');
  const countBadge = document.getElementById('equalRiskDrugCount');
  if (!tableWrap || !paginationWrap) return;

  let records = getV2Green400Records();
  const allCount = records.length;
  const query = equalRiskDrugQuery.trim().toLowerCase();
  if (query) records = records.filter(r => [r.generic_name, r.brand_name, r.manufacturer, r.vendor, r.ndc].some(v => String(v || '').toLowerCase().includes(query)));
  records.sort((a, b) => {
    const diff = calculateEqualDrugTotalRiskScore(a).score - calculateEqualDrugTotalRiskScore(b).score;
    return equalRiskDrugSort === 'asc' ? diff : -diff;
  });
  const totalPages = Math.max(1, Math.ceil(records.length / equalRiskDrugPageSize));
  equalRiskDrugPage = Math.min(equalRiskDrugPage, totalPages);
  const start = (equalRiskDrugPage - 1) * equalRiskDrugPageSize;
  const rows = records.slice(start, start + equalRiskDrugPageSize);
  if (countBadge) countBadge.textContent = `${records.length} / ${allCount} İlaç`;

  tableWrap.innerHTML = rows.length ? `
    <div class="data-table" style="background:#fff; border-radius:12px; border:1.5px solid #bcdcfa; overflow-x:auto;">
      <table class="dsrds-drug-table" style="min-width:1450px; width:100%;">
        <thead><tr>
          <th style="width:45px; text-align:center;">#</th>
          <th style="min-width:250px;">İlaç / Etkin Madde & Marka</th>
          <th style="min-width:150px; text-align:center;">Eşit Ağırlıklı Toplam Risk</th>
          ${[1,2,3,4,5,6,7,8].map(id => `<th style="min-width:110px; text-align:center;">R<sub>${id}</sub></th>`).join('')}
        </tr></thead>
        <tbody>${rows.map((r, index) => {
          const result = calculateEqualDrugTotalRiskScore(r);
          const tier = getCriteriaRiskTier(result.score);
          return `<tr class="selectable" onclick="detail('${esc(r.id)}')">
            <td style="text-align:center; font-weight:700; color:#64748b;">${start + index + 1}</td>
            <td style="vertical-align:top;">${renderDrugCell(r)}</td>
            <td style="text-align:center; vertical-align:top;">
              <div style="display:inline-flex; flex-direction:column; align-items:center; gap:4px; min-width:108px; padding:8px 10px; border-radius:9px; background:${tier.bg}; border:1px solid ${tier.border};">
                <strong style="font-size:20px; color:${tier.color}; line-height:1;">${result.score.toFixed(2)}</strong>
                <span style="font-size:10px; color:${tier.color}; font-weight:800;">${tier.label}</span>
              </div>
            </td>
            ${[1,2,3,4,5,6,7,8].map(id => `<td style="text-align:center; vertical-align:top; font-weight:800; color:#1d4ed8;">${Number(result.scores[id] || 0).toFixed(1)}<small style="display:block; color:#64748b; font-weight:600;">%12,5 katkı</small></td>`).join('')}
          </tr>`;
        }).join('')}</tbody>
      </table>
    </div>
  ` : `<div style="padding:42px; text-align:center; background:#fff; border-radius:12px;">İlaç kaydı bulunamadı.</div>`;

  paginationWrap.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:16px;">
    <span style="font-size:12px; color:var(--muted); font-weight:600;">${records.length ? `${start + 1}–${Math.min(start + equalRiskDrugPageSize, records.length)} / ${records.length}` : '0 kayıt'}</span>
    <div style="display:flex; gap:6px; align-items:center;">
      <button type="button" class="button secondary" style="font-size:11px; padding:6px 12px;" onclick="handleEqualRiskDrugPage(${equalRiskDrugPage - 1})" ${equalRiskDrugPage <= 1 ? 'disabled' : ''}>← Önceki</button>
      <span style="font-size:12px; font-weight:700; padding:0 8px;">${equalRiskDrugPage} / ${totalPages}</span>
      <button type="button" class="button secondary" style="font-size:11px; padding:6px 12px;" onclick="handleEqualRiskDrugPage(${equalRiskDrugPage + 1})" ${equalRiskDrugPage >= totalPages ? 'disabled' : ''}>Sonraki →</button>
    </div>
  </div>`;
}

function handleEqualRiskDrugSearch(value) { equalRiskDrugQuery = value || ''; equalRiskDrugPage = 1; renderEqualRiskDrugTable(); }
function handleEqualRiskDrugPage(pageNumber) { equalRiskDrugPage = Math.max(1, Number(pageNumber) || 1); renderEqualRiskDrugTable(); }
function handleEqualRiskDrugPageSize(value) { equalRiskDrugPageSize = Number(value) || 25; equalRiskDrugPage = 1; renderEqualRiskDrugTable(); }
function handleEqualRiskDrugSort(direction) { equalRiskDrugSort = direction === 'asc' ? 'asc' : 'desc'; equalRiskDrugPage = 1; renderEqualRiskDrugTable(); }

function renderEqualDistributionDashboard(pageTitle) {
  const isRiskImpact = pageTitle.includes('Risk Impact');
  riskCriteriaDrugScoreMode = isRiskImpact ? 'riskImpact' : 'equal';
  const criteria = riskCriteriaState.criteria;
  if (equalOpenCriterionId !== null) {
    const selected = criteria.find(c => c.id === equalOpenCriterionId) || criteria[0];
    renderEqualCriterionNativeDetail(selected);
    return;
  }
  const scenarioTotal = criteria.reduce((sum, c) => sum + getScenarioRiskWeight(c.id) * (Number(c.score) || 0), 0) / 100;
  const tier = getCriteriaRiskTier(scenarioTotal);
  const guide = guideBanner(
    isRiskImpact ? 'R₁–R₈ kriterlerinin Risk Impact ağırlıklarıyla değerlendirildiği tasarım alternatifi dashboardudur.' : 'R₁–R₈ kriterlerinin eşit ağırlıkla değerlendirildiği karşılaştırma dashboardudur.',
    isRiskImpact ? 'Risk Impact ağırlıkları tedarik, üretim ve kriz etkisi kriterlerine farklı öncelikler verir.' : 'Her ana risk kriteri toplam puana aynı oranda, %12,5 ağırlıkla katkı verir.',
    isRiskImpact ? 'Risk Impact ağırlıklarının 400 yeşil reçeteli ilacın risk puanlarına etkisini inceleyin.' : 'Bu görünüm, varsayılan ağırlıklandırma ile eşit dağılımlı model arasındaki farkı incelemek için kullanılır.'
  );

  if (!v2FdaRecordsCache || v2FdaRecordsCache.length < 1500) {
    if (!equalRiskDrugLoading) {
      equalRiskDrugLoading = true;
      ensureV2FdaDataLoaded().then(() => { equalRiskDrugLoading = false; if (location.hash === '#riskcriteriaequal') riskCriteriaEqualPage(); else if (location.hash === '#riskcriteriaohal') riskCriteriaOhalPage(); });
    }
  }

  page.innerHTML = header(pageTitle, isRiskImpact ? 'R₁–R₈ kriterleri Risk Impact ağırlıklarıyla hesaplanır.' : 'R₁–R₈ ana kriterlerinin her biri %12,5 eşit ağırlıkla hesaplanır.') + guide + `
    <section class="glass panel" style="padding:24px; margin-bottom:24px;">
      <div class="panel-head" style="margin-bottom:16px;">
        <div>
          <h2 style="margin:0 0 4px; font-size:19px; font-family:Outfit;">${isRiskImpact ? 'R₁–R₈ Risk Impact Ağırlık Dağılımı' : 'R₁–R₈ Eşit Ağırlık Dağılımı'}</h2>
          <p style="margin:0; color:var(--muted); font-size:13px;">${isRiskImpact ? 'Risk Impact ağırlıkları: R₁ %8 · R₂ %14 · R₃ %17 · R₄ %25 · R₅ %12 · R₆–R₈ %8.' : 'Tüm kriterlerin ağırlığı eşitlenmiştir: %12,5 (0,125).'}</p>
        </div>
        <span class="badge resolved" style="font-size:13px; padding:8px 14px;">∑ Ağırlık: %100</span>
      </div>

      <div class="dsrds-crit-grid">
        ${criteria.map(c => `
          <button type="button" class="dsrds-crit-btn" onclick="enterEqualCriterion(${c.id})" style="border-color:${c.colorBorder}; background:linear-gradient(180deg, #ffffff 0%, ${c.colorBg} 100%);">
            <div style="display:flex; align-items:center; gap:14px; min-width:0; flex:1;">
              <div class="dsrds-crit-badge" style="background:${c.colorGradient}; box-shadow:0 4px 14px ${c.color}40;">${c.symbol}</div>
              <div class="dsrds-crit-text">
                <div style="display:flex; align-items:center; gap:6px; margin-bottom:2px;">
                  <span style="font-size:15px;">${c.icon}</span>
                  <div class="dsrds-crit-title" style="color:#0f2942;">${esc(c.name)}</div>
                </div>
                <div class="dsrds-crit-sub" style="color:#5a7590;">${esc(c.nameEn)}</div>
              </div>
            </div>
            <div class="dsrds-crit-meta">
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <span class="dsrds-crit-pill-weight" style="background:${c.colorBg}; color:${c.color}; border:1px solid ${c.colorBorder};">%${getScenarioRiskWeight(c.id).toFixed(1)} <small style="font-weight:700; opacity:0.85;">(${(getScenarioRiskWeight(c.id) / 100).toFixed(3)})</small></span>
                <span style="font-size:11.5px; font-weight:800; background:#ffffff; color:#334155; border:1px solid #cbd5e1; padding:3px 8px; border-radius:8px;">${c.symbol}: <b style="color:${c.color};">${Number(c.score).toFixed(1)}</b></span>
              </div>
              <span class="dsrds-crit-pill-action" style="border-color:${c.colorBorder}; color:${c.color};">Katkı: ${(Number(c.score) * getScenarioRiskWeight(c.id) / 100).toFixed(2)} ➔</span>
            </div>
          </button>
        `).join('')}
      </div>
    </section>

    <section class="glass panel" style="padding:24px; margin-bottom:24px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:18px; flex-wrap:wrap; background:linear-gradient(135deg, #f0f9ff 0%, #ffffff 100%); border:2px solid #187ce5; border-radius:16px; padding:22px 28px;">
        <div>
          <span style="font-size:11px; font-weight:800; color:var(--muted); text-transform:uppercase;">${isRiskImpact ? 'RISK IMPACT AĞIRLIKLI TOPLAM RİSK PUANI' : 'EŞİT AĞIRLIKLI TOPLAM RİSK PUANI'}</span>
          <div style="font-size:34px; font-weight:800; color:${tier.color}; font-family:Outfit; margin-top:2px;">${scenarioTotal.toFixed(2)} <span style="font-size:16px; color:var(--muted); font-weight:500;">/ 100</span></div>
        </div>
        <div style="text-align:center;">
          <span style="font-size:11px; font-weight:800; color:var(--muted); display:block; margin-bottom:5px;">RİSK SEVİYESİ</span>
          <span style="background:${tier.bg}; color:${tier.color}; border:1.5px solid ${tier.border}; padding:7px 20px; border-radius:22px; font-weight:800; font-size:14px; display:inline-block;">${tier.label}</span>
        </div>
        <div style="text-align:right; color:var(--blue); font-weight:800; font-size:16px;">${isRiskImpact ? '8 + 14 + 17 + 25 + 12 + 8 + 8 + 8 = %100' : '8 × %12,5 = %100'}</div>
      </div>
    </section>

    ${renderRiskCriteriaDrugSection()}
  `;
  renderRiskCriteriaDrugTableOnly();
}

function riskCriteriaOhalPage() {
  renderEqualDistributionDashboard('Risk Analiz Kriterleri Risk Impact');
}

function riskCriteriaEqualPage() {
  renderEqualDistributionDashboard('Risk Analiz Kriterleri Eşit Dağılım');
}

let scenarioComparisonQuery = '';
let scenarioComparisonPageNo = 1;
let scenarioComparisonPageSize = 25;
let scenarioComparisonSort = 'default';
let scenarioComparisonLoading = false;

function renderScenarioComparisonTable() {
  const tableWrap = document.getElementById('scenarioComparisonTableWrap');
  const paginationWrap = document.getElementById('scenarioComparisonPaginationWrap');
  const countBadge = document.getElementById('scenarioComparisonCount');
  if (!tableWrap || !paginationWrap) return;
  let records = getV2Green400Records();
  const query = scenarioComparisonQuery.trim().toLowerCase();
  if (query) records = records.filter(r => [r.generic_name, r.brand_name, r.manufacturer, r.vendor, r.ndc].some(v => String(v || '').toLowerCase().includes(query)));
  records.sort((a, b) => {
    const sa = calculateDrugScenarioTotals(a)[scenarioComparisonSort];
    const sb = calculateDrugScenarioTotals(b)[scenarioComparisonSort];
    return sb - sa;
  });
  const totalPages = Math.max(1, Math.ceil(records.length / scenarioComparisonPageSize));
  scenarioComparisonPageNo = Math.min(scenarioComparisonPageNo, totalPages);
  const start = (scenarioComparisonPageNo - 1) * scenarioComparisonPageSize;
  const rows = records.slice(start, start + scenarioComparisonPageSize);
  if (countBadge) countBadge.textContent = `${records.length} / ${getV2Green400Records().length} İlaç`;
  tableWrap.innerHTML = `<div class="data-table" style="background:#fff; border-radius:12px; border:1.5px solid #bcdcfa; overflow-x:auto;"><table class="dsrds-drug-table" style="min-width:1100px; width:100%;"><thead><tr><th style="width:45px; text-align:center;">#</th><th style="min-width:280px;">İlaç / Etkin Madde & Marka</th><th style="min-width:190px; text-align:center;">Risk Analiz Kriterleri</th><th style="min-width:190px; text-align:center;">Eşit Dağılım</th><th style="min-width:190px; text-align:center;">Risk Impact</th></tr></thead><tbody>${rows.map((r, i) => { const s = calculateDrugScenarioTotals(r); return `<tr class="selectable" onclick="detail('${esc(r.id)}')"><td style="text-align:center; font-weight:700; color:#64748b;">${start + i + 1}</td>${renderDrugCell(r)}${[['default','📊'],['equal','⚖'],['riskImpact','⚡']].map(([key, icon]) => { const tier = getCriteriaRiskTier(s[key]); return `<td style="text-align:center; vertical-align:top;"><div style="display:inline-flex; flex-direction:column; align-items:center; gap:3px; min-width:118px; padding:9px 10px; border-radius:9px; background:${tier.bg}; border:1px solid ${tier.border};"><strong style="font-size:20px; color:${tier.color};">${s[key].toFixed(2)}</strong><span style="font-size:10px; color:${tier.color}; font-weight:800;">${icon} ${tier.label}</span></div></td>`; }).join('')}</tr>`; }).join('')}</tbody></table></div>`;
  paginationWrap.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:16px;"><span style="font-size:12px; color:var(--muted); font-weight:600;">${records.length ? `${start + 1}–${Math.min(start + scenarioComparisonPageSize, records.length)} / ${records.length}` : '0 kayıt'}</span><div style="display:flex; gap:6px; align-items:center;"><button type="button" class="button secondary" style="font-size:11px; padding:6px 12px;" onclick="handleScenarioComparisonPage(${scenarioComparisonPageNo - 1})" ${scenarioComparisonPageNo <= 1 ? 'disabled' : ''}>← Önceki</button><span style="font-size:12px; font-weight:700; padding:0 8px;">${scenarioComparisonPageNo} / ${totalPages}</span><button type="button" class="button secondary" style="font-size:11px; padding:6px 12px;" onclick="handleScenarioComparisonPage(${scenarioComparisonPageNo + 1})" ${scenarioComparisonPageNo >= totalPages ? 'disabled' : ''}>Sonraki →</button></div></div>`;
}

function handleScenarioComparisonSearch(value) { scenarioComparisonQuery = value || ''; scenarioComparisonPageNo = 1; renderScenarioComparisonTable(); }
function handleScenarioComparisonPage(value) { scenarioComparisonPageNo = Math.max(1, Number(value) || 1); renderScenarioComparisonTable(); }
function handleScenarioComparisonPageSize(value) { scenarioComparisonPageSize = Number(value) || 25; scenarioComparisonPageNo = 1; renderScenarioComparisonTable(); }
function handleScenarioComparisonSort(value) { scenarioComparisonSort = ['default', 'equal', 'riskImpact'].includes(value) ? value : 'default'; scenarioComparisonPageNo = 1; renderScenarioComparisonTable(); }

function scenarioComparisonPage() {
  riskCriteriaDrugScoreMode = 'default';
  if (!v2FdaRecordsCache || v2FdaRecordsCache.length < 1500) {
    if (!scenarioComparisonLoading) {
      scenarioComparisonLoading = true;
      ensureV2FdaDataLoaded().then(() => { scenarioComparisonLoading = false; if (location.hash === '#scenarioComparison' || location.hash === '#scenariocomparison') scenarioComparisonPage(); });
    }
  }
  page.innerHTML = header('Senaryo Karşılaştırma', '400 yeşil reçeteli ilacın üç risk senaryosundaki toplam puanlarını karşılaştırın.') + guideBanner('Üç senaryonun sonuçlarını aynı tabloda karşılaştırın.', 'Her ilaç için mevcut model, eşit dağılım ve Risk Impact puanları yan yana gösterilir.', 'Sıralama menüsünden hangi senaryo puanına göre listelemek istediğinizi seçin.') + `<section class="glass panel" style="padding:24px; margin-bottom:24px;"><div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px; margin-bottom:18px;"><div><h2 style="margin:0 0 4px; font-size:19px; font-family:Outfit;">400 İlaç · Senaryo Puan Karşılaştırması <span id="scenarioComparisonCount" class="badge resolved" style="font-size:12px; padding:4px 10px;">Yükleniyor…</span></h2><p style="margin:0; color:var(--muted); font-size:13px;">Aynı ilacın üç dashboarddaki toplam risk değerleri yan yana gösterilir.</p></div><div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;"><input type="text" placeholder="İlaç, üretici veya NDC ara…" value="${esc(scenarioComparisonQuery)}" oninput="handleScenarioComparisonSearch(this.value)" style="height:34px; width:220px; padding:0 10px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12px;"><select onchange="handleScenarioComparisonSort(this.value)" style="height:34px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:11px; font-weight:700;"><option value="default">Mevcut modele göre sırala</option><option value="equal">Eşit dağılıma göre sırala</option><option value="riskImpact">Risk Impact'e göre sırala</option></select><select onchange="handleScenarioComparisonPageSize(this.value)" style="height:34px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:11px; font-weight:700;"><option value="25">25 Kayıt</option><option value="50">50 Kayıt</option><option value="100">100 Kayıt</option><option value="400">Tümü (400)</option></select></div></div><div id="scenarioComparisonTableWrap"><div style="padding:42px; text-align:center;">${scenarioComparisonLoading ? '400 ilaç verisi yükleniyor…' : 'İlaç verisi hazırlanıyor…'}</div></div><div id="scenarioComparisonPaginationWrap"></div></section>`;
  renderScenarioComparisonTable();
}

// AKSİYON ÖNERİSİ SAYFASI
let actionAdvisorDrugId = '';
let actionAdvisorScenario = 'baseline';
let actionAdvisorMethod = 'method1';
let actionAdvisorAiLoading = false;
let actionAdvisorAiText = '';

function getActionAdvisorRecord() {
  const records = getV2Green400Records();
  return records.find(r => String(r.id) === String(actionAdvisorDrugId)) || records[0] || null;
}

function getActionAdvisorScenarioLabel(key) {
  return ({ baseline: 'Baseline', war: 'War', pandemic: 'Pandemic', supplyShock: 'Supply Shock', demandSurge: 'Demand Surge' }[key] || 'Baseline');
}

function getActionAdvisorMethodLabel(key) {
  return ({ method1: 'Method 1 · Weighted', method2: 'Method 2 · Equal Weight', method3: 'Method 3 · Risk Impact' }[key] || 'Method 1 · Weighted');
}

function getActionAdvisorMethodScore(totals, key) {
  return Number(totals[key] || 0);
}

const actionAdvisorDecisions = [
  { code: 'A', name: 'Stock reallocation', description: 'Mevcut stoğun tek seferlik yeniden dağıtımı.' },
  { code: 'B', name: 'Alternative manufacturer', description: 'Alternatif üreticiden tedarik.' },
  { code: 'C', name: 'Emergency import', description: 'İzin süresi dahil edilerek acil ithalat.' }
];

function cleanActionAdvisorMarkdown(value) {
  return String(value || '').replace(/```[\s\S]*?```/g, block => block.replace(/^```[^\n]*\n?/, '').replace(/```$/, '').trim())
    .replace(/\\\[|\\\]|\\\(|\\\)/g, '')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1').replace(/\$([^$\n]+)\$/g, '$1')
    // Groq bazen Markdown vurgusunu satırlar arasında açıp kapatıyor;
    // vurgu belirteçlerini tamamen kaldırıp metin içeriğini koru.
    .replace(/\*\*/g, '').replace(/__/g, '').replace(/(^|[\s(])\*(?=\S)/g, '$1').replace(/\*(?=[\s).,!?:;]|$)/g, '')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '').replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-+]\s+/gm, '• ').replace(/^\s*\*\s+/gm, '• ').trim();
}

function renderActionAdvisorPage() {
  if (!v2FdaRecordsCache || v2FdaRecordsCache.length < 1500) {
    page.innerHTML = header('Aksiyon Önerisi', 'İlaç risk skoruna göre karar destek aksiyonunu inceleyin.') + `<section class="glass panel" style="padding:40px; text-align:center;">400 ilaç verisi yükleniyor…</section>`;
    ensureV2FdaDataLoaded().then(() => { if (location.hash === '#actionadvisor') renderActionAdvisorPage(); });
    return;
  }
  const records = getV2Green400Records();
  if (!actionAdvisorDrugId && records[0]) actionAdvisorDrugId = String(records[0].id);
  const selected = getActionAdvisorRecord();
  if (!selected) {
    page.innerHTML = header('Aksiyon Önerisi', 'İlaç risk skoruna göre karar destek aksiyonunu inceleyin.') + `<section class="glass panel" style="padding:40px; text-align:center;">İlaç verisi bulunamadı.</section>`;
    return;
  }
  const totals = calculateDrugScenarioTotals(selected);
  const scenarioAdditions = { baseline: 0, war: selected.isGreen ? 12 : 8, pandemic: String(selected.shortage_status || '').toLowerCase() === 'current' ? 18 : 7, supplyShock: Number(selected.alternative_manufacturers_count || 0) < 2 ? 15 : 5, demandSurge: 10 };
  const methodKey = ({ method1: 'default', method2: 'equal', method3: 'riskImpact' }[actionAdvisorMethod] || 'default');
  const score = Math.min(100, Number(totals[methodKey] || 0) + Number(scenarioAdditions[actionAdvisorScenario] || 0));
  const tier = getCriteriaRiskTier(score);
  const baseAction = selected.action || 'Rutin Tedarik İzleme: Standart Sipariş Verme Noktası (ROP)';
  const baseDetail = selected.actionDetail || 'Tedarik verileri düzenli izlenmeli ve güvenlik stoğu güncel tutulmalıdır.';
  const scenarioNote = `${getActionAdvisorScenarioLabel(actionAdvisorScenario)} senaryosu · ${getActionAdvisorMethodLabel(actionAdvisorMethod)}. Senaryo puanı seçili yöntemin puanına, senaryo baskısı için gösterge amaçlı ek katsayı uygulanarak gösterilir.`;
  const optionHtml = records.map(r => `<option value="${esc(r.id)}" ${String(r.id) === String(selected.id) ? 'selected' : ''}>${esc(r.generic_name || r.brand_name || r.product_name || r.id)}${r.ndc ? ` · ${esc(r.ndc)}` : ''}</option>`).join('');
  page.innerHTML = header('Aksiyon Önerisi', 'Seçilen ilacın senaryoya göre risk skorunu ve karar destek aksiyonunu birlikte inceleyin.') + guideBanner('İlaç ve senaryo seçerek karar destek çıktısını görüntüleyin.', 'Risk skoru Excel referansındaki eşiklerle sınıflandırılır; öneri mevcut FDA ve yeşil reçete verilerinden üretilir.', 'AI Önerisi İste ile seçili ilacın verilerini dahili Groq modeline gönderip gerekçeli bir ek öneri alın.') + `
    <section class="glass panel action-advisor-controls" style="padding:24px; margin-bottom:18px;">
      <div class="action-advisor-select-grid" style="display:grid; grid-template-columns:1.45fr 1fr 1fr; gap:14px;">
        <label style="display:flex; flex-direction:column; gap:6px; font-size:12px; font-weight:800; color:var(--muted);">İLAÇ
          <select id="actionAdvisorDrug" onchange="handleActionAdvisorDrug(this.value)" style="height:42px; border:1.5px solid #bcd9e7; border-radius:10px; padding:0 12px; font:inherit; color:var(--ink); background:#fff;">${optionHtml}</select>
        </label>
        <label style="display:flex; flex-direction:column; gap:6px; font-size:12px; font-weight:800; color:var(--muted);">SENARYO
          <select id="actionAdvisorScenario" onchange="handleActionAdvisorScenario(this.value)" style="height:42px; border:1.5px solid #bcd9e7; border-radius:10px; padding:0 12px; font:inherit; color:var(--ink); background:#fff;">
            <option value="baseline" ${actionAdvisorScenario === 'baseline' ? 'selected' : ''}>Baseline</option>
            <option value="war" ${actionAdvisorScenario === 'war' ? 'selected' : ''}>War</option>
            <option value="pandemic" ${actionAdvisorScenario === 'pandemic' ? 'selected' : ''}>Pandemic</option>
            <option value="supplyShock" ${actionAdvisorScenario === 'supplyShock' ? 'selected' : ''}>Supply Shock</option>
            <option value="demandSurge" ${actionAdvisorScenario === 'demandSurge' ? 'selected' : ''}>Demand Surge</option>
          </select>
        </label>
        <label style="display:flex; flex-direction:column; gap:6px; font-size:12px; font-weight:800; color:var(--muted);">METHOD
          <select id="actionAdvisorMethod" onchange="handleActionAdvisorMethod(this.value)" style="height:42px; border:1.5px solid #bcd9e7; border-radius:10px; padding:0 12px; font:inherit; color:var(--ink); background:#fff;">
            <option value="method1" ${actionAdvisorMethod === 'method1' ? 'selected' : ''}>Method 1 · Weighted</option>
            <option value="method2" ${actionAdvisorMethod === 'method2' ? 'selected' : ''}>Method 2 · Equal Weight</option>
            <option value="method3" ${actionAdvisorMethod === 'method3' ? 'selected' : ''}>Method 3 · Risk Impact</option>
          </select>
        </label>
      </div>
    </section>
    <section class="action-advisor-card-grid" style="display:grid; grid-template-columns:0.82fr 1.18fr; gap:18px; margin-bottom:18px;">
      <article class="glass panel action-advisor-score-card" style="padding:24px; border:2px solid ${tier.border}; background:linear-gradient(145deg,${tier.bg},#fff);">
        <span style="font-size:11px; font-weight:800; color:var(--muted); text-transform:uppercase;">${esc(getActionAdvisorScenarioLabel(actionAdvisorScenario))} · ${esc(getActionAdvisorMethodLabel(actionAdvisorMethod))} · RİSK SKORU</span>
        <div style="font:800 48px Outfit; color:${tier.color}; margin:12px 0 4px;">${score.toFixed(2)} <small style="font:500 16px 'DM Sans'; color:var(--muted);">/ 100</small></div>
        <span style="display:inline-block; padding:7px 14px; border-radius:20px; background:${tier.bg}; color:${tier.color}; border:1px solid ${tier.border}; font-weight:800;">${tier.label}</span>
        <p style="margin:16px 0 0; color:var(--muted); font-size:12px; line-height:1.6;">${esc(scenarioNote)}</p>
      </article>
      <article class="glass panel action-advisor-action-card" style="padding:24px; background:rgba(255,255,255,.68);">
        <span style="font-size:11px; font-weight:800; color:var(--muted); text-transform:uppercase;">KARAR DESTEK AKSİYONU</span>
        <h2 style="font-size:21px; margin:10px 0 8px; color:#0f2942;">${esc(baseAction)}</h2>
        <p style="margin:0; color:#405873; font-size:14px; line-height:1.65;">${esc(baseDetail)}</p>
        <p style="margin:14px 0 0; color:var(--muted); font-size:11px;">Kaynak: FDA kriz kaydı, yeşil reçete eşleşmesi ve alternatif üretici verileri.</p>
      </article>
    </section>
    <section class="glass panel action-advisor-decisions" style="padding:18px 20px; margin-bottom:18px;">
      <h2 style="margin:0 0 12px; font-size:17px;">Excel müdahale kararları</h2>
      <div class="action-advisor-decision-grid" style="display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px;">
        ${actionAdvisorDecisions.map((d, i) => `<article style="padding:14px; border-radius:12px; background:${['#eff6ff','#f0fdf4','#fff7ed'][i]}; border:1px solid ${['#bfdbfe','#bbf7d0','#fed7aa'][i]};"><b style="display:inline-grid; place-items:center; width:28px; height:28px; border-radius:50%; background:#fff; color:${['#2563eb','#16a34a','#ea580c'][i]}; margin-right:7px;">${d.code}</b><strong>${esc(d.name)}</strong><p style="margin:8px 0 0; color:#52677c; font-size:12px; line-height:1.5;">${esc(d.description)}</p></article>`).join('')}
      </div>
    </section>
    <section class="glass panel action-advisor-ai-card" style="padding:20px; margin-bottom:18px;">
      <div class="action-advisor-ai-head" style="display:flex; justify-content:space-between; gap:12px; align-items:center; flex-wrap:wrap;"><div><h2 style="margin:0 0 4px; font-size:18px;">AI karar desteği</h2><p style="margin:0; color:var(--muted); font-size:12px;">Mevcut risk verileri ve aksiyon önerisi Groq modeline gönderilir.</p></div><button class="button action-advisor-ai-button" type="button" onclick="requestActionAdvisorAI()" ${actionAdvisorAiLoading ? 'disabled' : ''}>${actionAdvisorAiLoading ? '<span class="action-advisor-spinner" aria-hidden="true"></span> Analiz ediliyor…' : '✨ AI Önerisi İste'}</button></div>
      ${actionAdvisorAiLoading ? `<div class="action-advisor-loading" role="status" aria-live="polite"><span class="action-advisor-loading-orbit"><i></i><i></i><i></i></span><div><strong>Analiz ediliyor</strong><p>İlaç risk verileri ve Excel karar seçenekleri değerlendiriliyor…</p></div></div>` : ''}
      ${actionAdvisorAiText ? `<div style="margin-top:16px; padding:16px; border-radius:12px; background:#f0f9ff; border:1px solid #b9def4; color:#294765; white-space:pre-wrap; line-height:1.6; font-size:13px;">${esc(actionAdvisorAiText)}</div>` : ''}
    </section>`;
}

function handleActionAdvisorDrug(value) { actionAdvisorDrugId = value; actionAdvisorAiText = ''; renderActionAdvisorPage(); }
function handleActionAdvisorScenario(value) { actionAdvisorScenario = ['baseline', 'war', 'pandemic', 'supplyShock', 'demandSurge'].includes(value) ? value : 'baseline'; actionAdvisorAiText = ''; renderActionAdvisorPage(); }
function handleActionAdvisorMethod(value) { actionAdvisorMethod = ['method1', 'method2', 'method3'].includes(value) ? value : 'method1'; actionAdvisorAiText = ''; renderActionAdvisorPage(); }
async function requestActionAdvisorAI() {
  const selected = getActionAdvisorRecord();
  if (!selected || actionAdvisorAiLoading) return;
  const totals = calculateDrugScenarioTotals(selected);
  const scenarioAdditions = { baseline: 0, war: selected.isGreen ? 12 : 8, pandemic: String(selected.shortage_status || '').toLowerCase() === 'current' ? 18 : 7, supplyShock: Number(selected.alternative_manufacturers_count || 0) < 2 ? 15 : 5, demandSurge: 10 };
  const baseMethodKey = ({ method1: 'default', method2: 'equal', method3: 'riskImpact' }[actionAdvisorMethod] || 'default');
  const score = Math.min(100, Number(totals[baseMethodKey] || 0) + Number(scenarioAdditions[actionAdvisorScenario] || 0));
  const tier = getCriteriaRiskTier(score);
  actionAdvisorAiLoading = true;
  renderActionAdvisorPage();
  const decisionDefinitions = actionAdvisorDecisions.map(d => `${d.code}: ${d.name} — ${d.description}`).join('; ');
  const prompt = `Seçili ilaç için kısa ve uygulanabilir bir tedarik risk aksiyonu geliştir. İlaç: ${selected.generic_name || selected.brand_name || selected.product_name || 'Bilinmiyor'}; NDC: ${selected.ndc || 'Bilinmiyor'}; Senaryo: ${getActionAdvisorScenarioLabel(actionAdvisorScenario)}; Method: ${getActionAdvisorMethodLabel(actionAdvisorMethod)}; Risk skoru: ${score.toFixed(2)}/100 (${tier.label}); FDA kriz durumu: ${selected.shortage_status || 'Bilinmiyor'}; sıkıntı nedeni: ${selected.shortage_reason || selected.reasonText || 'Bilinmiyor'}; alternatif üretici sayısı: ${selected.alternative_manufacturers_count ?? 'Bilinmiyor'}; mevcut sistem aksiyonu: ${selected.action || 'Yok'}; mevcut detay: ${selected.actionDetail || 'Yok'}. Excel müdahale seçenekleri: ${decisionDefinitions}. Yanıtı bu A/B/C kararlarını doğru anlamlarıyla kullanarak hazırla; Türkçe, 3 maddede öncelik, gerekçe ve izlenecek göstergeyi yaz. Verilmeyen bilgiyi uydurma.`;
  try {
    const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: prompt }] }) });
    const data = await response.json();
    actionAdvisorAiText = cleanActionAdvisorMarkdown(data.answer || data.message || 'AI önerisi alınamadı.');
  } catch { actionAdvisorAiText = 'AI servisine şu anda ulaşılamadı.'; }
  actionAdvisorAiLoading = false;
  renderActionAdvisorPage();
}

// 7. YÖNLENDİRİCİ (ROUTER) & ETKİLEŞİMLER
// ==========================================================================
const routes = {
  dashboard,
  explorer,
  shortagesv2: shortagePageV2,
  riskcriteria: riskCriteriaPage,
  riskcriteriaequal: riskCriteriaEqualPage,
  riskcriteriaohal: riskCriteriaOhalPage,
  scenariocomparison: scenarioComparisonPage,
  actionadvisor: renderActionAdvisorPage,
  suppliers: supplierPage,
  comparison,
  datasets: () => recordsPage('datasets'),
  eda,
  sources,
  logistics: logisticsPage,
  simulator: simulatorPage
};

function router() {
  const name = location.hash.slice(1) || 'dashboard';
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.page === name));
  (routes[name] || dashboard)();
  window.scrollTo(0, 0);
  syncSearchPlaceholder();
  setSidebarOpen(false);
}

document.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go) location.hash = go.dataset.go;
});
window.addEventListener('hashchange', router);

// Mobil menü kontrolü
const sidebarEl = document.querySelector('.sidebar');
const overlayEl = document.querySelector('#sidebarOverlay');
const mobileBtnEl = document.querySelector('.mobile-menu');
const closeBtnEl = document.querySelector('#sidebarClose');

const setSidebarOpen = (open) => {
  if (!sidebarEl) return;
  sidebarEl.classList.toggle('open', open);
  if (overlayEl) overlayEl.classList.toggle('active', open);
  document.body.style.overflow = (open && window.innerWidth <= 900) ? 'hidden' : '';
};

mobileBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  setSidebarOpen(!sidebarEl?.classList.contains('open'));
});

closeBtnEl?.addEventListener('click', () => setSidebarOpen(false));
overlayEl?.addEventListener('click', () => setSidebarOpen(false));
document.querySelectorAll('.sidebar a').forEach(link => link.addEventListener('click', () => setSidebarOpen(false)));

// Chatbot desteği
const chat = document.querySelector('#chat');
const toggleChat = () => chat.classList.toggle('hidden');
document.querySelector('#chatFloat').onclick = toggleChat;
document.querySelector('#chatClose').onclick = () => chat.classList.add('hidden');
const chatHistory = [];
document.querySelector('#chatForm').onsubmit = async e => {
  e.preventDefault();
  const input = document.querySelector('#chatInput');
  const content = input.value.trim();
  if (!content) return;
  const messages = document.querySelector('#chatMessages');
  messages.insertAdjacentHTML('beforeend', `<p class="user-message">${esc(content)}</p>`);
  chatHistory.push({ role: 'user', content });
  input.value = '';
  try {
    const r = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: chatHistory })
    });
    const d = await r.json();
    const answer = d.answer || d.message;
    messages.insertAdjacentHTML('beforeend', `<p class="assistant-message">${esc(answer)}</p>`);
    chatHistory.push({ role: 'assistant', content: answer });
  } catch {
    messages.insertAdjacentHTML('beforeend', '<p class="assistant-message">Şu anda yanıt alınamadı.</p>');
  }
  messages.scrollTop = messages.scrollHeight;
};

// Üst arama çubuğu kontrolü
function setupGlobalSearch() {
  const input = document.querySelector('#globalSearch');
  const btn = document.querySelector('#globalSearchBtn');
  if (!input || !btn) return;

  const triggerSearch = () => {
    const q = input.value.trim();
    const hash = (location.hash.slice(1) || 'dashboard');
    if (hash === 'explorer') {
      state.query = q; state.page = 1; recordsPage('explorer');
    } else if (hash === 'datasets') {
      state.query = q; state.page = 1; recordsPage('datasets');
    } else if (hash === 'shortages') {
      shortagePage(q, document.querySelector('#shortageStatus')?.value || '');
    } else if (hash === 'shortagesv2') {
      currentShortageV2Query = q;
      currentShortageV2Page = 1;
      shortagePageV2();
    } else if (hash === 'suppliers') {
      supplierPage(q);
    } else if (hash === 'demand') {
      demandPage(q);
    } else {
      state.query = q; state.page = 1; location.hash = '#explorer';
    }
  };

  btn.onclick = triggerSearch;
  input.onkeydown = e => { if (e.key === 'Enter') triggerSearch(); };
}

function syncSearchPlaceholder() {
  const input = document.querySelector('#globalSearch');
  if (!input) return;
  const hash = (location.hash.slice(1) || 'dashboard');
  if (hash === 'shortagesv2') input.placeholder = 'Tüm ilaçlarda ara (İlaç, etken madde, marka, NDC…)';
  else if (hash === 'shortages') input.placeholder = 'FDA Tedarik Sıkıntılarında ara (İlaç, marka, NDC…)';
  else if (hash === 'suppliers') input.placeholder = 'Sözleşmelerde tedarikçi veya ilaç ara…';
  else if (hash === 'demand') input.placeholder = 'Talep ve fiyat verilerinde ara…';
  else input.placeholder = 'İlaç, jenerik ad, marka veya NDC ara…';
}

// Tablo sıralama desteği
document.addEventListener('click', e => {
  const th = e.target.closest('th');
  if (!th) return;
  const table = th.closest('table');
  if (!table) return;
  const tbody = table.querySelector('tbody');
  if (!tbody) return;

  const ths = Array.from(th.parentNode.children);
  const colIndex = ths.indexOf(th);
  const isAsc = th.classList.contains('sort-asc');

  ths.forEach(h => {
    h.classList.remove('sort-asc', 'sort-desc');
    const icon = h.querySelector('.sort-icon');
    if (icon) icon.remove();
  });

  const dir = isAsc ? -1 : 1;
  th.classList.add(isAsc ? 'sort-desc' : 'sort-asc');
  th.insertAdjacentHTML('beforeend', `<span class="sort-icon">${isAsc ? '▾' : '▴'}</span>`);

  const rows = Array.from(tbody.querySelectorAll('tr'));
  rows.sort((a, b) => {
    let aText = (a.children[colIndex]?.textContent || '').trim();
    let bText = (b.children[colIndex]?.textContent || '').trim();
    let aClean = aText.replace(/[\$₺€,%]/g, '');
    let bClean = bText.replace(/[\$₺€,%]/g, '');
    let aNum = parseFloat(aClean);
    let bNum = parseFloat(bClean);
    if (!isNaN(aNum) && isFinite(aClean) && !isNaN(bNum) && isFinite(bClean)) {
      return (aNum - bNum) * dir;
    }
    return aText.localeCompare(bText, 'tr', { numeric: true, sensitivity: 'base' }) * dir;
  });
  rows.forEach(r => tbody.appendChild(r));
});

setupGlobalSearch();
router();
