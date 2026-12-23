export interface SalesProvider {
  draftFollowUp(): Promise<string>;
}

export const fakeSales: SalesProvider = {
  async draftFollowUp() {
    return 'Simulated sales follow-up';
  },
};

export { razorpay, type SandboxProvider } from './razorpay.ts';

export { analyzeWebsite } from './website.ts';
export { discover } from './discovery.ts';
