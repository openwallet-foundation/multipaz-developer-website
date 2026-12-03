import Layout from '@theme/Layout';

export default function Privacy() {
  return (
    <Layout
      title="Privacy"
      description="What data this documentation site collects and how it is handled."
    >
      <main style={{ maxWidth: 760, margin: '0 auto', padding: '2rem 1rem 4rem' }}>
        <h1>Privacy</h1>
        <p>
          This is the developer documentation site for the open-source Multipaz
          project, built with{' '}
          <a href="https://docusaurus.io" target="_blank" rel="noopener noreferrer">
            Docusaurus
          </a>{' '}
          and hosted on GitHub Pages. This page describes what data the site
          itself handles. The site is run for the Multipaz project; the{' '}
          <a href="https://linuxfoundation.eu/en/policies" target="_blank" rel="noopener noreferrer">
            Linux Foundation Europe policies
          </a>{' '}
          also apply.
        </p>
        <h2>Browsing the site</h2>
        <p>
          The site is fully static: it has no user accounts, does not require
          sign-in, and does not itself place tracking cookies. Reading pages
          downloads standard web resources (HTML, JavaScript, CSS, images) from
          GitHub Pages, which may process standard request logs such as IP
          address and user agent. See GitHub's privacy documentation for details
          on how GitHub Pages handles that data.
        </p>
        <p>
          Some pages load content directly from other services, without you
          clicking anything: small icons in the navigation bar come from{' '}
          <code>raw.githubusercontent.com</code> and <code>github.com</code>,
          some blog posts and docs pages embed YouTube videos, code samples
          are embedded through emgithub, and the sample apps page embeds{' '}
          <code>apps.multipaz.org</code>. Each of those services can receive your
          IP address and standard request data as soon as the page loads, before
          you click anything, and embedded content may set its own cookies.
        </p>
        <h2>Search</h2>
        <p>
          Site search is provided by Algolia DocSearch. When you type a search
          query, the query is sent to Algolia to return matching pages. Algolia
          processes this data as described in{' '}
          <a href="https://www.algolia.com/policies/privacy/" target="_blank" rel="noopener noreferrer">
            Algolia's privacy policy
          </a>
          . The search box also saves your recent searches and any favorites in
          your browser's local storage, so they are available next time; clearing
          this site's data in your browser removes them.
        </p>
        <h2>Ask AI</h2>
        <p>
          The "Ask AI" widget lets you ask questions about the documentation.
          When you use it, your conversation (your questions and the assistant's
          answers) is sent to a server operated for this site, which forwards it
          to Google's Gemini API to generate the response. The conversation is
          also kept in your browser tab's session storage so it survives page
          navigation; it is discarded when you close the tab. Do not include
          personal or confidential information in your questions.
        </p>
        <p>
          To prevent abuse, the Ask AI server rate-limits requests by IP address.
          When the server is configured with a shared Redis store, per-IP
          counters are kept there and expire after about a minute (the daily
          request counter expires after two days); otherwise the counters are
          kept in the server's memory, with no fixed expiry, and reset when the
          server restarts.
        </p>
        <h2>Read aloud</h2>
        <p>
          If you click <strong>Read aloud</strong>, the answer text is sent to
          our server, which may send it to ElevenLabs to create the audio. If
          that isn't available, your browser's own speech feature is used. The
          Read aloud endpoint also rate-limits by IP address, using counters kept
          in server memory that reset when the server restarts.
        </p>
        <h2>Feedback</h2>
        <p>
          If you submit the thumbs-up/thumbs-down feedback, the rating, the time,
          the related question and the answer are stored in a Google Sheet
          maintained by the project, to help improve the documentation. Do not
          include personal or confidential information in questions or feedback.
        </p>
        <h2>External links</h2>
        <p>
          The site links to external services — for example GitHub, the
          OpenWallet Foundation Discord, and partner sites. Those services have
          their own privacy policies, which apply once you follow a link to them.
        </p>
        <h2>Questions</h2>
        <p>
          Questions about this page or the project can be raised on the{' '}
          <a
            href="https://discord.com/invite/openwalletfoundation"
            target="_blank"
            rel="noopener noreferrer"
          >
            Multipaz Discord
          </a>{' '}
          (the #multipaz channel) or as an issue on the{' '}
          <a
            href="https://github.com/openwallet-foundation/multipaz-developer-website/issues"
            target="_blank"
            rel="noopener noreferrer"
          >
            website repository
          </a>
          .
        </p>
      </main>
    </Layout>
  );
}