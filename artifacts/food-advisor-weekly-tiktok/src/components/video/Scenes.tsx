import { motion } from 'framer-motion';
import { useSceneTimer } from '@/lib/video';
import { useState } from 'react';
import { EDITION as E, SHOW_PILOT } from './edition';

const img = (n: string) => `${import.meta.env.BASE_URL}img/${n}`;
const snap = { type: 'spring' as const, stiffness: 300, damping: 22 };
const full = 'absolute inset-0 overflow-hidden';

function useBeats(times: number[]) {
  const [b, setB] = useState(0);
  useSceneTimer(times.map((t, i) => ({ time: t, callback: () => setB(i + 1) })));
  return b;
}

const Disclose = ({ dark }: { dark?: boolean }) => (
  <div style={{ position: 'absolute', left: '6vmin', right: '6vmin', bottom: '16vh', fontSize: '2.3vmin', color: dark ? '#FFF4E8' : '#141210', opacity: 0.75, fontWeight: 500 }}>
    AI-generated food inspiration, not a restaurant dish.
  </div>
);

/* 1. HOOK: words snap in on beats, a food aperture opens beneath */
export function HookScene() {
  const b = useBeats([200, 700, 1200, 1900, 2900]);
  return (
    <motion.div className={full} style={{ background: '#FFF4E8' }} exit={{ opacity: 0, scale: 1.08 }} transition={{ duration: 0.3 }}>
      <motion.div initial={{ scale: 0 }} animate={{ scale: b >= 3 ? 1 : 0.0001 }} transition={snap}
        style={{ position: 'absolute', left: '50%', top: '66%', width: '120vmin', height: '120vmin', marginLeft: '-60vmin', marginTop: '-60vmin', borderRadius: '50%', overflow: 'hidden' }}>
        <motion.img src={img('food.jpg')} animate={{ scale: [1.3, 1.05] }} transition={{ duration: 4 }} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </motion.div>
      <div style={{ position: 'absolute', top: '14vh', left: '7vmin', right: '7vmin' }}>
        <motion.div className="disp" initial={{ y: '-20%', opacity: 0, rotate: -6 }} animate={b >= 1 ? { y: 0, opacity: 1, rotate: -3 } : {}} transition={snap}
          style={{ fontSize: E.hookA.length > 6 ? '19vmin' : '24vmin', color: '#141210' }}>{E.hookA}</motion.div>
        <motion.div className="disp" initial={{ scale: 2.4, opacity: 0 }} animate={b >= 2 ? { scale: 1, opacity: 1 } : {}} transition={snap}
          style={{ fontSize: E.hookB.length > 11 ? '17vmin' : E.hookB.length > 6 ? '19vmin' : '24vmin', color: '#F26A0F', transformOrigin: 'left center' }}>{E.hookB}</motion.div>
        <motion.div initial={{ opacity: 0, x: -30 }} animate={b >= 4 ? { opacity: 1, x: 0 } : {}} transition={snap}
          style={{ marginTop: '3vh', display: 'inline-block', background: '#141210', color: '#FFF4E8', padding: '1.6vmin 3vmin', fontSize: '4.4vmin', fontWeight: 800, borderRadius: '99px' }}>
          {E.hookPill}
        </motion.div>
      </div>
      {b >= 3 && <Disclose dark />}
      <motion.div animate={{ scale: b >= 5 ? 30 : 0 }} transition={{ duration: 0.9, ease: [0.7, 0, 0.3, 1] }}
        style={{ position: 'absolute', left: '50%', top: '66%', width: '10vmin', height: '10vmin', marginLeft: '-5vmin', marginTop: '-5vmin', borderRadius: '50%', background: '#FFF4E8', opacity: 0.0 }} />
    </motion.div>
  );
}

