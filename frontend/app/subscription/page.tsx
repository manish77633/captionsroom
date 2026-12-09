import { BillingScreen } from './screen';

const tabs = ['overview','web','plugin','payment','billing'] as const;

export default async function Subscription({ searchParams }: { searchParams: Promise<{tab?: string}> }) {
  const requested = (await searchParams).tab;
  return <BillingScreen tab={tabs.find(tab => tab === requested) ?? 'overview'} />;
}
