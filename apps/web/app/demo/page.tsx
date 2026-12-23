import DemoPlayer from '../demo-player';
export const metadata = {
  title: 'Voice demo | Orbyte Echo',
  description: 'Explore a simulated restaurant callback in English, Hindi and Hinglish.',
};
export default function Page() {
  return (
    <main id="content">
      <DemoPlayer standalone />
    </main>
  );
}
