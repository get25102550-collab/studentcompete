"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { LOCALE_EVENT, readClientLocale, writeClientLocale } from "@/lib/i18n/locale";
import {
  AnimatePresence, LayoutGroup, MotionConfig, animate, motion, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform,
} from "motion/react";
import {
  ArrowRight, Award, BookOpenCheck, Briefcase, CalendarClock, Check, CircleCheckBig, ClipboardCheck, Compass, FileBadge, Flag, FolderCheck,
  GraduationCap, Kanban, LayoutDashboard, Menu, School, Search, Sparkles, Sprout, SquareTerminal, TrendingUp, Trophy, UserPlus, UserRound, Users, X,
} from "lucide-react";
import { Wordmark } from "@/components/ui/core";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { COPY, pick, type Lang } from "./copy";
import type { LandingCompetition, LandingData } from "@/lib/data/landing";

const CONTACT_EMAIL = "studentcompete@gmail.com";

const EASE = [0.2, 0, 0, 1] as const;
const NAV_IDS = ["platform", "how", "competitions", "students"] as const;

/* ---------- small building blocks ---------- */

function Reveal({ children, delay = 0, y = 18, className, style }: { children: ReactNode; delay?: number; y?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <motion.div className={className} style={style} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -60px 0px" }} transition={{ duration: 0.55, ease: EASE, delay }}>
      {children}
    </motion.div>
  );
}

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const item = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } } };

function Stagger({ children, className, style, as = "div" }: { children: ReactNode; className?: string; style?: React.CSSProperties; as?: "div" | "ul" }) {
  const M = as === "ul" ? motion.ul : motion.div;
  return <M className={className} style={style} variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "0px 0px -60px 0px" }}>{children}</M>;
}

/** Four-segment level meter that fills in when scrolled into view. Hatched segment marks a target. */
function LevelMeter({ level, target, labels }: { level: number; target?: number | null; labels?: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, margin: "0px 0px -40px 0px" });
  return (
    <div ref={ref} className="lp-meter">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="lp-meter__cell">
          <div className={`lp-meter__seg${target && i > level && i <= target ? " lp-meter__seg--target" : ""}`}>
            <motion.span className="lp-meter__fill" initial={{ scaleX: 0 }} animate={{ scaleX: seen && i <= level ? 1 : 0 }}
              transition={{ duration: 0.45, ease: EASE, delay: 0.12 * i }} />
          </div>
          {labels && <span className={`lp-meter__lbl${i === level ? " on" : ""}`}>{labels[i - 1]}</span>}
        </div>
      ))}
    </div>
  );
}

function Bars({ level }: { level: number }) {
  return <span className="sc-bars" aria-hidden="true">{[1, 2, 3, 4].map((i) => <i key={i} className={i <= level ? "on" : ""} />)}</span>;
}

function LevelChip({ level, lang }: { level: number; lang: Lang }) {
  if (!level) return <span className="lp-chip lp-chip--warn">{pick(COPY.insufficient, lang)}</span>;
  return <span className="lp-chip"><Bars level={level} />L{level} {pick(COPY.levels[level - 1], lang)}</span>;
}

/** Counts up from 0 when visible. */
function CountUp({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!seen || reduce) return;
    const c = animate(0, to, { duration: 1.1, ease: EASE, onUpdate: (x) => setV(Math.round(x)) });
    return () => c.stop();
  }, [seen, to, reduce]);
  return <span ref={ref}>{reduce ? to : v}{suffix}</span>;
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <span className="lp-eyebrow">{children}</span>;
}

function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const i = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  return <span className="sc-avatar" style={{ ["--s" as string]: size + "px", fontSize: Math.max(10, size * 0.38) }} aria-hidden="true">{i}</span>;
}

/* ---------- language preference (persisted, SSR-safe) ---------- */
const LANG_EVENT = LOCALE_EVENT;
function readLang(): Lang {
  return readClientLocale();
}
function subscribeLang(cb: () => void) {
  window.addEventListener(LANG_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(LANG_EVENT, cb); window.removeEventListener("storage", cb); };
}
function setLang(l: Lang) {
  writeClientLocale(l);
}

/* ---------- page ---------- */

