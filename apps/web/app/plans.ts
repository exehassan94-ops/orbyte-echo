// Display copy of version 1, checked against the billing migration.
export const plans = [
  {
    name: 'Basic',
    price: 399,
    interval: 'month',
    assistants: 1,
    leads: 1000,
    campaigns: 3,
    members: 1,
    minutes: 10,
    advanced: false,
  },
  {
    name: 'Premium',
    price: 599,
    interval: 'month',
    assistants: 5,
    leads: 10000,
    campaigns: 15,
    members: 3,
    minutes: 25,
    advanced: true,
  },
] as const;
