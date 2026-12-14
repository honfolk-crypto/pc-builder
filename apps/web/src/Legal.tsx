import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SiteHeader } from './components/SiteHeader';

/** Set VITE_CONTACT_EMAIL at build time to show an address people can write to; until then the pages say to ask the site owner. */
const CONTACT = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim() || '';
const UPDATED = '14 December 2026';

function Contact() {
  return CONTACT ? <a href={`mailto:${CONTACT}`}>{CONTACT}</a> : <>the person who runs Pick Me Mate</>;
}

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · Pick Me Mate`;
    window.scrollTo(0, 0);
    return () => { document.title = 'Pick Me Mate'; };
  }, [title]);
  return (
    <>
      <SiteHeader />
      <main className="page">
        <article className="card legal">
          <h2>{title}</h2>
          <p className="hint">Last updated {UPDATED}</p>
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
    <LegalPage title="Terms of Service">
      <p>
        Pick Me Mate is a free tool for planning a PC: picking parts, checking they fit, seeing the build in 2D and 3D,
        and comparing prices from Australian retailers. By making an account or using the site you agree to these terms.
      </p>

      <h3>Your account</h3>
      <ul>
        <li>Give a real email address you can read, and keep your password to yourself. You're responsible for what happens under your account.</li>
        <li>Your username is shown next to builds you share and reviews you write. Don't pick one that pretends to be someone else, a brand or a retailer, or that's offensive.</li>
        <li>One person, one account, for personal use. Don't use bots or scripts to make accounts, post, like builds or pull data off the site.</li>
      </ul>

      <h3>Things you post</h3>
      <ul>
        <li>Builds you share to the gallery, their descriptions and cover pictures, part reviews, and cases you add from photos are yours. By posting them you let us show them on the site, resize them, and keep them while they're up.</li>
        <li>Only post things you have the right to post. Photos you upload should be your own.</li>
        <li>Everything you post must follow the <Link to="/conduct">Code of Conduct</Link>. We can hide or remove anything that doesn't.</li>
      </ul>

      <h3>Prices, compatibility and pictures</h3>
      <ul>
        <li>Prices are a guide only. They come from retailer feeds and can be out of date or wrong. The retailer's own site has the real price, stock and shipping, and that's who you buy from, not us.</li>
        <li>Compatibility checks, power estimates, airflow and the 2D and 3D views are worked out from published specs. They can miss things or be wrong. Check the maker's specs before you buy.</li>
        <li>Cases added from photos and AI photos are made with AI and may be inaccurate. They're for a rough idea only.</li>
        <li>Some links to retailers may earn us a small commission. It doesn't change what you pay.</li>
      </ul>

      <h3>Our responsibility</h3>
      <p>
        The site is provided as it is, for free. To the extent the law allows, we aren't liable for loss from relying on
        a price, a compatibility result or anything else on the site, including buying a part that doesn't fit. Nothing here
        takes away rights you have under the Australian Consumer Law.
      </p>

      <h3>Suspending accounts</h3>
      <p>
        We can remove posts, or suspend or close accounts, that break these terms or the Code of Conduct, or that put the
        site or its users at risk. Serious or repeated breaches lose the account for good.
      </p>

      <h3>Changes</h3>
      <p>
        The site is still being built, so features may change or stop. If we change these terms in a way that matters,
        we'll update the date at the top. Questions go to <Contact />.
      </p>
    </LegalPage>
  );
}

export function Conduct() {
  return (
    <LegalPage title="Code of Conduct">
      <p>
        Pick Me Mate is for people helping each other build better PCs. This applies to everything you post: shared
        builds, their names and descriptions, cover pictures, part reviews, usernames and cases you add.
      </p>

      <h3>Do</h3>
      <ul>
        <li>Be helpful and honest. Review parts you've actually used, and say what was good and what wasn't.</li>
        <li>Disagree about parts, not people. "This cooler is loud" is fine; going after the person who picked it isn't.</li>
        <li>Keep it on topic: PCs, parts, builds and how they went.</li>
      </ul>

      <h3>Don't</h3>
      <ul>
        <li>Harass, insult, threaten or pile on anyone, or post hateful content about people's race, religion, gender, sexuality, disability or background.</li>
        <li>Post anything illegal, sexual, violent or gory, or pictures that aren't of PCs or parts.</li>
        <li>Share anyone's personal details, including your own email or phone number in a public post.</li>
        <li>Spam, advertise, or post links to sell things. No referral codes.</li>
        <li>Write fake reviews, review your own products, get paid for reviews, or use extra accounts to boost ratings or likes.</li>
        <li>Pretend to be someone else, a brand or a retailer.</li>
        <li>Upload photos you don't have the right to use.</li>
        <li>Try to break, overload or get around the site's limits and security.</li>
      </ul>

      <h3>What happens if you don't</h3>
      <p>
        Depending on how bad it is, we may remove the post, ask you to change it, suspend your account or close it. Anything
        illegal may be reported to the police. If you see something that breaks these rules, tell <Contact />.
      </p>
    </LegalPage>
  );
}

export function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>This is what Pick Me Mate keeps about you, why, and who else sees it. We don't sell your information to anyone.</p>

      <h3>What we keep</h3>
      <ul>
        <li><b>Your account:</b> your username, email address, a scrambled (hashed) copy of your password that can't be turned back into the password, when you made the account and when you agreed to the terms.</li>
        <li><b>Your builds:</b> the parts and fan layout of builds you save, their names, and if you share one to the gallery, its description, cover picture, view count and the name you chose to show.</li>
        <li><b>Your activity:</b> the part reviews you write, and which gallery builds you've liked.</li>
        <li><b>Cases you add from photos:</b> smaller copies of the photos you upload and what the AI read from them, kept so we can check the case before it's added for everyone.</li>
      </ul>
      <p>
        Builds saved without an account aren't linked to you, but anyone with their link can open them. Shared builds,
        reviews and usernames are public to visitors of the site. Your email address is never shown to anyone.
      </p>

      <h3>On your device</h3>
      <p>
        We set a login cookie that keeps you signed in for up to 30 days, and a cookie that remembers you've entered the
        site password. Your browser also keeps your current build, your light or dark theme and your 2D or 3D choice so
        they're there next visit. There are no advertising or tracking cookies and no analytics.
      </p>

      <h3>Who else handles it</h3>
      <ul>
        <li><b>Render</b> hosts the site, and the database runs with a hosted Postgres provider. They store the data above for us.</li>
        <li><b>Google Gemini</b> reads the photos when you add a case from photos.</li>
        <li><b>Cloudflare Workers AI</b> makes AI photos from a picture of your build's 3D view. It doesn't get your account details.</li>
        <li>When you click through to a retailer or maker, their own privacy policy applies on their site.</li>
      </ul>

      <h3>Your choices</h3>
      <ul>
        <li>You can delete your saved builds, take a build out of the gallery, delete your reviews and unlike builds yourself at any time.</li>
        <li>To get a copy of what we hold, fix it, or close your account and delete everything linked to it, ask <Contact />. We'll do it within 30 days.</li>
        <li>Your password is never stored or logged in plain text, and we only use your email to run your account.</li>
      </ul>

      <h3>Changes</h3>
      <p>If we start collecting something new or sharing it with someone new, we'll update this page and the date at the top first.</p>
    </LegalPage>
  );
}