export function Landing({ data }: { data: LandingData }) {
  const lang = useSyncExternalStore(subscribeLang, readLang, () => "th" as Lang);
  const t = (p: readonly [string, string]) => pick(p, lang);
  const reduce = useReducedMotion();
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string>("");

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id === "top" ? "" : e.target.id)), { rootMargin: "-45% 0px -50% 0px" });
    ["top", ...NAV_IDS].forEach((id) => { const el = document.getElementById(id); if (el) io.observe(el); });
    return () => { window.removeEventListener("scroll", onScroll); io.disconnect(); };
  }, []);

  // Top scroll progress bar
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });

  // Signed-in visitors who click these are sent on to /dashboard by the proxy.
  const primaryHref = "/signup";
  const primaryLabel = t(COPY.heroCta);

  return (
    <MotionConfig reducedMotion="user">
      <div className="lp" lang={lang}>
        <a href="#main" className="lp-skip">{lang === "th" ? "ข้ามไปยังเนื้อหา" : "Skip to content"}</a>
        <motion.div className="lp-progress" style={{ scaleX: progress }} aria-hidden="true" />

        {/* NAV */}
        <header className={`lp-nav${scrolled ? " is-scrolled" : ""}`}>
          <div className="lp-wrap lp-nav__inner">
            <a href="#top" aria-label="StudentCompete" className="lp-nav__brand"><Wordmark size={20} /></a>
            <nav className="lp-nav__links hide-mobile" aria-label={lang === "th" ? "เมนูหลัก" : "Main"}>
              <LayoutGroup id="nav">
                {NAV_IDS.map((id) => (
                  <a key={id} href={`#${id}`} className={`lp-nav__link${active === id ? " on" : ""}`} aria-current={active === id ? "true" : undefined}>
                    {active === id && <motion.span layoutId="nav-pill" className="lp-nav__pill" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                    <span style={{ position: "relative" }}>{t(COPY.nav[id])}</span>
                  </a>
                ))}
              </LayoutGroup>
            </nav>
            <div className="lp-nav__actions hide-mobile">
              <LangSwitch lang={lang} setLang={setLang} label={t(COPY.language)} />
              <Link href="/explore" className="sc-btn sc-btn--ghost sc-btn--sm">{t(COPY.viewComps)}</Link>
              <Link href="/signup" className="sc-btn sc-btn--ghost sc-btn--sm">{t(COPY.signupFree)}</Link>
              <Link href="/login" className="sc-btn sc-btn--primary sc-btn--sm">{t(COPY.login)}</Link>
            </div>
            <ThemeToggle className="sc-btn--sm lp-nav__theme" />
            <button type="button" className="sc-btn sc-btn--outline sc-btn--sm show-mobile lp-nav__burger" aria-expanded={menu} aria-controls="lp-menu"
              aria-label={menu ? "Close menu" : "Open menu"} onClick={() => setMenu((m) => !m)}>
              {menu ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
          <AnimatePresence>
            {menu && (
              <motion.div id="lp-menu" className="lp-menu show-mobile" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
                {NAV_IDS.map((id) => <a key={id} href={`#${id}`} onClick={() => setMenu(false)} className="lp-menu__link">{t(COPY.nav[id])}<ArrowRight size={16} /></a>)}
                <div className="lp-menu__row"><span className="sc-body-sm sc-secondary">{t(COPY.language)}</span><LangSwitch lang={lang} setLang={setLang} label={t(COPY.language)} /></div>
                <div className="lp-menu__ctas">
                  <Link href="/login" className="sc-btn sc-btn--primary sc-btn--block">{t(COPY.login)}</Link>
                  <Link href="/signup" className="sc-btn sc-btn--outline sc-btn--block">{t(COPY.signupFree)}</Link>
                  <Link href="/explore" className="sc-btn sc-btn--ghost sc-btn--block">{t(COPY.viewComps)}</Link>
                  <Link href="/about" className="sc-btn sc-btn--ghost sc-btn--block">{t(COPY.about)}</Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <main id="main">
          <Hero lang={lang} primaryHref={primaryHref} primaryLabel={primaryLabel} reduce={!!reduce} data={data} />
          <Proof lang={lang} data={data} />
          <Problem lang={lang} />
          <Platform lang={lang} reduce={!!reduce} />
          <Intelligence lang={lang} />
          <LearningPath lang={lang} />
          <Competitions lang={lang} data={data} />
          <TeamsSection lang={lang} />
          <PortfolioSection lang={lang} />
          <Audience lang={lang} />
          <FinalCta lang={lang} primaryHref={primaryHref} reduce={!!reduce} />
        </main>
        <Footer lang={lang} />
      </div>
    </MotionConfig>
  );
}

function LangSwitch({ lang, setLang, label }: { lang: Lang; setLang: (l: Lang) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="lp-lang">
      {(["th", "en"] as const).map((l) => (
        <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} className={lang === l ? "on" : ""}>
          {lang === l && <motion.span layoutId={`lang-pill-${label}`} className="lp-lang__pill" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
          <span style={{ position: "relative" }}>{l === "th" ? "ไทย" : "EN"}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------- HERO ---------- */

/** Splits a headline into chunks for the word-by-word entrance. Thai copy marks breaks with zero-width spaces. */
function splitWords(text: string): string[] {
  return text.split(/\u200b|(?<= )/).filter(Boolean);
}

function Hero({ lang, primaryHref, primaryLabel, reduce, data }: { lang: Lang; primaryHref: string; primaryLabel: string; reduce: boolean; data: LandingData }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [0, 90]);
  const textY = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [0, -40]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, reduce ? 1 : 0.3]);
  // Pointer tilt on the product preview
  const mx = useMotionValue(0), my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], reduce ? [0, 0] : [5, -5]), { stiffness: 150, damping: 18 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], reduce ? [0, 0] : [-6, 6]), { stiffness: 150, damping: 18 });
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  };
  const reset = () => { mx.set(0); my.set(0); };
  const words = splitWords(t(COPY.heroH));

  const skills = [
    { name: t(COPY.pyName), level: 3, target: 4 },
    { name: lang === "th" ? "การวิเคราะห์ข้อมูล" : "Data Analysis", level: 2, target: 3 },
    { name: lang === "th" ? "สถิติ" : "Statistics", level: 3, target: null },
    { name: lang === "th" ? "การทำงานเป็นทีม" : "Teamwork", level: 0, target: null },
  ];
  const gap = [
    { name: "Python", c: 3, r: 3 }, { name: lang === "th" ? "การวิเคราะห์ข้อมูล" : "Data analysis", c: 2, r: 3 }, { name: lang === "th" ? "การนำเสนอข้อมูลด้วยภาพ" : "Data visualisation", c: 2, r: 2 },
  ];

  return (
    <section id="top" ref={ref} className="lp-hero">
      <div className="lp-hero__glow" aria-hidden="true" />
      <div className="lp-wrap lp-hero__grid">
        <motion.div className="lp-hero__copy" style={{ y: textY, opacity: fade }}>
          <span className="lp-pill lp-in" style={{ ["--rise" as string]: "8px", ["--dur" as string]: "0.5s" }}>{t(COPY.tagline)}</span>
          <h1 className="lp-h1" key={lang}>
            {words.map((w, i) => (
              <span key={i} className="lp-word lp-in" style={{ ["--rise" as string]: "0.5em", ["--d" as string]: `${0.08 + i * 0.06}s` }}>
                {w}
              </span>
            ))}
          </h1>
          <p className="lp-lead lp-in" style={{ ["--d" as string]: "0.35s" }}>{t(COPY.heroP)}</p>
          <div className="lp-ctas lp-in" style={{ ["--d" as string]: "0.45s" }}>
            <motion.span whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}><Link href={primaryHref} className="sc-btn sc-btn--primary sc-btn--lg">{primaryLabel}<ArrowRight size={18} aria-hidden /></Link></motion.span>
            <motion.span whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}><Link href="/explore" className="sc-btn sc-btn--outline sc-btn--lg"><Trophy size={18} aria-hidden />{t(COPY.viewComps)}</Link></motion.span>
          </div>
          <div className="lp-trust lp-in" style={{ ["--rise" as string]: "0px", ["--d" as string]: "0.6s" }}>
            {data.openCompetitions > 0 ? (
              <>
                <span className="lp-trust__icon" aria-hidden="true"><CircleCheckBig size={18} /></span>
                <p>
                  <strong>{lang === "th" ? `เปิดรับสมัครตอนนี้ ${data.openCompetitions} การแข่งขัน` : `${data.openCompetitions} competitions open now`}</strong>
                  {data.openCamps > 0 && (lang === "th" ? ` และ ${data.openCamps} ค่ายวิชาการ` : ` and ${data.openCamps} academic camps`)}
                  <br />{t(COPY.trustFree)}
                </p>
              </>
            ) : <p>{t(COPY.trust)}</p>}
          </div>
        </motion.div>

        <motion.div className="lp-hero__preview" style={{ y }} initial={{ opacity: 0, y: 40, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8, ease: EASE, delay: 0.2 }}
          onPointerMove={onMove} onPointerLeave={reset}>
          <motion.div className="lp-app" style={{ rotateX: rx, rotateY: ry, transformPerspective: 1200 }}>
            <div className="lp-app__rail hide-mobile" aria-hidden="true">
              {[LayoutDashboard, Compass, Sprout, Trophy, Users, Briefcase].map((I, i) => <span key={i} className={i === 0 ? "on" : ""}><I size={18} /></span>)}
            </div>
            <div className="lp-app__body">
              <div className="lp-app__top">
                <span className="lp-app__search"><Search size={14} aria-hidden />{lang === "th" ? "ค้นหาทักษะ การแข่งขัน" : "Search skills, competitions"}</span>
                <Avatar name="Nicha Wongsakul" size={28} />
              </div>
              <div className="lp-app__greet">
                <div><strong>{t(COPY.morning)}{lang === "th" ? "ณิชา" : "Nicha"}</strong><span>{t(COPY.pfMeta)}</span></div>
                <div className="lp-app__growth"><span>{t(COPY.growthTerm)}</span><div className="lp-dots">{[1, 2, 3, 4, 5].map((i) => <motion.i key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.6 + i * 0.08, type: "spring", stiffness: 400, damping: 20 }} className={i <= 3 ? "on" : ""} />)}</div></div>
              </div>
              <div className="lp-app__grid">
                <div className="lp-card">
                  <div className="lp-card__head"><strong>{t(COPY.skillLevels)}</strong><span className="lp-muted">{t(COPY.targetHatched)}</span></div>
                  {skills.map((s) => (
                    <div key={s.name} className="lp-skillrow">
                      <span>{s.name}</span>
                      {s.level ? <LevelMeter level={s.level} target={s.target} /> : <span className="lp-chip lp-chip--warn">{t(COPY.insufficient)}</span>}
                    </div>
                  ))}
                </div>
                <div className="lp-card">
                  <div className="lp-card__head"><strong>{t(COPY.skillGap)}</strong><span className="lp-muted">{t(COPY.forLbl)}Open Data Youth Challenge</span></div>
                  {gap.map((g) => (
                    <div key={g.name} className="lp-gaprow">
                      <span>{g.name}</span>
                      <span className="lp-gaprow__vals"><span>{t(COPY.you)} L{g.c}</span><span className="lp-muted">{t(COPY.required)} L{g.r}</span>
                        {g.c >= g.r ? <CircleCheckBig size={14} className="lp-ok" aria-label="met" /> : <TrendingUp size={14} className="lp-warn" aria-label="gap" />}</span>
                    </div>
                  ))}
                  <div className="lp-card__head" style={{ marginTop: 10 }}><strong>{t(COPY.nextSteps)}</strong></div>
                  <div className="lp-next"><BookOpenCheck size={16} aria-hidden /><span>{lang === "th" ? "การจัดการข้อมูลด้วย pandas" : "Data manipulation with pandas"}</span></div>
                  <div className="lp-next"><SquareTerminal size={16} aria-hidden /><span>{lang === "th" ? "งานปฏิบัติ: ทำความสะอาดชุดข้อมูลจริง" : "Practical task: clean a real dataset"}</span></div>
                </div>
              </div>
              <div className="lp-card">
                <div className="lp-card__head"><strong>{t(COPY.recComps)}</strong></div>
                <div className="lp-minicomps">
                  <div className="lp-minicomp"><span className="lp-minicomp__cat">{t(COPY.cats.data)}</span><strong>Open Data Youth Challenge</strong><span className="sc-rec sc-rec--ready"><CircleCheckBig size={13} aria-hidden />{t(COPY.rec.ready)}</span></div>
                  <div className="lp-minicomp"><span className="lp-minicomp__cat">{t(COPY.cats.innovation)}</span><strong>Campus Climate Hackathon</strong><span className="sc-rec sc-rec--growth"><TrendingUp size={13} aria-hidden />{t(COPY.rec.growth)}</span></div>
                </div>
              </div>
            </div>
          </motion.div>
          <p className="lp-note">{t(COPY.previewNote)}</p>
        </motion.div>
      </div>
    </section>
  );
}

