import { EditorSelect } from './editor-select';
import {fonts,templates,type Style} from '../../../shared/editor';
import {Measurement,Section} from './text-inspector';

type Settings=NonNullable<Style['risingWords']>;
const preset=templates['Rising Words, 2 lines'];

export function RisingWordsControls({style,settings,onChange}:{
  style:Style;settings:Settings;onChange:(patch:Partial<Style>)=>void;
}){
  const change=(patch:Partial<Settings>)=>onChange({risingWords:{...settings,...patch}});
  const measure=(key:'angle'|'tracking'|'rise'|'scale'|'blur'|'duration'|'hold',label:string,min:number,max:number,unit?:string,multiplier=1)=>
    <Measurement label={label} unit={unit} value={settings[key]*multiplier} min={min} max={max}
      onChange={value=>change({[key]:value/multiplier})} onReset={()=>change({[key]:preset.risingWords[key]})}/>;
  return <div className="text-inspector" aria-label="Rising Words settings">
    <Section tab="layout" title="Layout and type">
      <label className="text-control">Lines per block<EditorSelect value={settings.lines}
        onChange={event=>change({lines:event.target.value==='1'?1:2})}><option value="1">1</option><option value="2">2</option></EditorSelect></label>
      <label className="text-control">Font family<EditorSelect value={style.font}
        onChange={event=>onChange({font:event.target.value as Style['font'],fontWeight:null})}>
        {fonts.map(font=><option key={font}>{font}</option>)}
      </EditorSelect></label>
      <div className="text-segment" role="group" aria-label="Typeface">
        <button type="button" aria-pressed={style.italic} onClick={()=>onChange({italic:!style.italic})}>Italic</button>
        <button type="button" aria-pressed={style.bold} onClick={()=>onChange({bold:!style.bold,fontWeight:null})}>Bold</button>
        <button type="button" aria-pressed={style.textCase==='uppercase'} onClick={()=>onChange({textCase:style.textCase==='uppercase'?'original':'uppercase'})}>ALL CAPS</button>
      </div>
      <Measurement label="Font size" unit="% width" value={style.size} min={2} max={14}
        onChange={size=>onChange({size})} onReset={()=>onChange({size:preset.size})}/>
      {measure('tracking','Letter spacing',-.12,.2,'em')}
      <Measurement label="Line height" value={style.lineSpacing??preset.lineSpacing} min={.8} max={2}
        onChange={lineSpacing=>onChange({lineSpacing})} onReset={()=>onChange({lineSpacing:preset.lineSpacing})}/>
      <Measurement label="Vertical position" unit="%" value={style.y*100} min={5} max={95}
        onChange={value=>onChange({y:value/100})} onReset={()=>onChange({y:preset.y})}/>
    </Section>
    <Section tab="colors" title="Fill and spotlight">
      <label className="text-control">Fill type<EditorSelect value={settings.fill}
        onChange={event=>change({fill:event.target.value==='solid'?'solid':'gradient'})}><option value="solid">Solid</option><option value="gradient">Gradient</option></EditorSelect></label>
      <label className="text-control">Colour 1<input type="color" value={style.color} onChange={event=>onChange({color:event.target.value})}/></label>
      {settings.fill==='gradient' && <>
        <label className="text-control">Colour 2<input type="color" value={settings.color2} onChange={event=>change({color2:event.target.value})}/></label>
        {measure('angle','Gradient angle',0,360,'°')}
      </>}
      <label className="text-control">Shadow<input type="checkbox" checked={settings.shadow} onChange={event=>change({shadow:event.target.checked})}/></label>
      <label className="text-control">Spotlight<input type="checkbox" checked={settings.spotlight} onChange={event=>change({spotlight:event.target.checked})}/></label>
    </Section>
    <Section tab="motion" title="Word motion">
      {measure('rise','Rise distance',0,2,'em')}
      {measure('scale','Start scale',30,150,'%',100)}
      {measure('blur','Start blur',0,12,'px')}
      {measure('duration','Word duration',80,1500,'ms',1000)}
      {measure('hold','Hold before exit',0,3000,'ms',1000)}
    </Section>
  </div>;
}
