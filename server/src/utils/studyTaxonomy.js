const categories = require('../constants/studyCategories.json');
const normalize = value => String(value || '').normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g,'').trim().replace(/\s+/g, ' ').toLowerCase();
const semantic = value => normalize(value).replace(/[أإآ]/g, 'ا').replace(/[\u064b-\u065f\u0640]/g, '');
const phrase = value => value.split(/\s+/).map(word=>word.replace(/^ال/,'')).join(' ');
const rules = categories.map(row=>({...row, terms:row.terms.map(term=>{
  const needle=semantic(term);
  return {needle, english:/^[a-z]/.test(needle) ? new RegExp(`\\b${needle}`) : null, phrase:needle.includes(' ') ? phrase(needle) : null};
})}));
function categoryFor(name, override) {
  if (categories.some(row => row.key === override)) return override;
  const text = semantic(name).replace(/^(?:الفلسفة|العلوم|الاداب|الماجستير|الدكتوراه|البكالوريوس) في\s+/, '');
  // Match word starts rather than arbitrary substrings: تطبيق is not طب,
  // international is not art, and الرياضيات is not الرياضة.
  if (/(رياضيات|mathematics)/i.test(text)) return 'science';
  const tokens=text.split(/[\s،,()\/\-]+/);
  const bareTokens=tokens.map(word=>word.replace(/^ال/,''));
  const phraseText=phrase(text);
  return rules.find(row => row.terms.some(({needle,english,phrase:part}) => {
    if (needle === 'طب') return tokens.some(word => /^(ال)?طب(ي|ية)?$/.test(word));
    if (english) return english.test(text);
    if (part) return phraseText.includes(part);
    return tokens.some(word=>word.startsWith(needle)) || bareTokens.some(word=>word.startsWith(needle));
  }))?.key || 'other';
}
function fieldGroups(rows, extraNames = []) {
  const groups = new Map();
  const explicit = new Set();
  for (const row of [...rows].sort((a,b)=>String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))).concat(extraNames.map(name => ({name})))) {
    if (!row.name) continue;
    const key = normalize(row.name);
    const group = groups.get(key) || {name:row.name, aliases:[], categoryKey:categoryFor(row.name,row.categoryKey)};
    if (!group.aliases.includes(row.name)) group.aliases.push(row.name);
    if (row.categoryKey && !explicit.has(key)) {group.categoryKey = categoryFor(row.name,row.categoryKey); explicit.add(key);}
    groups.set(key,group);
  }
  return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'ar'));
}
module.exports = { categories, normalize, categoryFor, fieldGroups };
