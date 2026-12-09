const compactMinutes=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
const detailedMinutes=new Intl.NumberFormat(undefined,{minimumFractionDigits:1,maximumFractionDigits:2});

export function formatGenerationMinutes(seconds:number,showDecimal=true) {
  return (showDecimal?detailedMinutes:compactMinutes).format((seconds ?? 0)/60)+' min';
}
