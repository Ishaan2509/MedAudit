import { existsSync } from "node:fs";
import path from "node:path";
import { Clapperboard, Play } from "lucide-react";
import { Container, SectionHeading } from "./ui";

/**
 * Slot for the customer onboarding video (being produced in /video with Remotion).
 *
 * Drop the rendered files into public/onboarding/ with these names and the next build swaps the
 * "coming soon" frame for the player automatically, no code change needed:
 *   medaudit-onboarding.mp4          (required)
 *   medaudit-onboarding-poster.jpg   (optional, first frame shown before play)
 *   medaudit-onboarding.en.vtt       (optional, English captions)
 */
const DIR = "onboarding";
const FILES = {
  video: "medaudit-onboarding.mp4",
  poster: "medaudit-onboarding-poster.jpg",
  captions: "medaudit-onboarding.en.vtt",
} as const;

function publicFileExists(name: string) {
  try {
    return existsSync(path.join(process.cwd(), "public", DIR, name));
  } catch {
    return false;
  }
}

export function VideoSlot() {
  const hasVideo = publicFileExists(FILES.video);
  const hasPoster = publicFileExists(FILES.poster);
  const hasCaptions = publicFileExists(FILES.captions);

  return (
    <section id="watch" aria-labelledby="watch-title" className="cinema-band relative overflow-hidden py-20 text-white sm:py-28">
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 opacity-60" />
      <Container className="relative">
        <SectionHeading
          id="watch-title"
          tone="light"
          eyebrow="Watch how it works"
          title="Follow one hospital bill from upload to answers."
          intro="A short walkthrough with an illustrative patient. All names, bills and amounts shown are fictional."
          align="center"
        />

        <div className="reveal relative mx-auto mt-12 max-w-5xl">
          {/* Soft light spill behind the frame. */}
          <div aria-hidden="true" className="pointer-events-none absolute -inset-x-10 -inset-y-8 bg-[radial-gradient(50%_50%_at_50%_50%,rgba(127,230,194,0.22),transparent_70%)] blur-2xl" />
          <div className="relative bg-gradient-to-b from-white/20 to-white/[0.04] p-px shadow-[0_60px_120px_-40px_rgba(0,0,0,0.8)]">
            {hasVideo ? (
              // Captions: the narration is burned into the picture, and the .vtt track below is added when present.
              // eslint-disable-next-line jsx-a11y/media-has-caption
              <video
                className="aspect-video w-full bg-[#071b16]"
                width={1920}
                height={1080}
                controls
                playsInline
                preload="none"
                poster={hasPoster ? `/${DIR}/${FILES.poster}` : undefined}
                aria-label="MedAudit onboarding video"
              >
                <source src={`/${DIR}/${FILES.video}`} type="video/mp4" />
                {hasCaptions ? <track src={`/${DIR}/${FILES.captions}`} kind="captions" srcLang="en" label="English" /> : null}
                <a href={`/${DIR}/${FILES.video}`}>Download the video</a>
              </video>
            ) : (
              <ComingSoon />
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}

function ComingSoon() {
  return (
    <div className="relative grid aspect-video w-full place-items-center overflow-hidden bg-[#071b16]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_50%_45%,#16453a_0%,transparent_70%)]" />
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
      {/* Letterbox bars for a cinematic frame. */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[7%] bg-black/30" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[7%] bg-black/30" />

      <div className="relative flex flex-col items-center px-6 text-center">
        <span aria-hidden="true" className="relative grid h-16 w-16 place-items-center rounded-full bg-white/10 ring-1 ring-white/25 backdrop-blur sm:h-20 sm:w-20">
          <span className="absolute inset-0 animate-ping rounded-full bg-white/10 [animation-duration:2.4s] motion-reduce:animate-none" />
          <Play size={26} className="translate-x-0.5 text-white" fill="currentColor" />
        </span>
        <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-sage-soft">
          <Clapperboard size={13} aria-hidden="true" />
          Video coming soon
        </p>
        <p className="mt-3 max-w-md text-sm leading-6 text-[#c9dcd2] sm:text-base">
          Our onboarding walkthrough is in production. Until then, the steps above show exactly what happens to your bill.
        </p>
      </div>
    </div>
  );
}