/* 2. DINERS: full-bleed food, cuisine words cycle in a cream panel */
const CUISINES = E.cuisines;
export function DinersScene() {
  const b = useBeats([300, 900, 1500, 2100, 2700, 3300, 3900]);
  return (
    <motion.div className={full} initial={{ clipPath: 'circle(30% at 50% 66%)' }} animate={{ clipPath: 'circle(120% at 50% 66%)' }}
      exit={{ y: '-100%' }} transition={{ duration: 0.6, ease: [0.7, 0, 0.3, 1] }} style={{ background: '#141210' }}>
      <motion.img src={img('food.jpg')} initial={{ scale: 1.05 }} animate={{ scale: 1.25, y: '-3%' }} transition={{ duration: 5, ease: 'linear' }}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
      <motion.div initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ ...snap, delay: 0.15 }}
        style={{ position: 'absolute', left: '5vmin', right: '5vmin', top: '13vh', background: '#FFF4E8', borderRadius: '5vmin', padding: '5vmin 6vmin', boxShadow: '0 3vmin 6vmin rgba(20,18,16,.35)' }}>
        <div style={{ fontSize: '3.6vmin', fontWeight: 800, color: '#F26A0F', textTransform: 'uppercase', letterSpacing: '.12em' }}>For diners</div>
        <div className="disp" style={{ fontSize: '11vmin', marginTop: '1.5vmin' }}>{E.dinerLead}</div>
        <div style={{ position: 'relative', height: '17vmin' }}>
          {CUISINES.map((c, i) => (
            <motion.div key={c} className="disp" initial={{ opacity: 0, y: '40%', filter: 'blur(6px)' }}
              animate={b === i + 1 ? { opacity: 1, y: 0, filter: 'blur(0px)' } : b > i + 1 ? { opacity: 0, y: '-40%' } : {}}
              transition={{ duration: 0.25 }} style={{ position: 'absolute', fontSize: '16vmin', color: '#F26A0F', fontStyle: 'italic' }}>{c}.</motion.div>
          ))}
          <motion.div className="disp" initial={{ opacity: 0, scale: 1.3 }} animate={b >= 7 ? { opacity: 1, scale: 1 } : {}} transition={snap}
            style={{ position: 'absolute', fontSize: '16vmin', color: '#F26A0F', fontStyle: 'italic', transformOrigin: 'left' }}>Your call.</motion.div>
        </div>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: b >= 2 ? 1 : 0 }} style={{ fontSize: '4.2vmin', fontWeight: 600, marginTop: '1vmin' }}>
          {E.dinerLine}
        </motion.div>
      </motion.div>
      <Disclose dark />
    </motion.div>
  );
}

