import React, { useState, useEffect } from 'react';
import { ShoppingBag } from 'lucide-react';
import { Currency } from '../types';
import { motion } from 'motion/react';
import ociLogo from '../assets/images/regenerated_image_1793365606411.png';

const BLACK_FRIDAY_END_MS = new Date(2026, 10, 29, 23, 59, 59).getTime();

function getTimeRemaining() {
  const diff = Math.max(0, BLACK_FRIDAY_END_MS - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return {
    total: diff,
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  };
}

interface NavbarProps {
  currentPage: 'home' | 'collection' | 'product';
  onNavigate: (page: 'home' | 'collection' | 'product') => void;
  cartCount: number;
  onOpenCart: () => void;
  onOpenReviews?: () => void;
  onOpenChat?: () => void;
  currency?: Currency;
  onCurrencyChange?: (c: Currency) => void;
  onApplyPromo?: (code: string) => boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentPage,
  onNavigate,
  cartCount,
  onOpenCart,
  onApplyPromo,
}) => {
  const [timeLeft, setTimeLeft] = useState(getTimeRemaining);

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft(getTimeRemaining());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleLogoClick = () => {
    onNavigate('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBannerCodeClick = () => {
    try {
      navigator.clipboard?.writeText('FRIDAY10');
    } catch {}
    if (onApplyPromo) {
      onApplyPromo('FRIDAY10');
    }
  };

  return (
    <div className="sticky top-0 left-0 right-0 z-40">
      {timeLeft.total > 0 && (
        <div
          onClick={handleBannerCodeClick}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleBannerCodeClick();
            }
          }}
          className="w-full bg-red-600 text-white border-b border-red-700 px-3 py-1.5 text-center cursor-pointer select-none"
          title="Click to apply code FRIDAY10 for 10% OFF"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-white">
            <span>
              Black Friday Weekend • 10% Off With Code{' '}
              <span className="underline decoration-white/80 underline-offset-2 font-black">
                FRIDAY10
              </span>
            </span>
            <span className="text-white/80 hidden sm:inline">•</span>
            <span className="font-mono tabular-nums font-black text-white bg-red-700/90 px-2 py-0.5 rounded">
              {timeLeft.days}d : {timeLeft.hours}h : {timeLeft.minutes}m : {timeLeft.seconds}s
            </span>
          </div>
        </div>
      )}

      <motion.header 
        initial={{ opacity: 0, y: -15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="w-full bg-black/90 backdrop-blur-md border-b border-zinc-900 px-4 sm:px-8 py-2.5 transition-all"
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between">
        
        {/* Zone 1: Metallic Chrome Logo */}
        <motion.button
          id="nav-logo-btn"
          type="button"
          onClick={handleLogoClick}
          whileHover={{ scale: 1.05, rotate: -1 }}
          whileTap={{ scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 400, damping: 15 }}
          className="flex items-center cursor-pointer group select-none py-1 relative"
          title="OCI Home"
          aria-label="OCI Home"
        >
          <div className="absolute inset-0 bg-[#e5b338]/0 group-hover:bg-[#e5b338]/15 rounded-lg blur-md transition-all duration-300" />
          <img
            src={ociLogo}
            alt="Logo"
            referrerPolicy="no-referrer"
            className="relative h-10 sm:h-12 w-auto object-contain transition-all duration-300 group-hover:brightness-125 group-hover:drop-shadow-[0_0_12px_rgba(229,179,56,0.4)]"
          />
        </motion.button>

        {/* Zone 2: Clean Top Bar Navigation Links */}
        <nav className="flex items-center gap-6 text-xs uppercase font-extrabold tracking-widest">
          <button
            type="button"
            onClick={() => {
              onNavigate('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`transition-colors cursor-pointer py-1 relative ${
              currentPage === 'home'
                ? 'text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <span>Home</span>
            {currentPage === 'home' && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#e5b338] rounded-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigate('collection');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`transition-colors cursor-pointer py-1 relative ${
              currentPage === 'collection'
                ? 'text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <span>Collection</span>
            {currentPage === 'collection' && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#e5b338] rounded-full" />
            )}
          </button>
        </nav>

        {/* Zone 3: Bag Button */}
        <div className="flex items-center">
          <motion.button
            id="nav-cart-btn"
            type="button"
            whileHover={{ scale: 1.06, y: -1 }}
            whileTap={{ scale: 0.94, y: 1 }}
            transition={{ type: 'spring', stiffness: 450, damping: 16 }}
            onClick={onOpenCart}
            className="relative group overflow-hidden flex items-center gap-2 px-4 py-2 rounded-full bg-white text-black font-black text-xs uppercase tracking-wider transition-all duration-300 cursor-pointer shadow-[0_0_20px_rgba(255,255,255,0.25)] hover:shadow-[0_0_25px_rgba(229,179,56,0.5)] border border-white/80"
            aria-label="View Cart"
          >
            {/* Ambient Shimmer Sweep */}
            <div className="absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-black/10 to-transparent skew-x-[-20deg] pointer-events-none group-hover:animate-[shimmer_1s_ease-in-out_infinite]" />

            <ShoppingBag className="relative z-10 w-3.5 h-3.5 stroke-[2.5] transition-transform duration-200 group-hover:rotate-[-8deg]" />
            <span className="relative z-10 font-extrabold tracking-widest">Bag</span>
            {cartCount > 0 ? (
              <motion.span 
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="relative z-10 w-4 h-4 rounded-full bg-[#e5b338] text-black text-[10px] font-black flex items-center justify-center shadow-sm"
              >
                {cartCount}
              </motion.span>
            ) : null}
          </motion.button>
        </div>

      </div>
    </motion.header>
    </div>
  );
};
