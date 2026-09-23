"use client";

import { ArrowRight } from "@phosphor-icons/react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import type { PointerEvent, ReactNode } from "react";

import heroImage from "../../../public/fixflow-campus-maintenance.webp";

export function MotionReveal({
  children,
  className = "",
  delay = 0,
  amount = 0.2,
}: Readonly<{
  children: ReactNode;
  className?: string;
  delay?: number;
  amount?: number;
}>) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={false}
      whileInView={reduceMotion ? undefined : { y: [14, 0] }}
      viewport={{ once: true, amount }}
      transition={{ duration: 0.65, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function HeroCopy({ children }: Readonly<{ children: ReactNode }>) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className="hero-copy"
      initial={false}
      animate={reduceMotion ? undefined : { y: [18, 0] }}
      transition={{ duration: 0.72, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function HeroCopyItem({ children, className = "" }: Readonly<{ children: ReactNode; className?: string }>) {
  return <div className={className}>{children}</div>;
}

export function HeroActions() {
  const reduceMotion = useReducedMotion();
  return (
    <div className="hero-actions">
      <motion.span whileHover={reduceMotion ? undefined : { y: -2 }} whileTap={reduceMotion ? undefined : { scale: 0.98 }}>
        <Link className="landing-button landing-button-primary" href="/register">
          Daftar pelapor <ArrowRight size={18} weight="bold" aria-hidden="true" />
        </Link>
      </motion.span>
      <motion.span whileHover={reduceMotion ? undefined : { y: -2 }} whileTap={reduceMotion ? undefined : { scale: 0.98 }}>
        <Link className="landing-button landing-button-secondary" href="/login">Masuk</Link>
      </motion.span>
    </div>
  );
}

export function HeroVisual() {
  const reduceMotion = useReducedMotion();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, { stiffness: 120, damping: 22 });
  const smoothY = useSpring(pointerY, { stiffness: 120, damping: 22 });
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-2.5, 2.5]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [2.5, -2.5]);

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (reduceMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((event.clientY - rect.top) / rect.height - 0.5);
  }

  function resetPointer() {
    pointerX.set(0);
    pointerY.set(0);
  }

  return (
    <motion.div
      className="hero-visual-wrap"
      initial={false}
      animate={reduceMotion ? undefined : { scale: [0.97, 1], x: [18, 0] }}
      transition={{ duration: 0.85, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointer}
      style={reduceMotion ? undefined : { rotateX, rotateY, transformPerspective: 1200 }}
    >
      <Image
        className="hero-visual"
        src={heroImage}
        alt="Teknisi fasilitas kampus memeriksa lampu koridor sambil membawa tablet."
        preload
        sizes="(max-width: 767px) 100vw, 46vw"
      />
    </motion.div>
  );
}
