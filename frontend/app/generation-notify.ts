import type {QueryClient} from '@tanstack/react-query';

export const usageChannel='captionroom-generation-usage';
export const usageChanged='generation-recorded';

export function refreshGenerationUsage(client:QueryClient) {
  return Promise.all([['account'],['account-activity'],['admin']].map(queryKey=>client.invalidateQueries({queryKey})));
}

export function notifyGenerationUsage(client:QueryClient) {
  void refreshGenerationUsage(client);
  if(typeof BroadcastChannel==='undefined') return;
  const channel=new BroadcastChannel(usageChannel);
  channel.postMessage(usageChanged);
  channel.close();
}
