import type {
  CSSProperties,
  KeyboardEvent,
  PointerEvent,
  RefObject,
} from "react";
import type { AppLocale } from "@/app/locales";
import {
  allOffsets,
  clickOffsets,
  featureAt,
  slides,
  wrap,
  type InsideCopy,
} from "./copy";
import { FeatureArt } from "./preview";

export function FeatureDeck({
  locale,
  copy,
  ordinal,
  from,
  base,
  moving,
  rotating,
  stage,
  onKeyDown,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onKeyboardFocus,
  onShow,
  onSelect,
}: {
  locale: AppLocale;
  copy: InsideCopy;
  ordinal: number;
  from: number;
  base: 0 | 1;
  moving: boolean;
  rotating: boolean;
  stage: RefObject<HTMLDivElement | null>;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: () => void;
  onKeyboardFocus: (focused: boolean) => void;
  onShow: (offset: number) => void;
  onSelect: (index: number) => void;
}) {
  const t = copy;

  return (
    <>
      <div className="inside-fan">
        <div
          ref={stage}
          className="inside-stage"
          role="region"
          aria-label={t.gallery}
          aria-live={rotating ? "off" : "polite"}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onPointerLeave={onPointerCancel}
          onFocusCapture={(event) =>
            onKeyboardFocus(event.target.matches(":focus-visible"))
          }
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              onKeyboardFocus(false);
          }}
        >
          {([0, 1] as const).map((layer) => {
            const paintCenter = layer === base ? from : ordinal;
            const announced = layer === (moving ? 1 - base : base);
            return (
              <div
                className="inside-deck-layer"
                key={layer}
                data-base={layer === base}
                aria-hidden={!announced}
              >
                {allOffsets.map((offset) => {
                  const cardOrdinal = ordinal + offset;
                  const feature = featureAt(cardOrdinal);
                  const [title, detail] = t.features[feature];
                  const depth = Math.abs(offset);
                  const front = depth === 0;
                  const shown = depth <= 2;
                  return (
                    <article
                      key={cardOrdinal}
                      className="inside-card"
                      data-slot={offset}
                      data-feature={feature}
                      data-front={front}
                      data-show-copy={cardOrdinal === paintCenter}
                      data-shown={shown}
                      data-entering={shown && Math.abs(cardOrdinal - from) > 2}
                      inert={!shown}
                      style={
                        {
                          "--deck-offset": offset,
                          "--deck-depth": depth,
                          "--deck-rank": Math.max(
                            0,
                            6 - Math.abs(cardOrdinal - paintCenter),
                          ),
                        } as CSSProperties
                      }
                    >
                      <div className="inside-card-surface">
                        <div className="inside-card-main" aria-hidden={!front}>
                          <FeatureArt feature={feature} locale={locale} />
                          <div className="inside-card-caption">
                            <h3>{title}</h3>
                            <p>{detail}</p>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            );
          })}
          <div className="inside-hit-map">
            {clickOffsets.map((offset) => {
              const showFeature = featureAt(ordinal + offset);
              return (
                <button
                  key={offset}
                  className="inside-card-hit"
                  data-hit={offset}
                  type="button"
                  tabIndex={offset === 0 ? 0 : -1}
                  aria-label={
                    offset === 0
                      ? t.next
                      : `${t.show} ${t.features[showFeature][0]}`
                  }
                  onClick={() => onShow(offset)}
                />
              );
            })}
          </div>
        </div>
      </div>
      <div
        className="inside-dots"
        role="group"
        aria-label={t.pagination}
        onKeyDown={onKeyDown}
      >
        {slides.map((feature, i) => (
          <button
            key={feature}
            type="button"
            aria-label={`${t.show} ${t.features[feature][0]}`}
            aria-current={wrap(ordinal) === i ? "true" : undefined}
            onClick={() => onSelect(i)}
          />
        ))}
      </div>
    </>
  );
}
