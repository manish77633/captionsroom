'use client';

import {useEffect,useRef,useState} from 'react';

type Recognition={
  lang:string;
  onresult:((event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;
  onend:(()=>void)|null;
  onerror:(()=>void)|null;
  start:()=>void;
  abort:()=>void;
};

export function AccentCommand({onApply}:{onApply:(command:string)=>string}){
  const recognition=useRef<Recognition|null>(null);
  const [command,setCommand]=useState('');
  const [status,setStatus]=useState('');
  const [listening,setListening]=useState(false);
  useEffect(()=>()=>recognition.current?.abort(),[]);
  function listen(){
    const browser=window as Window&{
      SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition;
    };
    const Recognition=browser.SpeechRecognition??browser.webkitSpeechRecognition;
    if(!Recognition){setStatus('Microphone transcription is unavailable in this browser. Type the command below.');return;}
    const session=new Recognition();
    recognition.current=session;
    session.lang='hi-IN';
    session.onresult=event=>setCommand(event.results[0]?.[0]?.transcript??'');
    session.onerror=()=>setStatus('Could not transcribe the microphone. You can type the command.');
    session.onend=()=>{recognition.current=null;setListening(false);};
    try{session.start();setListening(true);setStatus('Listening…');}
    catch{setStatus('Could not start the microphone.');}
  }
  return <form className="accent-command" onSubmit={event=>{event.preventDefault();setStatus(onApply(command));}}>
    <label>Accent command<input value={command} onChange={event=>setCommand(event.target.value)} placeholder="Aman top left 12%" maxLength={240}/></label>
    <div className="row">
      <button type="button" onClick={()=>listening?recognition.current?.abort():listen()}>{listening?'Stop microphone':'Use microphone'}</button>
      <button type="submit" disabled={!command.trim()}>Apply command</button>
    </div>
    {status && <p className="hint" role="status">{status}</p>}
  </form>;
}
