// General-purpose Nova-3 batch codes, including regional variants.
// Use one code per equivalent spelling (for example zh-CN and zh-Hans).
export const deepgramLanguages=[
  'ab','ady','af','af-ZA','ak','sq','am',
  'ar','ar-AE','ar-SA','ar-QA','ar-KW','ar-SY','ar-LB','ar-PS','ar-JO','ar-EG',
  'ar-SD','ar-TD','ar-MA','ar-DZ','ar-TN','ar-IQ','ar-IR',
  'hy','as','as-IN','az','eu','be','bn','brx','bs','bg','ca','ckb',
  'zh-HK','zh-Hans','zh-Hant','hr','cs','cs-CZ','da','da-DK','dv','nl','mhr',
  'en-US','en-AU','en-GB','en-IN','en-NZ','en-CA','et','fi','nl-BE','fr','fr-CA',
  'gl','ka','ka-GE','de','de-DE','de-AT','de-CH','el','gu','gu-IN','ha','he','hu',
  'is','is-IS','id','it','ja','kbd','kab','kln','kn','ks','kk','kk-KZ','rw','kok',
  'ko','ko-KR','ky','lv','lt','lg','luo','mk','ms','ml','mr','mn','ne','kmr','no',
  'or','ps','ps-AF','fa','pl','pt','pt-BR','pt-PT','pa','pa-IN','ro','ru','sat',
  'sr','sd','si','sk','sl','nr','es','es-419','sw','sv','sv-SE','tl','dav','ta',
  'te','th','th-TH','tn','tr','tr-TR','uk','ur','ug','uz','uz-UZ','ve','vi','cy','fy','xh','yo','zu',
] as const;

const names=new Intl.DisplayNames(['en'],{type:'language'});
const labels:Partial<Record<(typeof deepgramLanguages)[number],string>>={
  'zh-HK':'Chinese (Cantonese, Traditional)',
  'zh-Hans':'Chinese (Mandarin, Simplified)',
  'zh-Hant':'Chinese (Mandarin, Traditional)',
  'nl-BE':'Flemish',
  mhr:'Eastern Mari',
  tl:'Tagalog',
};

export const transcriptionLanguageOptions=deepgramLanguages
  .map(code=>({code,label:labels[code]??names.of(code)??code}))
  .sort((a,b)=>a.label.localeCompare(b.label,'en'));