/* ---------- PROBLEM ---------- */

function Problem({ lang }: { lang: Lang }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  return (
    <section className="lp-sec">
      <div className="lp-wrap">
        <Reveal className="lp-sechead lp-sechead--center"><Eyebrow>{t(COPY.probEyebrow)}</Eyebrow><h2 className="lp-h2">{t(COPY.probH)}</h2></Reveal>
        <Stagger className="lp-grid3">
          {COPY.problems.map(([title, body], i) => (
            <motion.article key={i} variants={item} className="lp-problem" whileHover={{ y: -4 }}>
              <span className="lp-problem__n">0{i + 1}</span>
              <h3>{t(title)}</h3>
              <p>{t(body)}</p>
            </motion.article>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

/* ---------- PLATFORM (scroll-drawn timeline) ---------- */

function Platform({ lang, reduce }: { lang: Lang; reduce: boolean }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 85%", "end 55%"] });
  const line = useSpring(scrollYProgress, { stiffness: 120, damping: 28 });
  const icons = [Compass, ClipboardCheck, Sprout, Trophy, Briefcase];
  return (
    <section id="platform" className="lp-sec lp-sec--white">
      <div className="lp-wrap">
        <Reveal className="lp-sechead"><Eyebrow>{t(COPY.platEyebrow)}</Eyebrow><h2 className="lp-h2">{t(COPY.platH)}</h2><p className="lp-lead">{t(COPY.platP)}</p></Reveal>
        <div ref={ref} className="lp-stages">
          <div className="lp-stages__track" aria-hidden="true"><motion.div className="lp-stages__line" style={{ scaleX: reduce ? 1 : line }} /></div>
          <div className="lp-stages__track lp-stages__track--v" aria-hidden="true"><motion.div className="lp-stages__line lp-stages__line--v" style={{ scaleY: reduce ? 1 : line }} /></div>
          {COPY.stages.map(([title, body], i) => {
            const I = icons[i];
            return (
              <Reveal key={i} delay={i * 0.08} className="lp-stage">
                <motion.span className={`lp-stage__node${i === 4 ? " is-last" : ""}`} whileHover={{ scale: 1.08, rotate: -4 }}><I size={22} aria-hidden /></motion.span>
                <span className="lp-stage__n">0{i + 1}</span>
                <h3>{t(title)}</h3>
                <p>{t(body)}</p>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ---------- STUDENT INTELLIGENCE ---------- */

function Intelligence({ lang }: { lang: Lang }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  const labels = COPY.levels.map((l) => t(l));
  const evIcons = [BookOpenCheck, SquareTerminal, FolderCheck];
  const confIcons = [UserRound, ClipboardCheck, Award];
  return (
    <section id="how" className="lp-sec">
      <div className="lp-wrap">
        <Reveal className="lp-sechead lp-sechead--center"><Eyebrow>{t(COPY.intEyebrow)}</Eyebrow><h2 className="lp-h2">{t(COPY.intH)}</h2><p className="lp-lead">{t(COPY.intP)}</p></Reveal>
        <Reveal className="lp-panel lp-intel">
          <div className="stack">
            <div className="lp-intel__title">
              <span className="lp-iconbox"><SquareTerminal size={20} aria-hidden /></span>
              <div><h3>{t(COPY.pyName)}</h3><span className="lp-muted">{t(COPY.pyMeta)}</span></div>
            </div>
            <LevelChip level={3} lang={lang} />
            <div><strong className="lp-small">{t(COPY.lvl3)}</strong><LevelMeter level={3} labels={labels} /></div>
            <blockquote className="lp-quote">{t(COPY.quote)}</blockquote>
            <span className="lp-label">{t(COPY.evidenceLbl)}</span>
            <Stagger className="stack-sm">
              {COPY.evidence.map(([title, meta], i) => {
                const I = evIcons[i];
                return (
                  <motion.div key={i} variants={item} className="lp-evidence" whileHover={{ x: 4 }}>
                    <span className="lp-iconbox lp-iconbox--sm"><I size={16} aria-hidden /></span>
                    <div><strong>{t(title)}</strong><span className="lp-muted">{t(meta)}</span></div>
                    <LevelChip level={3} lang={lang} />
                  </motion.div>
                );
              })}
            </Stagger>
          </div>
          <div className="stack">
            <span className="lp-label">{t(COPY.breakdownLbl)}</span>
            {COPY.breakdown.map(([name, kind, level, target], i) => (
              <div key={i} className="lp-breakdown">
                <div><strong>{t(name)}</strong><span className="lp-muted">{t(kind)}</span></div>
                <LevelMeter level={level} target={target} labels={labels} />
              </div>
            ))}
            <span className="lp-label" style={{ marginTop: 8 }}>{t(COPY.confLbl)}</span>
            <Stagger className="lp-grid3 lp-grid3--tight">
              {COPY.confidence.map(([tag, body], i) => {
                const I = confIcons[i];
                return (
                  <motion.div key={i} variants={item} className={`lp-conf${i === 2 ? " is-strong" : ""}`}>
                    <span className="lp-conf__tag"><I size={13} aria-hidden />{t(tag)}</span>
                    <p>{t(body)}</p>
                  </motion.div>
                );
              })}
            </Stagger>
          </div>
        </Reveal>
        <Reveal><p className="lp-disclaimer">{t(COPY.disclaimer)}</p></Reveal>
      </div>
    </section>
  );
}

/* ---------- LEARNING PATH (interactive HS/Uni toggle) ---------- */

function LearningPath({ lang }: { lang: Lang }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  const [stage, setStage] = useState<"hs" | "uni">("uni");
  const p = COPY.path[stage];
  const states = ["done", "now", "next", "last"] as const;
  return (
    <section className="lp-sec lp-sec--white">
      <div className="lp-wrap lp-split">
        <Reveal className="lp-sechead" style={{ margin: 0 }}>
          <Eyebrow>{t(COPY.pathEyebrow)}</Eyebrow><h2 className="lp-h2">{t(COPY.pathH)}</h2>
          <div className="lp-seg" role="tablist" aria-label={t(COPY.pathEyebrow)}>
            {(["hs", "uni"] as const).map((s) => (
              <button key={s} role="tab" aria-selected={stage === s} type="button" onClick={() => setStage(s)} className={stage === s ? "on" : ""}>
                {stage === s && <motion.span layoutId="seg-pill" className="lp-seg__pill" transition={{ type: "spring", stiffness: 450, damping: 34 }} />}
                <span style={{ position: "relative", display: "inline-flex", gap: 6, alignItems: "center" }}>{s === "hs" ? <School size={15} aria-hidden /> : <GraduationCap size={15} aria-hidden />}{t(s === "hs" ? COPY.hsBtn : COPY.uniBtn)}</span>
              </button>
            ))}
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={stage} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }} className="lp-focus">
              <span className="lp-label">{t(COPY.focusFor)}{t(p.stageName)}</span>
              <p>{t(p.focus)}</p>
              <div className="lp-fromto">
                <div><span className="lp-muted">{t(COPY.current)}</span><LevelChip level={p.from} lang={lang} /></div>
                <ArrowRight size={18} aria-hidden className="lp-muted" />
                <div><span className="lp-muted">{t(COPY.target)}</span><LevelChip level={p.to} lang={lang} /></div>
              </div>
              <div className="lp-pathprog"><span>{t(COPY.pathProg)}</span><span className="lp-muted">{t(COPY.stepsDone)}</span></div>
              <div className="lp-bar"><motion.div className="lp-bar__fill" initial={{ width: 0 }} whileInView={{ width: "25%" }} viewport={{ once: true }} transition={{ duration: 0.8, ease: EASE }} /></div>
            </motion.div>
          </AnimatePresence>
        </Reveal>
        <div className="lp-panel">
          <AnimatePresence mode="wait">
            <motion.ol key={stage} className="lp-steps" initial="hidden" animate="show" exit={{ opacity: 0, transition: { duration: 0.15 } }} variants={stagger}>
              {p.steps.map(([title, body], i) => {
                const st = states[i];
                return (
                  <motion.li key={i} variants={item} className={`lp-step lp-step--${st}`}>
                    <span className="lp-step__mark" aria-hidden="true">{st === "done" ? <Check size={14} /> : i + 1}</span>
                    <div className="lp-step__body">
                      <div className="lp-step__top"><strong>{t(title)}</strong><span className={`lp-chip lp-chip--${st}`}>{t(COPY.stepStatus[st])}</span></div>
                      <p>{t(body)}</p>
                    </div>
                  </motion.li>
                );
              })}
            </motion.ol>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

/* ---------- COMPETITIONS (animated filter) ---------- */

/** Real, published competitions (next to close first), straight from the database. */
function Competitions({ lang, data }: { lang: Lang; data: LandingData }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  const list = data.featured;
  return (
    <section id="competitions" className="lp-sec">
      <div className="lp-wrap">
        <Reveal className="lp-sechead lp-sechead--center">
          <Eyebrow>{t(COPY.compEyebrow)}</Eyebrow><h2 className="lp-h2">{t(COPY.compRealH)}</h2>
          <p className="lp-lead">{t(COPY.compRealP)}</p>
        </Reveal>
        {list.length > 0 ? (
          <Stagger className="lp-comps">
            {list.map((c) => <motion.div key={c.id} variants={item} style={{ display: "flex" }}><RealCompCard c={c} lang={lang} /></motion.div>)}
          </Stagger>
        ) : (
          <p className="lp-note" style={{ textAlign: "center" }}>{t(COPY.compEmpty)}</p>
        )}
        <Reveal className="lp-ctas" style={{ justifyContent: "center", marginTop: 28 }}>
          <Link href="/explore" className="sc-btn sc-btn--outline sc-btn--lg">
            {data.openCompetitions > 0
              ? (lang === "th" ? `ดูทั้งหมด ${data.openCompetitions} รายการ` : `See all ${data.openCompetitions} competitions`)
              : t(COPY.viewComps)}
            <ArrowRight size={18} aria-hidden />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

function fmtDate(iso: string, lang: Lang) {
  return new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }).format(new Date(iso + "T12:00:00+07:00"));
}

function RealCompCard({ c, lang }: { c: LandingCompetition; lang: Lang }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  const levels = c.levels.map((l) => t(l === "high_school" ? COPY.hsBtn : COPY.uniBtn)).join(", ");
  return (
    <Link href={`/explore/${c.id}`} className="lp-comp lp-comp--real">
      <div className="lp-comp__img">
        {c.posterUrl
          // eslint-disable-next-line @next/next/no-img-element -- organizer posters come from many hosts
          ? <img src={c.posterUrl} alt="" loading="lazy" decoding="async" />
          : <div className="lp-poster lp-poster--data" aria-hidden="true"><Trophy size={28} /><span>{lang === "th" ? c.categoryTh : c.category}</span></div>}
        <span className={`lp-status lp-status--${c.status}`}>{t(COPY.status[c.status])}</span>
      </div>
      <div className="lp-comp__body">
        <span className="lp-minicomp__cat">{lang === "th" ? c.categoryTh : c.category}</span>
        <h3>{c.title}</h3>
        <span className="lp-muted lp-small">{c.organizer}</span>
        <ul className="lp-comp__meta">
          {c.deadline && <li><CalendarClock size={14} aria-hidden />{lang === "th" ? "สมัครภายใน " : "Apply by "}{fmtDate(c.deadline, lang)}</li>}
          {levels && <li><GraduationCap size={14} aria-hidden />{levels}</li>}
        </ul>
      </div>
    </Link>
  );
}

/* ---------- PROOF: real organizers and freshness ---------- */

function Proof({ lang, data }: { lang: Lang; data: LandingData }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  if (!data.organizers.length) return null;
  const shown = data.organizers.slice(0, 10);
  const more = data.organizerCount - shown.length;
  return (
    <section className="lp-proof" aria-label={t(COPY.proofLbl)}>
      <div className="lp-wrap">
        <p className="lp-proof__lbl">{t(COPY.proofLbl)}</p>
        <ul className="lp-proof__list">
          {shown.map((o) => <li key={o}>{o}</li>)}
          {more > 0 && <li className="lp-proof__more">{lang === "th" ? `และอีก ${more} ผู้จัด` : `and ${more} more`}</li>}
        </ul>
        <p className="lp-proof__note">
          <CircleCheckBig size={14} aria-hidden />
          {t(COPY.proofNote)}
          {data.lastChecked && <> {lang === "th" ? "· ตรวจข้อมูลล่าสุด " : "· Last checked "}{fmtDate(data.lastChecked.slice(0, 10), lang)}</>}
          {" · "}<Link href="/about#data">{t(COPY.proofHow)}</Link>
        </p>
      </div>
    </section>
  );
}

/* ---------- TEAMS (toggleable tasks) ---------- */

function TeamsSection({ lang }: { lang: Lang }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  const [done, setDone] = useState([true, true, false, false, false]);
  const n = done.filter(Boolean).length;
  const icons = [Search, UserPlus, Sparkles, Users, Kanban];
  return (
    <section className="lp-sec lp-sec--white">
      <div className="lp-wrap">
        <Reveal className="lp-sechead"><Eyebrow>{t(COPY.teamEyebrow)}</Eyebrow><h2 className="lp-h2">{t(COPY.teamH)}</h2><p className="lp-lead">{t(COPY.teamP)}</p></Reveal>
        <Stagger className="lp-features">
          {COPY.teamFeatures.map(([title, body], i) => {
            const I = icons[i];
            return (
              <motion.div key={i} variants={item} className="lp-feature" whileHover={{ y: -4 }}>
                <span className="lp-iconbox"><I size={18} aria-hidden /></span><strong>{t(title)}</strong><p>{t(body)}</p>
              </motion.div>
            );
          })}
        </Stagger>
        <Reveal className="lp-panel lp-ws">
          <div className="lp-ws__head"><strong>{t(COPY.wsLbl)}</strong><span className="lp-avatars">{COPY.members.map(([nm]) => <Avatar key={nm} name={nm} size={26} />)}</span></div>
          <div className="lp-ws__grid">
            <div className="stack-sm">
              <span className="lp-label">{t(COPY.membersLbl)}</span>
              {COPY.members.map(([nm, role, lvl]) => (
                <div key={nm} className="lp-member"><Avatar name={nm} size={30} /><div><strong>{nm}</strong><span className="lp-muted">{t(role)}</span></div><span className="lp-chip"><Bars level={lvl} />L{lvl}</span></div>
              ))}
            </div>
            <div className="stack-sm">
              <div className="lp-ws__row"><span className="lp-label">{t(COPY.tasksLbl)}</span><span className="lp-muted lp-small">{lang === "th" ? `เสร็จ ${n} จาก 5` : `${n} of 5 done`} · {t(COPY.tryIt)}</span></div>
              {COPY.tasks.map(([title, who], i) => (
                <button key={i} type="button" className={`lp-task${done[i] ? " is-done" : ""}`} aria-pressed={done[i]} onClick={() => setDone((d) => d.map((x, j) => (j === i ? !x : x)))}>
                  <motion.span className="lp-task__box" animate={{ scale: done[i] ? [1, 1.25, 1] : 1 }} transition={{ duration: 0.25 }}>
                    <AnimatePresence>{done[i] && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}><Check size={12} /></motion.span>}</AnimatePresence>
                  </motion.span>
                  <span className="lp-task__title">{t(title)}</span>
                  <span className="lp-muted lp-small hide-mobile">{who}</span>
                </button>
              ))}
              <div className="lp-ws__row" style={{ marginTop: 8 }}><span className="lp-label">{t(COPY.projProg)}</span><span className="lp-small">{Math.round((n / 5) * 100)}%</span></div>
              <div className="lp-bar"><motion.div className="lp-bar__fill" animate={{ width: `${(n / 5) * 100}%` }} transition={{ type: "spring", stiffness: 160, damping: 22 }} /></div>
            </div>
            <div className="stack-sm">
              <div className="lp-ws__row"><span className="lp-label">{t(COPY.msLbl)}</span><span className="lp-muted lp-small">{t(COPY.msDone)}</span></div>
              <ol className="lp-ms">
                {COPY.milestones.map(([title, date, st], i) => (
                  <li key={i} className={`lp-ms__item lp-ms__item--${st}`}><span className="lp-ms__dot" aria-hidden="true" /><span>{t(title)}</span><span className="lp-muted lp-small">{t(date)}</span></li>
                ))}
              </ol>
            </div>
          </div>
        </Reveal>
        <p className="lp-note" style={{ textAlign: "center" }}>{t(COPY.previewNote)}</p>
      </div>
    </section>
  );
}

/* ---------- PORTFOLIO ---------- */

function PortfolioSection({ lang }: { lang: Lang }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  return (
    <section className="lp-sec">
      <div className="lp-wrap">
        <Reveal className="lp-sechead lp-sechead--center"><Eyebrow>{t(COPY.pfEyebrow)}</Eyebrow><h2 className="lp-h2">{t(COPY.pfH)}</h2><p className="lp-lead">{t(COPY.pfP)}</p></Reveal>
        <Reveal className="lp-panel lp-pf">
          <div className="lp-pf__head"><Avatar name="Nicha Wongsakul" size={56} /><div><h3>Nicha Wongsakul</h3><span className="lp-muted">{t(COPY.pfMeta)}</span></div></div>
          <div className="lp-pf__grid">
            <div className="stack">
              <span className="lp-label">{t(COPY.skillsCap)}</span>
              {COPY.pfSkills.map(([name, lvl, based], i) => (
                <div key={i} className="lp-pfskill"><div className="lp-ws__row"><strong>{t(name)}</strong><LevelChip level={lvl} lang={lang} /></div>{lvl > 0 && <LevelMeter level={lvl} />}<span className="lp-muted lp-small">{t(based)}</span></div>
              ))}
            </div>
            <div className="stack">
              <span className="lp-label">{t(COPY.growthHist)}</span>
              <GrowthBars lang={lang} />
              <span className="lp-label">{t(COPY.projectsLbl)}</span>
              {COPY.projects.map(([title, meta], i) => <div key={i} className="lp-evidence"><span className="lp-iconbox lp-iconbox--sm"><FolderCheck size={16} aria-hidden /></span><div><strong>{t(title)}</strong><span className="lp-muted">{t(meta)}</span></div></div>)}
            </div>
            <div className="stack">
              <span className="lp-label">{t(COPY.compHist)}</span>
              {COPY.history.map(([title, meta, res], i) => <div key={i} className="lp-ws__row lp-hist"><div><strong>{title}</strong><span className="lp-muted lp-small">{t(meta)}</span></div><span className={`lp-chip${i === 0 ? " lp-chip--done" : ""}`}>{t(res)}</span></div>)}
              <span className="lp-label">{t(COPY.achLbl)}</span>
              {COPY.achievements.map((a, i) => { const I = [Award, FileBadge, Flag][i]; return <div key={i} className="lp-next"><I size={16} aria-hidden /><span>{t(a)}</span></div>; })}
            </div>
          </div>
        </Reveal>
        <p className="lp-note" style={{ textAlign: "center" }}>{t(COPY.previewNote)}</p>
      </div>
    </section>
  );
}

function GrowthBars({ lang }: { lang: Lang }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, margin: "0px 0px -40px 0px" });
  return (
    <div ref={ref} className="lp-growth" role="img" aria-label={lang === "th" ? "ระดับ Python เพิ่มจาก 1 เป็น 3 ในหนึ่งปี" : "Python level grew from 1 to 3 over a year"}>
      {COPY.growth.map(([lbl, date, lvl], i) => (
        <div key={i} className="lp-growth__col">
          <div className="lp-growth__track"><motion.div className={`lp-growth__bar lv${lvl}`} initial={{ height: 0 }} animate={{ height: seen ? `${lvl * 25}%` : 0 }} transition={{ duration: 0.6, ease: EASE, delay: i * 0.12 }}><span>{lbl}</span></motion.div></div>
          <span className="lp-muted lp-small">{pick(date, lang)}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- AUDIENCE ---------- */

function Audience({ lang }: { lang: Lang }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  return (
    <section id="students" className="lp-sec lp-sec--white">
      <div className="lp-wrap">
        <Reveal className="lp-sechead lp-sechead--center"><Eyebrow>{t(COPY.whoEyebrow)}</Eyebrow><h2 className="lp-h2">{t(COPY.whoH)}</h2></Reveal>
        <div className="lp-grid2">
          {COPY.audiences.map((a, i) => {
            const I = i === 0 ? School : GraduationCap;
            return (
              <Reveal key={i} delay={i * 0.1}>
                <motion.article className="lp-aud" whileHover={{ y: -6 }}>
                  <span className="lp-iconbox"><I size={22} aria-hidden /></span>
                  <span className="lp-label">{t(a.who)}</span>
                  <h3>{t(a.title)}</h3>
                  <Stagger as="ul" className="lp-aud__list">
                    {a.points.map((p, j) => <motion.li key={j} variants={item}><CircleCheckBig size={16} aria-hidden />{t(p)}</motion.li>)}
                  </Stagger>
                </motion.article>
              </Reveal>
            );
          })}
        </div>
        <Stagger className="lp-stats">
          <motion.div variants={item}><strong><CountUp to={5} /></strong><span>{lang === "th" ? "ด้านทักษะ" : "skill domains"}</span></motion.div>
          <motion.div variants={item}><strong><CountUp to={12} /></strong><span>{lang === "th" ? "ทักษะพร้อมเกณฑ์ประเมิน" : "skills with rubrics"}</span></motion.div>
          <motion.div variants={item}><strong><CountUp to={4} /></strong><span>{lang === "th" ? "ระดับที่อธิบายได้" : "explainable levels"}</span></motion.div>
          <motion.div variants={item}><strong><CountUp to={100} suffix="%" /></strong><span>{lang === "th" ? "ข้อมูลส่วนตัวเป็นค่าเริ่มต้น" : "private by default"}</span></motion.div>
        </Stagger>
      </div>
    </section>
  );
}

/* ---------- FINAL CTA ---------- */

function FinalCta({ lang, primaryHref, reduce }: { lang: Lang; primaryHref: string; reduce: boolean }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const o1 = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [-60, 60]);
  const o2 = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [60, -60]);
  return (
    <section ref={ref} className="lp-cta">
      <motion.span className="lp-cta__orb lp-cta__orb--a" style={{ y: o1 }} aria-hidden="true" />
      <motion.span className="lp-cta__orb lp-cta__orb--b" style={{ y: o2 }} aria-hidden="true" />
      <Reveal className="lp-wrap lp-cta__inner">
        <h2>{t(COPY.ctaH)}</h2>
        <p>{t(COPY.ctaP)}</p>
        <div className="lp-ctas" style={{ justifyContent: "center" }}>
          <motion.span whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}><Link href={primaryHref} className="sc-btn sc-btn--primary sc-btn--lg">{t(COPY.ctaBtn)}<ArrowRight size={18} aria-hidden /></Link></motion.span>
          <motion.span whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}><a href="#platform" className="sc-btn sc-btn--lg lp-btn-ghost-light">{t(COPY.ctaBtn2)}</a></motion.span>
        </div>
      </Reveal>
    </section>
  );
}

function Footer({ lang }: { lang: Lang }) {
  const t = (p: readonly [string, string]) => pick(p, lang);
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer__grid lp-footer__grid--4">
        <div className="stack-sm">
          <Wordmark size={18} />
          <p className="lp-muted lp-small" style={{ margin: 0, maxWidth: 340 }}>{t(COPY.ftDesc)}</p>
          <a className="lp-small" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </div>
        <nav className="lp-footer__col" aria-label={t(COPY.ftExplore)}>
          <strong>{t(COPY.ftExplore)}</strong>
          <Link href="/explore">{t(COPY.ftOpenComps)}</Link>
          <Link href="/explore/camps">{t(COPY.ftCamps)}</Link>
          <Link href="/signup">{t(COPY.signupFree)}</Link>
        </nav>
        <nav className="lp-footer__col" aria-label={t(COPY.ftAbout)}>
          <strong>{t(COPY.ftAbout)}</strong>
          <Link href="/about">{t(COPY.about)}</Link>
          <Link href="/about#data">{t(COPY.proofHow)}</Link>
          <a href={`mailto:${CONTACT_EMAIL}`}>{t(COPY.contact)}</a>
        </nav>
        <nav className="lp-footer__col" aria-label="Legal">
          <strong>{lang === "th" ? "กฎหมาย" : "Legal"}</strong>
          <Link href="/legal/privacy">{t(COPY.privacy)}</Link>
          <Link href="/legal/terms">{t(COPY.terms)}</Link>
        </nav>
      </div>
      <div className="lp-wrap lp-footer__bottom lp-muted lp-small">{t(COPY.copyright)}</div>
    </footer>
  );
}
