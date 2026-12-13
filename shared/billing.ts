export const freeMonthlyGenerationMinutes=5;

export const billingPlans = {
  'web-creator': {name:'Web Creator', rupees:499, minutes:120, product:'web'},
  'web-studio': {name:'Web Studio', rupees:999, minutes:300, product:'web'},
  'plugin-editor': {name:'Plugin Editor', rupees:670, minutes:120, product:'plugin'},
  'plugin-creator': {name:'Plugin Creator', rupees:950, minutes:300, product:'plugin'},
  'plugin-studio': {name:'Plugin Studio', rupees:2400, minutes:600, product:'plugin'},
} as const;

export type BillingPlan = keyof typeof billingPlans;
