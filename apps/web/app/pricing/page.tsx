import Offer from '../offer';
const title = 'Pricing | Orbyte Echo';
export const metadata = {
  title,
  description:
    'Compare monthly Basic and Premium plans, usage limits and proposed calling allowances for Orbyte Echo.',
  openGraph: { title, siteName: 'Orbyte Echo' },
};
export default function Pricing() {
  return (
    <main id="content">
      <Offer standalone />
    </main>
  );
}