/* 3. OWNERS: ink field, Pro list ticks in, tilted photo card */
const PRO = ['Enhanced, priority listing', 'Menu & photo enhancement', 'Social posts done for you', 'Booking link, if you have one', 'Events & chef profiles'];
export function OwnersScene() {
  const b = useBeats([200, 700, 1400, 1900, 2400, 2900, 3400]);
  return (
    <motion.div className={full} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ scale: 0.9, opacity: 0 }}
      transition={{ duration: 0.6, ease: [0.7, 0, 0.3, 1] }} style={{ background: '#141210', color: '#FFF4E8' }}>
      <motion.div initial={{ rotate: 14, x: '30vmin', opacity: 0 }} animate={{ rotate: 6, x: 0, opacity: 1 }} transition={{ ...snap, delay: 0.3 }}
        style={{ position: 'absolute', right: '-10vmin', top: '8vh', width: '52vmin', height: '52vmin', borderRadius: '4vmin', overflow: 'hidden', border: '1.5vmin solid #FFF4E8' }}>
        <motion.img src={img('bg.png')} animate={{ scale: [1.1, 1.25] }} transition={{ duration: 5 }} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: 'rgba(20,18,16,.82)', color: '#FFF4E8', fontSize: '2.3vmin', fontWeight: 600, padding: '1.4vmin 2vmin' }}>AI-generated food inspiration, not a restaurant dish.</div>
      </motion.div>
      <div style={{ position: 'absolute', left: '7vmin', right: '7vmin', top: '38vh' }}>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: b >= 1 ? 1 : 0 }} style={{ fontSize: '3.6vmin', fontWeight: 800, color: '#F26A0F', textTransform: 'uppercase', letterSpacing: '.12em' }}>Restaurant owners</motion.div>
        <motion.div className="disp" initial={{ y: 40, opacity: 0 }} animate={b >= 1 ? { y: 0, opacity: 1 } : {}} transition={snap} style={{ fontSize: '11vmin', marginTop: '1.5vmin' }}>{E.ownerA}</motion.div>
        <motion.div className="disp" initial={{ y: 40, opacity: 0 }} animate={b >= 2 ? { y: 0, opacity: 1 } : {}} transition={snap} style={{ fontSize: '11vmin', color: '#F26A0F' }}>{E.ownerB}</motion.div>
        <div style={{ marginTop: '3vmin', display: 'flex', flexDirection: 'column', gap: '1.6vmin' }}>
          {PRO.map((p, i) => (
            <motion.div key={p} initial={{ opacity: 0, x: -40 }} animate={b >= i + 3 ? { opacity: 1, x: 0 } : {}} transition={snap}
              style={{ display: 'flex', alignItems: 'center', gap: '3vmin', fontSize: '4.3vmin', fontWeight: 700 }}>
              <span style={{ width: '6vmin', height: '6vmin', borderRadius: '50%', background: '#FFC94A', color: '#141210', display: 'grid', placeItems: 'center', fontSize: '4vmin', flexShrink: 0 }}>✓</span>{p}
            </motion.div>
          ))}
        </div>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: b >= 7 ? 0.8 : 0 }} style={{ marginTop: '2.5vmin', fontSize: '3.2vmin' }}>Food Advisor Pro. Package allowances apply. Booking link included if you already have one.</motion.div>
      </div>
    </motion.div>
  );
}

/* 4. OFFER: orange field, price stamps in */
export function OfferScene() {
  return SHOW_PILOT ? <PilotOffer /> : <ProOffer />;
}

function PilotOffer() {
  const b = useBeats([150, 600, 1200, 1800]);
  return (
    <motion.div className={full} initial={{ clipPath: 'inset(50% 0 50% 0)' }} animate={{ clipPath: 'inset(0% 0 0% 0)' }} exit={{ opacity: 0 }}
      transition={{ duration: 0.4, ease: [0.7, 0, 0.3, 1] }} style={{ background: '#F26A0F', color: '#141210' }}>
      <div style={{ position: 'absolute', left: '7vmin', right: '7vmin', top: '17vh' }}>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: b >= 1 ? 1 : 0 }} style={{ fontSize: '4.2vmin', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.1em' }}>Cardiff Pro pilot</motion.div>
        <motion.div className="disp" initial={{ scale: 2, rotate: -8, opacity: 0 }} animate={b >= 1 ? { scale: 1, rotate: -4, opacity: 1 } : {}} transition={snap}
          style={{ fontSize: '40vmin', color: '#FFF4E8', transformOrigin: 'left center' }}>£79</motion.div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={b >= 2 ? { opacity: 1, y: 0 } : {}} transition={snap} className="disp" style={{ fontSize: '8vmin' }}>a month for 3 months</motion.div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={b >= 3 ? { opacity: 1, y: 0 } : {}} transition={snap} style={{ fontSize: '4.6vmin', fontWeight: 700, marginTop: '3vmin' }}>
          then £99 a month. No VAT added.<br />No minimum three-month commitment.
        </motion.div>
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={b >= 4 ? { opacity: 1, scale: 1 } : {}} transition={snap}
          style={{ marginTop: '4vmin', display: 'block', background: '#141210', color: '#FFF4E8', borderRadius: '3vmin', padding: '1.8vmin 3.5vmin', fontSize: '3.6vmin', lineHeight: 1.3, fontWeight: 700 }}>
          Up to 10 eligible first-time Cardiff Pro subscribers · applications close 1 Dec 2026
        </motion.div>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: b >= 4 ? 0.85 : 0 }} style={{ marginTop: '2.5vmin', fontSize: '3.2vmin', fontWeight: 600 }}>A basic listing is free, with no payment or subscription required.</motion.div>
      </div>
    </motion.div>
  );
}

