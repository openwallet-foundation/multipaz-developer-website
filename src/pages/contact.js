import Layout from '@theme/Layout';

export default function Contact() {
  return (
    <Layout title="Contact" description="How to reach the Multipaz community and maintainers.">
      <main style={{ maxWidth: 760, margin: '0 auto', padding: '2rem 1rem 4rem' }}>
        <h1>Contact</h1>
        <p>
          Multipaz has no private support inbox. The fastest way to reach the
          team and other developers is through the public channels below. For
          questions about the OpenWallet Foundation itself, you can also write
          to <a href="mailto:support@openwallet.foundation">support@openwallet.foundation</a>.
        </p>
        <h2>Discord (primary)</h2>
        <p>
          The Multipaz community and maintainers are active on the{' '}
          <a
            href="https://discord.com/invite/openwalletfoundation"
            target="_blank"
            rel="noopener noreferrer"
          >
            OpenWallet Foundation Discord
          </a>
          , in the <strong>#multipaz</strong> channel. Ask questions,
          propose features, or just say hi — public discussion helps everyone!
        </p>
        <h2>GitHub issues</h2>
        <ul>
          <li>
            <a
              href="https://github.com/openwallet-foundation/multipaz/issues"
              target="_blank"
              rel="noopener noreferrer"
            >
              multipaz SDK issues
            </a>{' '}
            — bugs and feature requests for the SDK and libraries.
          </li>
          <li>
            <a
              href="https://github.com/openwallet-foundation/multipaz-developer-website/issues"
              target="_blank"
              rel="noopener noreferrer"
            >
              developer website issues
            </a>{' '}
            — problems or suggestions about this documentation site.
          </li>
        </ul>
        <h2>Community calls</h2>
        <p>
          The project meets in the open. The meeting schedule is published on
          the{' '}
          <a
            href="https://zoom-lfx.platform.linuxfoundation.org/meetings/openwalletfoundation?view=week"
            target="_blank"
            rel="noopener noreferrer"
          >
            OpenWallet Foundation calendar
          </a>
          .
        </p>
        <h2>Security</h2>
        <p>
          Please do not report security vulnerabilities through public GitHub
          issues or Discord. Use the private reporting flow described in{' '}
          <a
            href="https://github.com/openwallet-foundation/multipaz/blob/main/SECURITY.md"
            target="_blank"
            rel="noopener noreferrer"
          >
            SECURITY.md
          </a>{' '}
          and on the{' '}
          <a href="https://github.com/openwallet-foundation/multipaz/security" target="_blank" rel="noopener noreferrer">
            repository security page
          </a>
          .
        </p>
      </main>
    </Layout>
  );
}