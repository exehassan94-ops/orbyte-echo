import './manual.css';

export const metadata = { title: 'Documentation | Orbyte Echo' };
export default function Guide() {
  return (
    <main id="content" className="manual">
      <p className="micro">Orbyte Echo / Documentation</p>
      <h1>Explore the preview.</h1>
      <h2>01 / Try a conversation</h2>
      <p>
        Open the <a href="/demo">voice demo</a> and choose English, Hindi or Hinglish. Press play to
        follow a fictional callback. Audio depends on the voices installed on your device. No
        microphone or phone number is needed.
      </p>
      <h2>02 / Compare plans</h2>
      <p>
        Review <a href="/pricing">monthly pricing</a> and included calling minutes. Checkout is
        unavailable during the preview.
      </p>
      <h2>03 / Local account access</h2>
      <p>
        Use a synthetic email on this development installation. <a href="/start">Register</a> and
        retrieve the verification token from the local operator’s .orbyte-echo/mail folder. Verify
        with the same password. Privileged accounts require an authenticator code.
      </p>
      <p>
        Membership is managed through the API. Check <a href="/status">system status</a> if sign-in
        fails.
      </p>
    </main>
  );
}
