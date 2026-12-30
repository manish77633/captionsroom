import { EditorSelect } from './editor-select';
import {captionFontFaces,captionFontWeight,fontFaces,fonts,templates,type Style} from '../../../shared/editor';
import {Measurement,Section} from './text-inspector';

type Glass=NonNullable<Style['glass']>;
type NumericGlassField={[Key in keyof Glass]:Glass[Key] extends number?Key:never}[keyof Glass];
const preset=templates['Liquid Glass'];

export function LiquidGlassControls({style,glass,onChange}:{style:Style;glass:Glass;onChange:(patch:Partial<Style>)=>void}){
  const change=(patch:Partial<Glass>)=>onChange({glass:{...glass,...patch}});
  const measure=(key:NumericGlassField,label:string,min:number,max:number,unit:string,multiplier=1)=>
    <Measurement label={label} unit={unit} value={glass[key]*multiplier} min={min} max={max}
      onChange={value=>change({[key]:value/multiplier})} onReset={()=>change({[key]:preset.glass[key]})}/>;
  return <div className="text-inspector" aria-label="Liquid Glass settings">
    <Section tab="effects" title="Glass box">
      <label className="text-control">Box colour<input type="color" value={glass.color} onChange={event=>change({color:event.target.value})}/></label>
      {measure('opacity','Box opacity',0,100,'%',100)}
      {measure('blur','Backdrop blur',0,40,'px')}
      {measure('radius','Corner radius',0,2,'em')}
      {measure('paddingY','Vertical padding',0,1,'em')}
      {measure('paddingX','Horizontal padding',0,2,'em')}
      {measure('edge','Edge highlight',0,100,'%',100)}
      <label className="text-control">Sheen<input type="checkbox" checked={glass.sheen} onChange={event=>change({sheen:event.target.checked})}/></label>
      <label className="text-control">Box shadow<input type="checkbox" checked={glass.shadow} onChange={event=>change({shadow:event.target.checked})}/></label>
    </Section>
    <Section tab="fonts" title="Text">
      <label className="text-control">Font family<EditorSelect value={style.font} onChange={event=>{
        const font=event.target.value as Style['font'];
        onChange({font,fontWeight:captionFontWeight(style,font)});
      }}>{fonts.map(font=><option key={font}>{font}</option>)}</EditorSelect></label>
      <label className="text-control">Font weight<EditorSelect value={captionFontWeight(style)} onChange={event=>{
        const fontWeight=Number(event.target.value) as keyof typeof fontFaces;
        onChange({fontWeight,bold:fontWeight>=700});
      }}>{captionFontFaces(style.font).map(weight=><option key={weight} value={weight}>{fontFaces[weight]} · {weight}</option>)}</EditorSelect></label>
      <div className="text-segment" role="group" aria-label="Text style">
        <button type="button" aria-pressed={style.italic} onClick={()=>onChange({italic:!style.italic})}>Italic</button>
        <button type="button" aria-pressed={style.textCase==='uppercase'} onClick={()=>onChange({textCase:style.textCase==='uppercase'?'original':'uppercase'})}>ALL CAPS</button>
      </div>
      <Measurement label="Font size" unit="% width" value={style.size} min={2} max={14} onChange={size=>onChange({size})} onReset={()=>onChange({size:preset.size})}/>
      {measure('tracking','Letter spacing',-.12,.2,'em')}
      <label className="text-control">Upcoming colour<input type="color" value={glass.upcoming} onChange={event=>change({upcoming:event.target.value})}/></label>
      {measure('upcomingStrength','Upcoming strength',0,100,'%',100)}
      <label className="text-control">Spoken colour<input type="color" value={style.color} onChange={event=>onChange({color:event.target.value})}/></label>
    </Section>
    <Section tab="layout" title="Timing and position">
      {measure('light','Word light-up time',40,1500,'ms',1000)}
      {measure('hold','Hold before switching',0,3000,'ms',1000)}
      {measure('fade','Box fade',0,600,'ms',1000)}
      <Measurement label="Vertical position" unit="%" value={style.y*100} min={5} max={95}
        onChange={value=>onChange({y:value/100})} onReset={()=>onChange({y:preset.y})}/>
    </Section>
  </div>;
}
