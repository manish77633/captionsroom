'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {refreshGenerationUsage,usageChanged,usageChannel} from './generation-notify';
import { useEffect,useState } from 'react';
import { ThemeProvider } from './theme';
export function Providers({children}:{children:React.ReactNode}) {
  const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false}}}));
  useEffect(()=>{
    if(typeof BroadcastChannel==='undefined') return;
    const channel=new BroadcastChannel(usageChannel);
    channel.onmessage=event=>{if(event.data===usageChanged) void refreshGenerationUsage(client);};
    return ()=>channel.close();
  },[client]);
  return <QueryClientProvider client={client}><ThemeProvider>{children}</ThemeProvider></QueryClientProvider>;
}
