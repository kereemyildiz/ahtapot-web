"use client";

import { useId, useRef } from "react";
import { Icon } from "@/components/brand/Icon";
import { useLenisContext } from "@/components/providers/LenisContext";
import type { Distributor } from "@/content/schema";

export type DistributorLabels = { heading: string; close: string; phone: string; email: string; website: string };

/**
 * "Distribütör Bilgisi": ürünü satan distribütörler bir pencerede listelenir.
 * Yalnız ürüne eşleşen kayıt varken çizilir (boşsa düğme iletişim formuna
 * gider, bkz. ProductExhibit). Yerel <dialog>: odak pencerede kalır, Esc
 * kapatır, kapanınca odak düğmeye döner. Açıkken Lenis durur (sayfa altta
 * kaymasın), pencerenin içi kendi kaydırmasını kullanır.
 */
export function DistributorPanel({
  label,
  productName,
  distributors,
  labels,
}: {
  label: string;
  productName: string;
  distributors: Distributor[];
  labels: DistributorLabels;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { lenisRef } = useLenisContext();

  const open = () => {
    dialog.current?.showModal();
    lenisRef.current?.stop();
  };
  const close = () => dialog.current?.close();

  return (
    <>
      <button type="button" onClick={open} aria-haspopup="dialog" className="btn btn-primary group">
        {label}
        <Icon name="arrowRight" className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={2} />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => lenisRef.current?.start()}
        // Pencerenin dışına (backdrop) tıklayınca kapanır.
        onClick={(e) => e.target === e.currentTarget && close()}
        data-lenis-prevent=""
        className="m-auto max-h-[min(40rem,85svh)] w-[min(34rem,calc(100vw-2*var(--gutter)))] overflow-y-auto bg-surface p-0 text-ink backdrop:bg-ground/80"
      >
        <div className="p-[clamp(1.25rem,4vw,2rem)]">
          <div className="flex items-start justify-between gap-6 border-l-[3px] border-brand pl-4">
            <div>
              <p id={titleId} className="font-display text-[1.5rem] font-medium leading-tight tracking-[-0.02em]">
                {labels.heading}
              </p>
              <p className="mt-1 text-small text-muted">{productName}</p>
            </div>
            <button type="button" onClick={close} className="btn btn-quiet min-h-11 px-3 py-2" aria-label={labels.close}>
              <Icon name="close" className="size-4" strokeWidth={2} />
            </button>
          </div>

          <ul className="mt-6 grid">
            {distributors.map((d) => (
              <li key={d.name} className="border-t border-periwinkle/15 py-5 first:border-t-0 first:pt-0">
                <p className="text-body font-semibold">{d.name}</p>
                <p className="mt-1 text-small text-muted">{[d.region, d.country].filter(Boolean).join(", ")}</p>
                <dl className="mt-3 grid gap-1.5 text-small">
                  {d.phone && (
                    <div>
                      <dt className="sr-only">{labels.phone}</dt>
                      <dd className="flex gap-2">
                        <Icon name="phone" className="mt-[0.15em] size-4 shrink-0 text-muted" />
                        <a href={`tel:${d.phone.replace(/\s/g, "")}`} className="link">
                          {d.phone}
                        </a>
                      </dd>
                    </div>
                  )}
                  {d.email && (
                    <div>
                      <dt className="sr-only">{labels.email}</dt>
                      <dd className="flex gap-2">
                        <Icon name="mail" className="mt-[0.15em] size-4 shrink-0 text-muted" />
                        <a href={`mailto:${d.email}`} className="link break-all">
                          {d.email}
                        </a>
                      </dd>
                    </div>
                  )}
                  {d.website && (
                    <div>
                      <dt className="sr-only">{labels.website}</dt>
                      <dd className="flex gap-2">
                        <Icon name="arrowUpRight" className="mt-[0.15em] size-4 shrink-0 text-muted" />
                        <a href={d.website} target="_blank" rel="noopener noreferrer" className="link break-all">
                          {d.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                        </a>
                      </dd>
                    </div>
                  )}
                </dl>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
