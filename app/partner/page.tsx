"use client";

import Link from "next/link";
import { MapPin, Phone, ArrowUpRight, Store } from "lucide-react";
import { Header } from "@/components/ui/Header";
import { useI18n } from "@/hooks/useI18n";
import { RETAIL_PARTNER as partner } from "@/lib/partner";

export default function PartnerPage() {
  const { tr } = useI18n();
  return (
    <>
      <Header />
      <main className="partner-page">
        <section className="partner-intro">
          <Store size={28} aria-hidden="true" />
          <h1>{partner.name}</h1>
          <p>{tr("Our physical retail collaborator")}</p>
          <p>
            {tr(
              "Create together on PinDou. Explore hands-on fuse-bead making at Artisan’s Nest in Singapore.",
            )}
          </p>
        </section>
        <section className="partner-details" aria-label={tr("Shop details")}>
          <div>
            <MapPin size={20} aria-hidden="true" />
            <div>
              <h2>{tr("Visit the studio")}</h2>
              <address>{partner.address}</address>
              <p>{tr("Daily, 12–8 pm · By appointment")}</p>
              <a href={partner.map} target="_blank" rel="noreferrer">
                {tr("Directions")} <ArrowUpRight size={15} />
              </a>
            </div>
          </div>
          <div>
            <Phone size={20} aria-hidden="true" />
            <div>
              <h2>{tr("Contact Artisan’s Nest")}</h2>
              <a href={partner.phoneUrl}>{partner.phone}</a>
              <div className="partner-links">
                <a href={partner.whatsapp} target="_blank" rel="noreferrer">
                  WhatsApp <ArrowUpRight size={15} />
                </a>
                <a href={partner.instagram} target="_blank" rel="noreferrer">
                  Instagram <ArrowUpRight size={15} />
                </a>
                <a href={partner.website} target="_blank" rel="noreferrer">
                  {tr("Website")} <ArrowUpRight size={15} />
                </a>
              </div>
            </div>
          </div>
        </section>
        <section className="partner-copy">
          <h2>{tr("Your design, made physical")}</h2>
          <p>
            {tr(
              "A fusion preview is digital. A physical order is a separate purchase for finished bead pieces and delivery.",
            )}
          </p>
          <p>
            {tr(
              "Test orders are currently handled by PinDou. They are not sent to the shop for production.",
            )}
          </p>
          <div className="partner-actions">
            <Link className="primary" href="/">
              {tr("Back to the studio")}
            </Link>
            <a
              className="secondary"
              href="/brand/walkthrough/PinDou-Walkthrough-EN-ZH.mp4"
            >
              {tr("Watch the walkthrough")} <ArrowUpRight size={15} />
            </a>
          </div>
        </section>
      </main>
    </>
  );
}
