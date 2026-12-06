const consonants:Record<string,string>={
  क:'k',ख:'kh',ग:'g',घ:'gh',ङ:'ng',च:'ch',छ:'chh',ज:'j',झ:'jh',ञ:'ny',
  ट:'t',ठ:'th',ड:'d',ढ:'dh',ण:'n',त:'t',थ:'th',द:'d',ध:'dh',न:'n',
  प:'p',फ:'ph',ब:'b',भ:'bh',म:'m',य:'y',र:'r',ल:'l',व:'v',श:'sh',ष:'sh',स:'s',ह:'h',
  ळ:'l',ऴ:'l',ऱ:'r',ऩ:'n',ॸ:'d',ॹ:'zh',ॺ:'y',ॻ:'g',ॼ:'j',ॾ:'d',ॿ:'b',
};
const vowels:Record<string,string>={
  अ:'a',आ:'a',इ:'i',ई:'i',उ:'u',ऊ:'oo',ऋ:'ri',ॠ:'ri',ऌ:'li',ॡ:'li',ए:'e',ऐ:'ai',ओ:'o',औ:'au',
  ऍ:'e',ऎ:'e',ऑ:'o',ऒ:'o',ॲ:'a',ॳ:'a',ॴ:'a',ॵ:'o',ॶ:'u',ॷ:'oo',
  'ा':'a','ि':'i','ी':'i','ु':'u','ू':'oo','ृ':'ri','े':'e','ै':'ai','ो':'o','ौ':'au','ॅ':'e','ॉ':'o',
  'ॄ':'ri','ॢ':'li','ॣ':'li','ॆ':'e','ॊ':'o','ऺ':'a','ऻ':'o','ॏ':'aw','ॕ':'e','ॖ':'u','ॗ':'oo',
};
const nukta:Record<string,string>={क:'q',ख:'kh',ग:'gh',ज:'z',ड:'r',ढ:'rh',फ:'f',य:'y'};
const familiar:Record<string,string>={
  अपना:'apna',अपने:'apne',अपनी:'apni',वह:'woh',यह:'yeh',वो:'woh',वहाँ:'wahan',यहाँ:'yahan',
  मैं:'main',में:'mein',हूँ:'hoon',हैं:'hain',नहीं:'nahi',नही:'nahi',रही:'rahi',रहे:'rahe',
  रहा:'raha',और:'aur',करना:'karna',करने:'karne',करता:'karta',करती:'karti',खरीदने:'kharidne',
  चाहिए:'chahiye',क्यों:'kyun',थोड़ा:'thoda',अच्छा:'achha',सपना:'sapna',प्रिय:'priya',
};

export function romanizeHindi(text:string){
  return text.replace(/\p{Script=Devanagari}(?:[\u200c\u200d]*\p{Script=Devanagari})*|[।॥]/gu,source=>{
    const original=source.normalize('NFC');
    if(Object.hasOwn(familiar,original)) return familiar[original];
    const chars=[...original.normalize('NFD').replace(/[\u200c\u200d]/gu,'')];
    let output='';
    for(let i=0;i<chars.length;i++){
      const letter=chars[i],next=chars[i+1];
      if(Object.hasOwn(consonants,letter)){
        output+=next==='़'?(nukta[letter]??consonants[letter]):consonants[letter];
        if(next==='़') i++;
        const mark=chars[i+1];
        if(mark==='्') i++;
        else if(mark && Object.hasOwn(vowels,mark) && /\p{Mark}/u.test(mark)){
          output+=vowels[mark];
          i++;
        }else if(mark || i===0) output+='a';
      }else if(Object.hasOwn(vowels,letter)) output+=vowels[letter];
      else if(letter==='ं' || letter==='ँ') output+='n';
      else if(letter==='ः') output+='h';
      else if(letter==='ॐ') output+='om';
      else if(letter>='०' && letter<='९') output+=String(letter.charCodeAt(0)-0x966);
      else if(letter==='।' || letter==='॥') output+='.';
      else if(!/\p{Mark}/u.test(letter)) output+=letter;
    }
    return output;
  });
}
