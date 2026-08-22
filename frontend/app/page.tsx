import Link from "next/link";
import { redirect } from "next/navigation";
import MandalaMark from "@/app/components/MandalaMark";
import { ButtonLink } from "@/app/components/ui";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function RootPage() {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();

  if (claimsData?.claims?.sub) redirect("/journal");

  return (
    <main className="landing">
      <header className="landing-nav page-frame">
        <Link href="/" className="wordmark" aria-label="Unconscious Mapper home">
          <MandalaMark compact />
          <span><strong>Unconscious</strong><small>Mapper</small></span>
        </Link>
        <nav aria-label="Public navigation" className="landing-nav__actions">
          <ButtonLink href="/login" emphasis="quiet" size="sm">Sign in</ButtonLink>
          <ButtonLink href="/register" intent="primary" emphasis="solid" size="sm">Begin mapping</ButtonLink>
        </nav>
      </header>

      <section className="landing-hero page-frame" aria-labelledby="landing-title">
        <div className="landing-hero__copy">
          <p className="eyebrow">A private archive of recurring images</p>
          <h1 id="landing-title">See the patterns your inner life keeps returning to.</h1>
          <p className="landing-hero__lede">
            Record dreams, meditations, and visionary experiences. Interpret their symbolic structure, then watch relationships emerge across time.
          </p>
          <div className="landing-hero__actions">
            <ButtonLink href="/register" intent="primary" emphasis="solid" size="lg" icon="arrow-right">Begin mapping</ButtonLink>
            <ButtonLink href="/login" emphasis="quiet" size="lg">Return to your archive</ButtonLink>
          </div>
          <p className="landing-hero__note">Built for self-observation — not diagnosis, treatment, or prediction.</p>
        </div>

        <div className="mandala-preview" aria-hidden="true">
          <svg viewBox="0 0 620 620" role="presentation">
            <g className="mandala-preview__guides">
              <circle cx="310" cy="310" r="246" />
              <circle cx="310" cy="310" r="174" />
              <circle cx="310" cy="310" r="94" />
              <path d="M310 64v492M64 310h492M136 136l348 348M484 136 136 484" />
            </g>
            <g className="mandala-preview__links">
              <path d="M310 116 455 216 425 397 285 491 145 367 176 203Z" />
              <path d="m310 116-25 375M455 216 145 367M425 397 176 203" />
              <path d="M310 310 455 216M310 310l115 87M310 310l-25 181M310 310 145 367M310 310 176 203M310 310V116" />
            </g>
            <g className="mandala-preview__nodes">
              <circle cx="310" cy="116" r="17" />
              <circle cx="455" cy="216" r="24" />
              <circle cx="425" cy="397" r="14" />
              <circle cx="285" cy="491" r="20" />
              <circle cx="145" cy="367" r="16" />
              <circle cx="176" cy="203" r="21" />
              <circle className="mandala-preview__center" cx="310" cy="310" r="32" />
              <circle cx="356" cy="253" r="10" />
              <circle cx="365" cy="353" r="8" />
              <circle cx="245" cy="337" r="12" />
              <circle cx="264" cy="258" r="7" />
            </g>
          </svg>
          <div className="mandala-preview__caption mono">Illustrative topology / no personal data</div>
        </div>
      </section>

      <section className="sequence page-frame" aria-labelledby="sequence-title">
        <p className="eyebrow" id="sequence-title">The practice</p>
        <ol>
          <li><span className="mono">01</span><div><h2>Record</h2><p>Capture the experience before its images recede.</p></div></li>
          <li><span className="mono">02</span><div><h2>Interpret</h2><p>Amplify personal associations before archetypal reading.</p></div></li>
          <li><span className="mono">03</span><div><h2>Connect</h2><p>Trace recurring symbols and their relationships over time.</p></div></li>
        </ol>
      </section>

      <section className="map-story page-frame" aria-labelledby="map-story-title">
        <div className="map-story__diagram" aria-hidden="true">
          <svg viewBox="0 0 900 310" preserveAspectRatio="xMidYMid meet">
            <g className="map-story__orbit"><ellipse cx="450" cy="155" rx="380" ry="115" /><ellipse cx="450" cy="155" rx="250" ry="80" /></g>
            <g className="map-story__lines"><path d="M109 154 238 92 369 174 518 71 660 167 794 113" /><path d="M238 92 318 54M369 174 282 239M518 71 579 232M660 167 740 238" /></g>
            <g className="map-story__dots"><circle cx="109" cy="154" r="13"/><circle cx="238" cy="92" r="18"/><circle cx="318" cy="54" r="9"/><circle cx="369" cy="174" r="24"/><circle cx="282" cy="239" r="12"/><circle cx="518" cy="71" r="16"/><circle cx="579" cy="232" r="21"/><circle cx="660" cy="167" r="14"/><circle cx="740" cy="238" r="10"/><circle cx="794" cy="113" r="19"/></g>
          </svg>
        </div>
        <div className="map-story__copy">
          <p className="eyebrow">The living psyche map</p>
          <h2 id="map-story-title">A visual memory of the symbols that insist on returning.</h2>
          <p>Nodes gather by archetypal relationship. Lines record co-occurrence and attribution. Over time, the archive becomes a navigable portrait of repetition, contrast, and change.</p>
          <ButtonLink href="/register" intent="primary" emphasis="solid" icon="arrow-right">Create your private archive</ButtonLink>
        </div>
      </section>

      <footer className="landing-footer page-frame">
        <span className="mono">Unconscious Mapper</span>
        <span>Private symbolic journaling for reflective practice.</span>
      </footer>
    </main>
  );
}
