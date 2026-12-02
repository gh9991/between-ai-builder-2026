// Interface language of the company page: Chinese (default) or English. Every visible string is written in place as
// t('中文', 'English'), so each Chinese text sits next to its English one. Chosen by ?lang=zh|en or remembered from the
// last choice (localStorage); switching reloads the page, because the views write their labels when they are built.
const KEY = 'between.company.lang';
const asked = new URLSearchParams(location.search).get('lang');
let saved = null;
try { saved = localStorage.getItem(KEY); } catch { /* storage blocked: Chinese, or whatever the URL says */ }
export const lang = (asked === 'en' || asked === 'zh' ? asked : saved) === 'en' ? 'en' : 'zh';
if (asked === lang) try { localStorage.setItem(KEY, lang); } catch { /* not remembered */ }
export const EN = lang === 'en';
export const t = (zh, en) => (EN ? en : zh);
/** English word for a count: pl(1, 'record') = 'record', pl(3, 'record') = 'records'. */
export const pl = (n, one, many = one + 's') => (n === 1 ? one : many);

/** Reload in the other language, keeping the given query parameters (view, day, sel). */
export function switchLang(next, params) {
  try { localStorage.setItem(KEY, next); } catch { /* the URL still carries it */ }
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') q.set(k, v);
  q.set('lang', next);
  location.search = '?' + q.toString();
}
