import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ClipboardList,
  FileSearch,
  MessageSquareText,
} from 'lucide-react';
import ClarityEngine3D from './ClarityEngine3D.jsx';
import ScrollStorytelling from './ScrollStorytelling.jsx';
import {
  HERO_CONTAINER_VARIANTS,
  HERO_ITEM_VARIANTS,
  SPRINGS,
  VIEWPORT_ONCE,
  usePointerCapability,
} from '../utils/motion.js';

const STEPS = [
  {
    number: '01',
    icon: MessageSquareText,
    title: 'Paste the request',
    description:
      'Drop in a raw email, Slack thread, or discovery note. Infera preserves every character verbatim.',
  },
  {
    number: '02',
    icon: FileSearch,
    title: 'Review evidence and gaps',
    description:
      'See confirmed facts tied to exact source quotes, vague wording flagged, and missing decisions surfaced.',
  },
  {
    number: '03',
    icon: ClipboardList,
    title: 'Prepare your project brief',
    description:
      'Edit the brief, adjust the checklist, refine prioritised client questions, and copy when ready.',
  },
];

export default function LandingPage({ onStartReview }) {
  const prefersReduced = useReducedMotion();
  const { isTouch } = usePointerCapability();
  const allowHoverLift = !prefersReduced && !isTouch;

  return (
    <div className="py-10 sm:py-16 lg:py-20 space-y-20 sm:space-y-24">
      {/* Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <motion.div
          variants={prefersReduced ? undefined : HERO_CONTAINER_VARIANTS}
          initial={prefersReduced ? false : 'hidden'}
          animate="visible"
          className="lg:col-span-6 space-y-6"
        >
          <motion.p
            variants={prefersReduced ? undefined : HERO_ITEM_VARIANTS}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-paper border border-border text-xs font-medium text-plum shadow-card"
          >
            <span className="w-2 h-2 rounded-full bg-citrus border border-plum/20" aria-hidden="true" />
            AI suggests. Evidence supports. Humans decide.
          </motion.p>

          <motion.h1
            variants={prefersReduced ? undefined : HERO_ITEM_VARIANTS}
            className="text-4xl sm:text-5xl font-semibold tracking-tight text-plum leading-[1.08]"
          >
            Make every project request{' '}
            <span className="relative inline-block">
              <span className="relative z-10">make sense.</span>
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-1 h-3 bg-citrus/75 -z-0 rounded-sm"
              />
            </span>
          </motion.h1>

          <motion.p
            variants={prefersReduced ? undefined : HERO_ITEM_VARIANTS}
            className="text-base sm:text-lg text-muted leading-relaxed max-w-xl"
          >
            Paste a client&rsquo;s request. Find the gaps. Build a clear, reviewable project brief
            before you commit.
          </motion.p>

          <motion.div
            variants={prefersReduced ? undefined : HERO_ITEM_VARIANTS}
            className="flex flex-wrap items-center gap-3 pt-2"
          >
            <motion.button
              type="button"
              onClick={onStartReview}
              whileHover={allowHoverLift ? { y: -1 } : undefined}
              whileTap={prefersReduced ? undefined : { scale: 0.985 }}
              transition={SPRINGS.snappy}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-iris text-paper text-sm sm:text-base font-medium hover:bg-iris-deep transition-colors shadow-card focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
            >
              Review a project request
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </motion.button>
            <a
              href="#how-it-works"
              className="inline-flex items-center justify-center px-4 py-3 rounded-lg text-sm font-medium text-plum hover:bg-iris-soft/70 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
            >
              See how it works
            </a>
          </motion.div>
        </motion.div>

        {/* The Clarity Engine — interactive 3D preview (strictly static sample content) */}
        <div className="lg:col-span-6">
          <ClarityEngine3D />
        </div>
      </section>

      {/* Scroll-driven 3D Storytelling */}
      <ScrollStorytelling />

      {/* How it works */}
      <section id="how-it-works" className="space-y-8 scroll-mt-24">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-xs uppercase tracking-wider text-iris font-medium">
            How it works
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-plum">
            From informal message to reviewable plan in three steps.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <motion.article
                key={step.number}
                initial={prefersReduced ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={VIEWPORT_ONCE}
                transition={
                  prefersReduced
                    ? { duration: 0.1 }
                    : { ...SPRINGS.tactile, delay: index * 0.06 }
                }
                whileHover={
                  allowHoverLift
                    ? { y: -4, transition: SPRINGS.snappy }
                    : undefined
                }
                className="bg-paper border border-border rounded-2xl p-6 shadow-card hover:shadow-elevated transition-shadow space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="w-10 h-10 rounded-xl bg-iris-soft text-iris flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs font-medium text-muted">{step.number}</span>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-semibold text-plum">{step.title}</h3>
                  <p className="text-sm text-muted leading-relaxed">{step.description}</p>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="pt-8 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-muted">
        <p>
          <span className="font-semibold text-plum">Infera</span> — Clarify before you commit.
        </p>
        <p>No account required. Original requests stay verbatim for review.</p>
      </footer>
    </div>
  );
}
