export interface SalesProvider {
  draftFollowUp(): Promise<string>;
}

export const fakeSales: SalesProvider = {
  async draftFollowUp() {
    return 'Simulated sales follow-up';
  },
};
