import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import PublicLayout from '../layouts/PublicLayout.jsx'

const features = [
  {
    icon: Search,
    title: 'Find the right service',
    description: 'Explore active services and provider details in one clear place.',
  },
  {
    icon: Clock3,
    title: 'Choose a time that works',
    description: 'See available appointment times and book around your schedule.',
  },
  {
    icon: CalendarDays,
    title: 'Keep plans together',
    description: 'Review and manage your appointments from your account.',
  },
]

const steps = [
  ['01', 'Browse', 'Choose a service and provider that meet your needs.'],
  ['02', 'Pick a time', 'Select from available appointment times.'],
  ['03', 'You’re all set', 'Your booking details are kept together in SlotSync.'],
]

export default function LandingPage() {
  return (
    <PublicLayout>
      <section className="hero-section">
        <div className="site-container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow"><span className="eyebrow-mark" /> Your time, better organized</span>
            <h1>Make time for <span>what matters.</span></h1>
            <p className="hero-description">
              A calmer way to find services, see available times, and book appointments that fit your day.
            </p>
            <div className="hero-actions">
              <Link className="button button-primary button-large" to="/register">
                Create your account <ArrowRight aria-hidden="true" size={18} />
              </Link>
              <a className="button button-outline button-large" href="#how-it-works">
                See how it works
              </a>
            </div>
            <div className="hero-trust">
              <span className="trust-icon"><Check aria-hidden="true" size={15} /></span>
              <span>Simple scheduling, with your plans in one place</span>
            </div>
          </div>

          <div aria-label="Illustration showing service selection and available appointment times" className="hero-art" role="img">
            <div className="art-glow" />
            <div className="schedule-card">
              <div className="schedule-card-top">
                <span className="schedule-icon"><CalendarDays aria-hidden="true" size={18} /></span>
                <span className="schedule-card-caption">YOUR NEXT STEP</span>
                <span className="schedule-menu" aria-hidden="true">•••</span>
              </div>
              <div className="schedule-title">A time that works for you</div>
              <div className="schedule-subtitle">Browse available appointment slots</div>
              <div className="schedule-rule" />
              <div className="schedule-step">
                <span className="schedule-step-icon"><Search aria-hidden="true" size={16} /></span>
                <span><strong>Find a service</strong><small>Explore options from providers</small></span>
                <Check className="step-check" aria-hidden="true" size={16} />
              </div>
              <div className="schedule-step schedule-step-current">
                <span className="schedule-step-icon"><Clock3 aria-hidden="true" size={16} /></span>
                <span><strong>Choose a time</strong><small>Pick an available opening</small></span>
                <ArrowRight className="step-arrow" aria-hidden="true" size={17} />
              </div>
              <div className="schedule-secure">
                <ShieldCheck aria-hidden="true" size={15} />
                <span>Manage your booking in one place</span>
              </div>
            </div>
            <div aria-hidden="true" className="art-orbit orbit-one" />
            <div aria-hidden="true" className="art-orbit orbit-two" />
            <div aria-hidden="true" className="art-dot dot-one" />
            <div aria-hidden="true" className="art-dot dot-two" />
          </div>
        </div>
      </section>

      <section aria-labelledby="features-title" className="features-section" id="features">
        <div className="site-container">
          <div className="section-heading">
            <span className="eyebrow">Less back and forth</span>
            <h2 id="features-title">Scheduling that feels straightforward</h2>
            <p>From finding a service to choosing an opening, the important steps stay clear.</p>
          </div>
          <div className="feature-grid">
            {features.map(({ icon: Icon, title, description }) => (
              <article className="feature-card" key={title}>
                <span className="feature-icon"><Icon aria-hidden="true" size={21} /></span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="how-title" className="steps-section" id="how-it-works">
        <div className="site-container steps-grid">
          <div className="steps-intro">
            <span className="eyebrow">How it works</span>
            <h2>Three simple steps to a better-booked day.</h2>
            <p>SlotSync helps you move from searching to scheduled without the extra back and forth.</p>
            <Link className="text-link" to="/register">
              Get started <ArrowRight aria-hidden="true" size={17} />
            </Link>
          </div>
          <div className="steps-list">
            {steps.map(([number, title, description]) => (
              <article className="step-item" key={number}>
                <span className="step-number">{number}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
                {number === '03' && <Check aria-hidden="true" className="last-step-check" size={20} />}
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="closing-section">
        <div className="site-container closing-inner">
          <div>
            <span className="eyebrow">Start with a little more clarity</span>
            <h2>Your next appointment can be easier to plan.</h2>
          </div>
          <Link className="button button-white button-large" to="/register">
            Get started <ArrowRight aria-hidden="true" size={18} />
          </Link>
        </div>
      </section>
    </PublicLayout>
  )
}
