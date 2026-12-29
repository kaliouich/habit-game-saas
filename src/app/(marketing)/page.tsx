import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";
import { HeroPreview } from "@/components/marketing/HeroPreview";

/** Pictogrammes d'une seule couleur, au trait. */
const ICONS: Record<string, string> = {
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19",
  flame: "M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4 0-7 2-10Z",
  medal: "M12 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM8.5 10 6 3h12l-2.5 7",
  palette: "M12 3a9 9 0 0 0 0 18c2 0 2-1.5 1.5-2.5s0-2.5 1.5-2.5h2a4 4 0 0 0 4-4c0-5-4-9-9-9ZM7.5 11h.01M10 7.5h.01M14.5 7.5h.01",
  mood: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8.5 14c1 1.3 2 2 3.500 2s2.500-.7 3.500-2M9 9.500h.01M15 9.500h.01",
  pause: "M9 5v14M15 5v14",
};

export default async function LandingPage() {
  // L'app native (Capacitor) ET le navigateur chargent tous les deux "/" en
  // entrée (server.url dans capacitor.config.ts, pas de bundle statique
  // séparé) — sans ce check, un utilisateur déjà connecté revoyait la page
  // marketing à chaque ouverture de l'app/du site au lieu d'atterrir
  // directement sur son tableau de bord.
  const session = await auth();
  if (session?.user?.id) {
    redirect("/app");
  }

  const t = await getTranslations("Marketing");
  const locale = await getLocale();
  const shot = ["en", "fr", "es", "ar"].includes(locale) ? locale : "en";
  // Se remplit tout seul dès que la fiche Play Store existe — même mécanique
  // que isStripeConfigured()/isAiOnboardingConfigured() : le badge n'apparaît
  // jamais tant que le lien pointerait dans le vide.
  const playStoreUrl = process.env.NEXT_PUBLIC_PLAY_STORE_URL;

  const features = [
    { icon: "sun", title: t("features.score.title"), text: t("features.score.text") },
    { icon: "flame", title: t("features.streaks.title"), text: t("features.streaks.text") },
    { icon: "medal", title: t("features.badges.title"), text: t("features.badges.text") },
    { icon: "palette", title: t("features.skins.title"), text: t("features.skins.text") },
    { icon: "mood", title: t("features.mood.title"), text: t("features.mood.text") },
    { icon: "pause", title: t("features.pause.title"), text: t("features.pause.text") },
  ];

  return (
    <>
      <section className="hero">
        <div className="hero__text">
          <h1 className="hero__title">{t.rich("hero.title", { em: (chunks) => <em>{chunks}</em> })}</h1>
          <p className="hero__subtitle">{t("hero.subtitle", { appName: APP_NAME })}</p>
          <div className="hero__ctas">
            <Link href="/login" className="btn btn--primary btn--hero">
              {t("hero.ctaPrimary")}
            </Link>
            <Link href="/pricing" className="btn btn--secondary btn--hero">
              {t("hero.ctaSecondary")}
            </Link>
          </div>
          {playStoreUrl && (
            <a href={playStoreUrl} className="hero__storebadge" target="_blank" rel="noopener noreferrer">
              <span className="hero__storebadge-icon" aria-hidden>
                ▶
              </span>
              <span>
                <span className="hero__storebadge-eyebrow">{t("hero.getItOn")}</span>
                <span className="hero__storebadge-name">Google Play</span>
              </span>
            </a>
          )}
        </div>
        <p className="hero__note">
          <span>{t("hero.note1")}</span>
          <span>{t("hero.note2")}</span>
          <span>{t("hero.note3")}</span>
        </p>
        {/* Décor : le soleil (score d'exemple) et la montagne du planner. */}
        <div className="hero__sun" aria-hidden="true">82</div>
        <img className="hero__mountain" src="/landing/mountain.webp" alt="" width={2400} height={831} fetchPriority="high" />
      </section>

      <picture className="heroshot">
        <source media="(max-width: 700px)" srcSet={`/landing/planner-${shot}-mobile.jpg`} width={780} height={1500} />
        <img src={`/landing/planner-${shot}.jpg`} alt={t("hero.shotAlt")} width={1600} height={1000} />
      </picture>

      <section className="boarddemo">
        <div>
          <h2 className="features__title">{t("features.board.title")}</h2>
          <p>{t("features.board.text")}</p>
        </div>
        <HeroPreview />
      </section>

      <section id="features" className="features">
        <h2 className="features__title">{t("features.title")}</h2>
        <div className="features__grid">
          {features.map((f) => (
            <div key={f.title} className="featurecard">
              <svg className="featurecard__icon" viewBox="0 0 24 24" aria-hidden>
                <path d={ICONS[f.icon]} />
              </svg>
              <h3 className="featurecard__title">{f.title}</h3>
              <p className="featurecard__text">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="howitworks">
        <h2 className="howitworks__title">{t("howItWorks.title")}</h2>
        <div className="howitworks__steps">
          <div className="howitworks__step">
            <span className="howitworks__num">1</span>
            <h3>{t("howItWorks.step1.title")}</h3>
            <p>{t("howItWorks.step1.text")}</p>
          </div>
          <div className="howitworks__step">
            <span className="howitworks__num">2</span>
            <h3>{t("howItWorks.step2.title")}</h3>
            <p>{t("howItWorks.step2.text")}</p>
          </div>
          <div className="howitworks__step">
            <span className="howitworks__num">3</span>
            <h3>{t("howItWorks.step3.title")}</h3>
            <p>{t("howItWorks.step3.text")}</p>
          </div>
        </div>
      </section>

      <section className="ctaband">
        <h2>{t("cta.title")}</h2>
        <Link href="/login" className="btn btn--primary btn--hero">
          {t("cta.button")}
        </Link>
      </section>
    </>
  );
}
