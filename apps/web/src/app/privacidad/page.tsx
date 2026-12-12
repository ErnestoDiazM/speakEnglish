import type { Metadata } from 'next';
import { Footer } from '@/components/footer';
import { DevelopedBy } from '@/components/developed-by';
import { Header } from '@/components/header';
import { WithContact } from '@/components/privacy-link';
import { column, shell } from '@/components/ui';
import { WithdrawConsent } from '@/components/withdraw-consent';
import {
  POLICY_UPDATED,
  POLICY_VERSION_LABEL,
  PRIVACY_PAGE_DESCRIPTION,
  PRIVACY_PAGE_TITLE,
  PRIVACY_SECTIONS,
  PRIVACY_SUMMARY,
  PRIVACY_SUMMARY_TITLE,
  PRIVACY_TITLE,
  type PrivacyBlock,
} from '@/lib/privacy-copy';

export const metadata: Metadata = {
  title: PRIVACY_PAGE_TITLE,
  description: PRIVACY_PAGE_DESCRIPTION,
};

function Block({ block }: { block: PrivacyBlock }) {
  switch (block.type) {
    case 'p':
      return (
        <p className="mt-3 max-w-[65ch] text-body">
          <WithContact text={block.text} />
        </p>
      );
    case 'list':
      return (
        <ul className="mt-3 flex max-w-[65ch] list-disc flex-col gap-2 pl-5 text-body marker:text-on-surface-variant">
          {block.items.map((item) => (
            <li key={`${item.lead ?? ''}${item.text}`}>
              {item.lead ? <strong className="font-semibold">{item.lead}</strong> : null}
              {item.lead && item.text ? ' ' : null}
              <WithContact text={item.text} />
            </li>
          ))}
        </ul>
      );
    case 'dl':
      return (
        <dl className="mt-3 flex max-w-[65ch] flex-col gap-3 text-body">
          {block.items.map((item) => (
            <div key={item.term}>
              <dt className="font-semibold">{item.term}</dt>
              <dd className="text-on-surface-variant">{item.text}</dd>
            </div>
          ))}
        </dl>
      );
    case 'withdraw':
      return <WithdrawConsent />;
  }
}

export default function PrivacyPage() {
  return (
    <>
      <Header>
        <DevelopedBy />
      </Header>
      <main className={`${shell} py-10 md:py-16`}>
        <div className={column}>
          <h1 className="font-display text-display text-on-surface">{PRIVACY_TITLE}</h1>
          <p className="type-label mt-3 text-on-surface-variant">
            {POLICY_VERSION_LABEL} · Actualizada el {POLICY_UPDATED}
          </p>

          <section
            aria-labelledby="resumen"
            className="mt-8 rounded-card border border-outline-variant bg-surface-container-lowest p-4"
          >
            <h2 id="resumen" className="type-label text-on-surface-variant">
              {PRIVACY_SUMMARY_TITLE}
            </h2>
            <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-body marker:text-on-surface-variant">
              {PRIVACY_SUMMARY.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>

          {PRIVACY_SECTIONS.map((section, sectionIndex) => {
            const headingId = section.id ?? `seccion-${sectionIndex + 1}`;
            return (
              <section key={section.title} aria-labelledby={headingId} className="mt-10">
                <h2
                  id={headingId}
                  className="scroll-mt-20 font-display text-headline-md text-on-surface"
                >
                  {section.title}
                </h2>
                {section.blocks.map((block, index) => (
                  <Block key={index} block={block} />
                ))}
              </section>
            );
          })}
        </div>
      </main>
      <Footer />
    </>
  );
}