function ProOffer() {
  const b = useBeats([150, 600, 1200, 1800]);
  return (
    <motion.div className={full} initial={{ clipPath: 'inset(50% 0 50% 0)' }} animate={{ clipPath: 'inset(0% 0 0% 0)' }} exit={{ opacity: 0 }}
      transition={{ duration: 0.4, ease: [0.7, 0, 0.3, 1] }} style={{ background: '#F26A0F', color: '#141210' }}>
      <div style={{ position: 'absolute', left: '7vmin', right: '7vmin', top: '17vh' }}>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: b >= 1 ? 1 : 0 }} style={{ fontSize: '4.2vmin', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.1em' }}>Food Advisor Pro</motion.div>
        <motion.div className="disp" initial={{ scale: 2, rotate: -8, opacity: 0 }} animate={b >= 1 ? { scale: 1, rotate: -4, opacity: 1 } : {}} transition={snap}
          style={{ fontSize: '40vmin', color: '#FFF4E8', transformOrigin: 'left center' }}>£99</motion.div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={b >= 2 ? { opacity: 1, y: 0 } : {}} transition={snap} className="disp" style={{ fontSize: '8vmin' }}>a month</motion.div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={b >= 3 ? { opacity: 1, y: 0 } : {}} transition={snap} style={{ fontSize: '4.6vmin', fontWeight: 700, marginTop: '3vmin' }}>
          No VAT added. Package allowances apply.
        </motion.div>
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={b >= 4 ? { opacity: 1, scale: 1 } : {}} transition={snap}
          style={{ marginTop: '4vmin', display: 'block', background: '#141210', color: '#FFF4E8', borderRadius: '3vmin', padding: '1.8vmin 3.5vmin', fontSize: '3.6vmin', lineHeight: 1.3, fontWeight: 700 }}>
          Enhanced listings, professional content and managed social posting—all in one monthly package.
        </motion.div>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: b >= 4 ? 0.85 : 0 }} style={{ marginTop: '2.5vmin', fontSize: '3.2vmin', fontWeight: 600 }}>A basic listing is free, with no payment or subscription required.</motion.div>
      </div>
    </motion.div>
  );
}

/* 5. LOCKUP: cream, wordmark scales down from oversized */
export function LockupScene() {
  const b = useBeats([200, 900, 1600, 3300]);
  return (
    <motion.div className={full} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
      style={{ background: '#FFF4E8', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '5vmin' }}>
      <motion.div className="disp" initial={{ opacity: 0, y: 30 }} animate={b >= 2 ? { opacity: 1, y: 0 } : {}} transition={snap} style={{ fontSize: '11vmin', textAlign: 'center' }}>
        {E.lockA}<br /><span style={{ color: '#F26A0F', fontStyle: 'italic' }}>{E.lockB}</span>
      </motion.div>
      <motion.img src={img('wordmark.png')} initial={{ scale: 2.4, opacity: 0 }} animate={b >= 1 ? { scale: b >= 4 ? 1.06 : 1, opacity: 1 } : {}} transition={snap} style={{ width: '84vmin' }} />
      <motion.div initial={{ opacity: 0, y: 20 }} animate={b >= 3 ? { opacity: 1, y: 0 } : {}} transition={snap}
        style={{ background: '#141210', color: '#FFF4E8', borderRadius: '99px', padding: '2vmin 4.5vmin', fontSize: '4.6vmin', fontWeight: 800 }}>thefoodadvisor.co.uk</motion.div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: b >= 3 ? 0.7 : 0 }} style={{ fontSize: '3.4vmin', fontWeight: 600 }}>Diners explore. Owners ask about Pro.</motion.div>
    </motion.div>
  );
}
