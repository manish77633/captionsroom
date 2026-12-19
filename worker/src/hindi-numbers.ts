import {romanizeHindi} from '../../shared/roman-hindi.js';

const cardinals=[
  'शून्य एक दो तीन चार पाँच छह सात आठ नौ',
  'दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस',
  'बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस',
  'तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस',
  'चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास',
  'पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ',
  'साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर',
  'सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी',
  'अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी',
  'नब्बे इक्यानवे बानवे तिरानवे चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे',
].join(' ').split(' ');

export const hindiToken=(value:string)=>romanizeHindi(value).toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,'');
const numbers=new Map<string,number>();
cardinals.forEach((word,value)=>{
  numbers.set(word,value);
  numbers.set(hindiToken(word),value);
});
for(const [value,aliases] of [
  [3,'teen'],[4,'chaar'],[5,'panch paanch'],[6,'chhah chhe'],[7,'saat'],
  [8,'aath'],[10,'das'],[15,'pandrah'],[19,'unnis unees'],[20,'bees'],
  [30,'tees'],[35,'paintis paintees'],[40,'chaalis'],[50,'pachaas'],[60,'saath'],[80,'assi'],[98,'atthanave atthanvey'],
] as const){
  for(const alias of aliases.split(' ')) numbers.set(alias,value);
}

const scales=new Map<string,bigint>([
  ['sau',100n],['hazaar',1000n],['hazar',1000n],['lakh',100_000n],['laakh',100_000n],
  ['karod',10_000_000n],['karor',10_000_000n],['crore',10_000_000n],['arab',10n**9n],
  ['kharab',10n**11n],['neel',10n**13n],['nil',10n**13n],['padma',10n**15n],['shankh',10n**17n],
  ['सौ',100n],['हजार',1000n],['हज़ार',1000n],['लाख',100_000n],['करोड़',10_000_000n],
  ['अरब',10n**9n],['खरब',10n**11n],['नील',10n**13n],['पद्म',10n**15n],['शंख',10n**17n],
]);
const scaleFor=(word:string)=>scales.get(word.normalize('NFC'))??scales.get(hindiToken(word));
const scalarFor=(word:string)=>{
  const token=hindiToken(word);
  const value=numbers.get(word)??numbers.get(token);
  return /^\d+$/.test(token)?BigInt(token):value===undefined?undefined:BigInt(value);
};
const decimal=(word:string)=>['dashamlav','dashamalaav','decimal','point'].includes(hindiToken(word)) || word==='दशमलव';
const negative=(word:string|undefined)=>word!==undefined && ['minus','mainas','ऋण'].includes(word.toLowerCase());
export const isHindiNumber=(word:string)=>scalarFor(word)!==undefined || scaleFor(word)!==undefined || decimal(word) || negative(word);

function parseInteger(words:string[]){
  let total=0n, pending:bigint|undefined, lastScale:bigint|undefined;
  for(const word of words){
    const scale=scaleFor(word);
    if(scale!==undefined){
      if(lastScale!==undefined && scale>=lastScale) return;
      total+=(pending??1n)*scale;
      pending=undefined;
      lastScale=scale;
      continue;
    }
    const number=scalarFor(word);
    if(number===undefined || pending!==undefined) return;
    pending=number;
  }
  return total+(pending??0n);
}

export function parseHindiNumber(words:string[]):string|undefined{
  if(!words.length) return;
  if(negative(words[0])){
    const amount=parseHindiNumber(words.slice(1));
    return amount===undefined?undefined:'-'+amount;
  }
  if(words.length>=7){
    const digits=words.map(scalarFor);
    if(digits.every(digit=>digit!==undefined && digit<10n)) return digits.join('');
  }
  const dot=words.findIndex(decimal);
  if(dot<0) return parseInteger(words)?.toString();
  const whole=parseInteger(words.slice(0,dot));
  const parts=words.slice(dot+1).map(word=>scalarFor(word));
  if(whole===undefined || !parts.length || parts.some(part=>part===undefined)) return;
  return whole+'.'+parts.join('');
}
