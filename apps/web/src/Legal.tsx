import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SiteHeader } from './components/SiteHeader';

/** Set VITE_CONTACT_EMAIL at build time to show an address people can write to; until then the pages say to ask the site owner. */
const CONTACT = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim() || '';
const UPDATED = '14 December 2026';

function Contact() {
  return CONTACT ? <a href={`mailto:${CONTACT}`}>{CONTACT}</a> : <>the person who runs Pick Me Mate</>;
}

/** A numbered section with an anchor, so a rule can be linked to directly (for example /conduct#spam). */
function Sec({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id}>
      <h3><a href={`#${id}`} className="anchor">{title}</a></h3>
      {children}
    </section>
  );
}

function LegalPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · Pick Me Mate`;
    if (!location.hash) window.scrollTo(0, 0);
    return () => { document.title = 'Pick Me Mate'; };
  }, [title]);
  return (
    <>
      <SiteHeader />
      <main className="page">
        <article className="card legal">
          <h2>{title}</h2>
          <p className="hint">Last updated {UPDATED}</p>
          <div className="legal-intro">{intro}</div>
          {children}
          <nav className="legal-links" aria-label="Site rules">
            <Link to="/terms">Terms of Service</Link>
            <Link to="/conduct">Code of Conduct</Link>
            <Link to="/privacy">Privacy Policy</Link>
          </nav>
        </article>
      </main>
    </>
  );
}

export function Terms() {
  return (
    <LegalPage
      title="Terms of Service"
      intro={
        <p>
          These terms cover your use of Pick Me Mate, a free website for planning a PC: choosing parts, checking they fit,
          seeing the build in 2D and 3D, comparing Australian retailer prices, and sharing builds and part reviews. By using
          the site or making an account you agree to these terms, the <Link to="/conduct">Code of Conduct</Link> and
          the <Link to="/privacy">Privacy Policy</Link>. "We" and "us" means the person who runs Pick Me Mate.
        </p>
      }
    >
      <Sec id="who" title="1. Who can use the site">
        <p>
          You need to be 13 or older to make an account. If you're under 18, check with a parent or guardian first. You
          can use the builder without an account.
        </p>
      </Sec>

      <Sec id="account" title="2. Your account">
        <ul>
          <li>Use an email address you can read and a password you don't use anywhere else. Keep it to yourself. You're responsible for what happens under your account.</li>
          <li>Your username is public. It can't pretend to be another person, a brand, a retailer or Pick Me Mate staff, and it can't be offensive. We may ask you to change one that breaks these rules, or change it for you.</li>
          <li>One account per person. Don't sell, share or hand over your account.</li>
          <li>If you think someone else has got into your account, tell <Contact /> straight away.</li>
        </ul>
      </Sec>

      <Sec id="content" title="3. What you post">
        <p>
          "Your content" means the builds you save or share, build names and descriptions, cover pictures, part reviews and
          star ratings, and cases and photos you add.
        </p>
        <ul>
          <li>You keep ownership of your content. By posting it, you let us store it, show it on the site, resize or crop pictures, and keep showing it until you delete it or close your account. This licence is free and isn't exclusive.</li>
          <li>Cases you add from photos may be checked and corrected by us and then added to the parts catalogue for everyone. The sizes and specs become part of the catalogue even if you later close your account. Your photos don't.</li>
          <li>You promise that you have the right to post your content, that it's accurate to the best of your knowledge, and that it follows the <Link to="/conduct">Code of Conduct</Link>.</li>
          <li>We don't check everything before it goes up, but we can edit, hide or remove any content at any time.</li>
        </ul>
      </Sec>

      <Sec id="copyright" title="4. Copyright complaints">
        <p>
          If you think something on the site uses your work without permission, send <Contact /> a link to it and tell us
          what you own. We'll take it down while we look into it. Accounts that keep posting other people's work lose access.
        </p>
      </Sec>

      <Sec id="use" title="5. Using the site fairly">
        <p>You can use Pick Me Mate for your own personal, non-commercial PC planning. Don't:</p>
        <ul>
          <li>scrape, copy or bulk-download the parts catalogue, prices, pictures, builds or reviews, or use bots or scripts on the site;</li>
          <li>resell the site's data or present it as your own, or show the site inside another site;</li>
          <li>get around rate limits, the site password, AI photo limits or any other protection, or try to get into accounts or data that aren't yours;</li>
          <li>upload anything harmful, such as malware, or do anything that overloads or breaks the site;</li>
          <li>use the site for anything illegal.</li>
        </ul>
      </Sec>

      <Sec id="prices" title="6. Prices, compatibility and links">
        <ul>
          <li><b>Prices are a guide only.</b> They come from retailer feeds and sample data, are shown in AUD, and can be out of date or wrong. The retailer's own site has the real price, stock and delivery cost. We don't sell anything; you buy from the retailer, under their terms.</li>
          <li><b>Compatibility is a guide only.</b> Fit checks, clearances, power estimates, airflow, the to-scale plan and the 3D view are worked out from makers' published specs and can miss things or be wrong. Check the maker's specs before you buy.</li>
          <li><b>AI results can be wrong.</b> Cases read from photos and AI photos of your build are made by AI services. Treat them as a rough idea, not a promise of how parts look or fit.</li>
          <li><b>Affiliate links.</b> Some links to retailers, such as Amazon, may pay us a small commission if you buy. It doesn't change your price or how parts are ranked.</li>
          <li><b>Other sites.</b> We aren't responsible for retailer, maker or other sites we link to.</li>
        </ul>
      </Sec>

      <Sec id="ours" title="7. Our content">
        <p>
          The Pick Me Mate name, logo, site design, drawings and code are ours. Product names, logos and pictures belong to
          their makers and are shown to identify the parts. Using the site doesn't give you any right to use these.
        </p>
      </Sec>

      <Sec id="ending" title="8. Suspending or closing accounts">
        <p>
          We can remove content, or suspend or close an account, if it breaks these terms or the Code of Conduct, puts other
          people or the site at risk, or if the law requires it. We'll usually tell you why, unless it's spam or doing so
          would cause harm. You can stop using the site whenever you like and ask us to close your account. Sections 3, 6,
          9, 10 and 12 still apply after an account closes.
        </p>
      </Sec>

      <Sec id="warranty" title="9. No guarantees">
        <p>
          Pick Me Mate is free and still being built. It's provided as it is. We don't promise it will always be available,
          free of errors, or that saved builds will never be lost, and features may change or stop. Keep your own copy of
          anything important.
        </p>
      </Sec>

      <Sec id="liability" title="10. Our liability">
        <p>
          Nothing in these terms takes away rights you have under the Australian Consumer Law or any other law that can't be
          excluded. Apart from those, and to the extent the law allows, we aren't liable for any loss that comes from using
          the site or relying on it, including buying parts that don't fit, don't work together or cost more than shown, or
          losing a saved build. Where our liability can't be excluded but can be limited, it's limited to supplying the
          service again.
        </p>
      </Sec>

      <Sec id="indemnity" title="11. If your content causes a claim">
        <p>
          If someone makes a claim against us because of content you posted or because you broke these terms, you agree to
          cover our reasonable costs of dealing with it, to the extent the law allows.
        </p>
      </Sec>

      <Sec id="law" title="12. Law and disputes">
        <p>
          These terms are governed by the law of South Australia, Australia. If you have a problem, tell <Contact /> first so
          we can try to fix it. If we can't, the courts of South Australia deal with it.
        </p>
      </Sec>

      <Sec id="changes" title="13. Changes to these terms">
        <p>
          We may update these terms. If a change matters, we'll change the date at the top of this page before it
          applies. If you keep using the site after that, the new terms apply. If you don't agree, you can stop
          using it and ask us to close your account.
        </p>
      </Sec>
    </LegalPage>
  );
}

export function Conduct() {
  return (
    <LegalPage
      title="Code of Conduct"
      intro={
        <p>
          Pick Me Mate is for helping each other build better PCs. These rules apply everywhere you can post: usernames,
          build names and descriptions in the gallery, cover pictures, part reviews and ratings, and cases you add. Breaking
          them can get your content removed or your account suspended (see <a href="#enforcement">Enforcement</a>).
        </p>
      }
    >
      <Sec id="respect" title="1. Be decent">
        <ul>
          <li>Treat people with respect, even when you think their build is wrong. If someone is rude to you, don't hit back. Tell us instead.</li>
          <li>Criticise parts and builds, not people. "That cooler is too loud for an ITX case" is fine. Insults, name-calling and going after someone's character aren't.</li>
          <li>No harassment, threats, bullying or following someone around the site.</li>
          <li>No racism or hate based on race, ethnicity, religion, gender, sexuality, disability or anything else about who someone is.</li>
          <li>Keep swearing to a minimum, and don't use it at anyone.</li>
        </ul>
      </Sec>

      <Sec id="safe" title="2. Keep it clean and safe">
        <ul>
          <li>No sexual, pornographic or suggestive content, and no gore, in text, pictures or usernames.</li>
          <li>Don't post anyone's personal details, including names, addresses, phone numbers or emails, yours included.</li>
          <li>Nothing illegal, and nothing that encourages it.</li>
        </ul>
      </Sec>

      <Sec id="reviews" title="3. Reviews must be real">
        <ul>
          <li>Only review parts you've actually owned or used, and write about your own experience.</li>
          <li>Write reviews and build descriptions yourself. Don't paste in AI-written text or copy someone else's review.</li>
          <li>Rate the part, not the retailer, the delivery or the price on the day. Put those in the write-up if they matter.</li>
          <li>No fake reviews, reviews of your own company's or a rival's products, and no reviews you were paid or given free stuff for unless you say so in the review.</li>
        </ul>
      </Sec>

      <Sec id="builds" title="4. Gallery builds">
        <ul>
          <li>Give builds an honest name. No clickbait, and no names made to look like something they aren't.</li>
          <li>Share builds you'd actually consider, not joke or troll builds made to stir people up.</li>
          <li>Cover pictures should be of the build: a photo of your own PC, or an AI photo made with the site's AI photo button. Don't pass an AI photo off as a real one, and don't use other people's photos.</li>
          <li>Don't use a build or its description to sell PCs, parts or building services.</li>
        </ul>
      </Sec>

      <Sec id="spam" title="5. No spam or gaming the site">
        <ul>
          <li>No ads, self-promotion, referral codes or links to sell things. No shortened links.</li>
          <li>Don't post the same build, review or text over and over.</li>
          <li>One account per person. Don't use extra accounts, or ask others, to like builds or boost ratings.</li>
          <li>No links to fundraisers without asking us first.</li>
        </ul>
      </Sec>

      <Sec id="software" title="6. Software and keys">
        <ul>
          <li>No piracy: no links to cracked software or games, torrents or download sites for them, and don't recommend it.</li>
          <li>Don't recommend unlicensed or unactivated Windows, or grey-market key resellers. The operating system part of a build should be a real retail or OEM licence.</li>
        </ul>
      </Sec>

      <Sec id="industry" title="7. If you work in the industry">
        <p>
          If you work for, or are paid by, a maker, retailer, system builder or reviewer, say so in your username or in any
          review or build that features their products. You can share builds that use them, but don't review them, and don't
          criticise rivals' products.
        </p>
      </Sec>

      <Sec id="honest" title="8. Be yourself, be accurate">
        <ul>
          <li>Don't pretend to be another user, a brand, a retailer, or Pick Me Mate staff.</li>
          <li>Don't give advice or post specs you know are wrong. If you add a case from photos, check the numbers before you send it.</li>
          <li>Only post pictures and text you have the right to use.</li>
        </ul>
      </Sec>

      <Sec id="enforcement" title="9. Enforcement">
        <p>
          If something breaks these rules, we may edit or remove it, warn you, suspend your account for a while, or close it
          for good, depending on how serious it is and whether it's happened before. Illegal content may be reported to the
          police. Our decision is final, but if you think we got it wrong, tell <Contact /> rather than arguing in a review
          or build. To report something that breaks these rules, send a link to it to <Contact />.
        </p>
      </Sec>
    </LegalPage>
  );
}

export function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={
        <div className="tldr">
          <b>The short version</b>
          <ul>
            <li>We keep what we need to run your account: a username, an email address and a scrambled password, plus the builds, reviews and likes you make.</li>
            <li>Your username, shared builds and reviews are public. Your email address never is.</li>
            <li>No ads, no tracking cookies, no analytics. We don't sell or rent your information.</li>
            <li>Photos you upload to add a case are read by Google Gemini. AI photos are made by Cloudflare.</li>
            <li>You can delete builds and reviews yourself, and ask us to close your account and delete everything.</li>
          </ul>
        </div>
      }
    >
      <Sec id="intro" title="1. About this policy">
        <p>
          This policy explains what personal information Pick Me Mate collects, why, who else handles it, and your choices.
          "We" and "us" means the person who runs Pick Me Mate. We try to follow the Australian Privacy Principles.
        </p>
      </Sec>

      <Sec id="collect" title="2. What we collect and why">
        <table className="legal-table">
          <thead><tr><th>What</th><th>Why</th></tr></thead>
          <tbody>
            <tr><td><b>Account details:</b> username, email address, a hashed copy of your password, when you signed up, when you agreed to the terms and when you confirmed your email</td><td>To log you in, show your username on what you share, keep a record that you agreed to the rules, and send you account emails (confirming your address and resetting your password). We don't send newsletters or marketing</td></tr>
            <tr><td><b>Builds:</b> parts, fan layout and name of builds you save; for gallery builds also the description, cover picture, the name you chose to show, view count and price total</td><td>To keep your builds and show shared ones in the gallery</td></tr>
            <tr><td><b>Reviews and likes:</b> star ratings, review text, the name shown, and which builds you liked</td><td>To show reviews on part pages and rank the gallery</td></tr>
            <tr><td><b>Cases from photos:</b> smaller copies of the photos you upload, and what the AI read from them</td><td>So we can check a case before it's added to the catalogue</td></tr>
            <tr><td><b>Technical data:</b> IP address, browser, and pages and actions requested, in short-lived server logs and rate limits</td><td>To keep the site running, stop abuse and fix bugs</td></tr>
          </tbody>
        </table>
        <p>
          Builds saved without an account aren't linked to anyone, but anyone with the link can open them. We don't collect
          your real name, address, phone number or payment details, and we don't ask for anything sensitive.
        </p>
      </Sec>

      <Sec id="public" title="3. What other people can see">
        <p>
          Your username, any build you share to the gallery (with its description, cover picture and the name you chose),
          your part reviews and ratings, and the number of likes a build has are public to anyone who can open the site.
          Which builds you liked isn't shown. Your email address is never shown.
        </p>
      </Sec>

      <Sec id="automated" title="4. Automatic checks">
        <p>
          The site limits how often things can be done (such as signing up, logging in and making AI photos) to stop abuse.
          Going over a limit blocks you briefly. We don't use your information for profiling or to train AI ourselves.
        </p>
      </Sec>

      <Sec id="others" title="5. Who else handles it">
        <ul>
          <li><b>Render</b> hosts the site and its server logs, and a hosted PostgreSQL provider stores the database. They hold the data in section 2 on our behalf.</li>
          <li><b>Resend</b> sends our account emails (confirm your email, reset your password), so it receives your email address, username and the email itself. Nothing else is sent.</li>
          <li><b>Google Gemini</b> receives the photos you upload when you add a case from photos, to read the case's sizes. No account details are sent.</li>
          <li><b>Cloudflare Workers AI</b> receives a picture of your build's 3D view when you press AI photo. No account details are sent.</li>
          <li>Google and Cloudflare handle what they receive under their own terms, which can allow them to use it to improve their services. Don't upload case photos that show people, faces or anything personal.</li>
          <li><b>Retailers and makers</b> get nothing from us. When you follow a link to their site, their privacy policy applies there, and an affiliate link tells them the visit came from Pick Me Mate.</li>
          <li>We'd only give your information to anyone else if the law requires it, or to protect someone's safety or the site from abuse.</li>
        </ul>
      </Sec>

      <Sec id="overseas" title="6. Information sent overseas">
        <p>
          Our hosting and the AI services above may store or process data outside Australia, mainly in the United States.
          We only use providers that protect data to a standard similar to the Australian Privacy Principles.
        </p>
      </Sec>

      <Sec id="keep" title="7. How long we keep it">
        <ul>
          <li>Account details, builds, reviews and likes: until you delete them or close your account. When an account is closed, we delete them within 30 days. Builds saved without an account stay until deleted by us.</li>
          <li>Case photos: until the case is approved or rejected, then they may be kept for reference until you ask us to delete them.</li>
          <li>Server logs: a short time, as kept by our host. Rate-limit records: minutes.</li>
          <li>If an account is closed for breaking the rules, we may keep its email address so it can't sign up again.</li>
        </ul>
      </Sec>

      <Sec id="security" title="8. Security">
        <p>
          The site uses HTTPS. Passwords are stored only as a salted scrypt hash, never in plain text. The login cookie can't
          be read by scripts on the page. Only the site's operator can reach the database. No system is perfectly safe, so use
          a password you don't use anywhere else. If there's a breach that could seriously harm you, we'll tell you.
        </p>
      </Sec>

      <Sec id="rights" title="9. Your choices and rights">
        <ul>
          <li>Delete your saved builds, take a build out of the gallery, delete your reviews and unlike builds yourself at any time.</li>
          <li>Ask <Contact /> for a copy of what we hold about you, to correct it, or to close your account and delete it. We'll reply within 30 days.</li>
          <li>If you're unhappy with how we handled your information, tell us first. If we don't fix it, you can complain to the <a href="https://www.oaic.gov.au/privacy/privacy-complaints" target="_blank" rel="noopener noreferrer">Office of the Australian Information Commissioner</a>.</li>
        </ul>
      </Sec>

      <Sec id="children" title="10. Children">
        <p>
          Accounts are for people 13 and older. If we find an account belongs to someone younger, we'll close it and delete
          its information. If you're a parent and think your child has an account, tell <Contact />.
        </p>
      </Sec>

      <Sec id="cookies" title="11. Cookies and browser storage">
        <table className="legal-table">
          <thead><tr><th>Name</th><th>What it's for</th><th>How long</th></tr></thead>
          <tbody>
            <tr><td>Login cookie</td><td>Keeps you logged in</td><td>Up to 30 days, or until you log out</td></tr>
            <tr><td>Site password cookie</td><td>Remembers you've entered the site password while the site is private</td><td>Until it expires or you clear it</td></tr>
            <tr><td>Build on screen (browser storage)</td><td>Keeps the build you're working on between visits</td><td>Until you clear it or start a new build</td></tr>
            <tr><td>Theme and view (browser storage)</td><td>Remembers light or dark mode and 2D or 3D view</td><td>Until you clear it</td></tr>
          </tbody>
        </table>
        <p>
          All of these are needed for the site to work or remember your choices. There are no advertising, tracking or
          analytics cookies. You can clear them in your browser's settings, but you'll be logged out and your build on screen
          will be lost.
        </p>
      </Sec>

      <Sec id="changes" title="12. Changes to this policy">
        <p>
          If we start collecting something new or sharing it with someone new, we'll update this page and the date at the top
          before it happens.
        </p>
      </Sec>

      <Sec id="contact" title="13. Contact">
        <p>For anything about your privacy, contact <Contact />.</p>
      </Sec>
    </LegalPage>
  );
}
