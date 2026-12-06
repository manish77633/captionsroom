export const financeMedia = Array.from({length:7}, (_,index)=>({
  id: 'finance-'+index,
  slot: 'template-'+(index+1),
  type:'video',
  src:'/videos/finance-'+index+'.mp4',
  poster:'/videos/finance-'+index+'.webp',
  credit:'User supplied Mr Finance sample',
  license:'Supplied for this project',
  w:720,h:1280,duration:8,
}));

