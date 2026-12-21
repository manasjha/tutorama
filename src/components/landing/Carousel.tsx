"use client";

import Image, { getImageProps } from "next/image";
import { useEffect, useRef, useState } from "react";
import { analyticsEvents as events } from "@/lib/analytics/events";
import { report } from "@/features/booking/landing-intent";

const sizes = "(min-width: 960px) 50vw, (min-width: 620px) 600px, 100vw";

const slides = [
  [
    "01-pricing",
    "Your first one-to-one home tuition for ₹199 for eligible families. Try a class. No monthly commitment.",
  ],
  ["02-home-tuition", "Your home. Their classroom. Personal, one-to-one tuition at your doorstep."],
  ["03-chapter-booking", "Book by chapter, not by month. Choose exactly what your child needs to learn."],
  ["04-lesson-plans-reports", "Every class planned and tracked. Lesson plans before, learning reports after."],
];

export function Carousel({ reports, offer }: { reports: boolean; offer: boolean }) {
  const items = slides.slice(offer ? 0 : 1, reports ? 4 : 3);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [broken, setBroken] = useState<string[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const start = useRef(0);
  const mode = useRef("auto");
  const last = useRef("");
  const [id, alt] = items[index];
  const count = items.length;
  const nextId = items[(index + 1) % count][0];
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const check = () => {
      if (motion.matches) setPaused(true);
    };
    check();
    motion.addEventListener("change", check);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(root.current!);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", check);
    };
  }, []);
  useEffect(() => {
    if (!visible) return;
    if (last.current !== id) {
      last.current = id;
      report(events.landingHeroSlideViewed, { slide_id: id, index, mode: mode.current });
    }
    if (paused) return;
    const warmup = setTimeout(() => {
      const { props } = getImageProps({
        src: `/illustrations/landing/hero/${nextId}.webp`, alt: "", width: 1536, height: 1152, sizes,
      });
      const image = new window.Image();
      image.fetchPriority = "low";
      image.sizes = sizes;
      image.srcset = props.srcSet ?? "";
      image.src = props.src;
    }, 3000);
    const timer = setTimeout(() => {
      mode.current = "auto";
      setIndex((index + 1) % count);
    }, 5000);
    return () => { clearTimeout(warmup); clearTimeout(timer); };
  }, [visible, paused, index, count, id, nextId]);

  function move(next: number, action: string) {
    mode.current = "manual";
    setPaused(true);
    setIndex((next + count) % count);
    report(events.landingCarouselInteracted, { action });
  }

  return (
    <div
      ref={root}
      role="region"
      aria-label="Home tuition highlights"
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onFocus={(e) => {
        if (e.target.matches(":focus-visible")) setPaused(true);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          move(index + (e.key === "ArrowRight" ? 1 : -1), "keyboard");
        }
      }}
    >
      <div
        className="lp-slide"
        onTouchStart={(e) => {
          start.current = e.touches[0].clientX;
          setPaused(true);
        }}
        onTouchEnd={(e) => {
          const delta = start.current - e.changedTouches[0].clientX;
          if (Math.abs(delta) > 40) move(index + Math.sign(delta), "swipe");
        }}
      >
        {broken.includes(id) ? (
          <strong>{alt}</strong>
        ) : (
          <Image
            key={id}
            src={`/illustrations/landing/hero/${id}.webp`}
            width={1536}
            height={1152}
            alt={alt}
            sizes={sizes}
            loading={index === 0 ? "eager" : "lazy"}
            fetchPriority={index === 0 ? "high" : "auto"}
            onError={() => setBroken((old) => [...old, id])}
          />
        )}
      </div>
      <div className="lp-tools">
        <span>{offer ? "For eligible families" : "Personal tuition"}</span>
        {items.map(([name], i) => (
          <button
            key={name}
            type="button"
            aria-label={`Show slide ${i + 1}`}
            aria-current={index === i}
            onClick={() => move(i, "dot")}
          >
            <i />
          </button>
        ))}
        <button
          type="button"
          aria-label={paused ? "Play slides" : "Pause slides"}
          onClick={() => {
            report(events.landingCarouselInteracted, { action: paused ? "play" : "pause" });
            setPaused(!paused);
          }}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16">
            <path d={paused ? "M4 1L15 8L4 15Z" : "M3 2h4v12H3zM10 2h4v12h-4z"} />
          </svg>
        </button>
      </div>
    </div>
  );
}
