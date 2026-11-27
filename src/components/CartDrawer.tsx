import React, { useState } from 'react';
import { X, Trash2, Plus, Minus, Lock, Tag, ArrowRight, ShieldCheck, Percent, CheckCircle } from 'lucide-react';
import { CartItem, Currency } from '../types';
import { formatPrice } from '../utils/formatters';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  currency: Currency;
  onUpdateQuantity: (cartItemId: string, delta: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onProceedToCheckout: () => void;
  appliedPromo: string | null;
  discountPercentage: number;
  onApplyPromo: (code: string) => boolean;
  onRemovePromo?: () => void;
  inventory?: Record<string, number>;
  inventories?: Record<string, Record<string, number>>;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  currency,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
  appliedPromo,
  discountPercentage,
  onApplyPromo,
  onRemovePromo,
  inventory,
  inventories
}) => {
  if (!isOpen) return null;

  const [promoInput, setPromoInput] = useState('');
  const [promoError, setPromoError] = useState('');
  const [promoSuccess, setPromoSuccess] = useState('');

  const subtotal = items.reduce((acc, item) => {
    const itemBase = item.product.price;
    const itemPers = item.personalization?.enabled ? 4.0 : 0;
    return acc + (itemBase + itemPers) * item.quantity;
  }, 0);

  const isGiveaway = appliedPromo === 'G1VEAWAY013';
  const isSpecialPromo = appliedPromo === 'C0D3SPEC1AL15';
  const discountAmount = isSpecialPromo
    ? Math.min(subtotal, 2.0)
    : (subtotal * discountPercentage) / 100;
  const finalSubtotal = Math.max(0, subtotal - discountAmount);
  const isFreeShipping = (isGiveaway && discountPercentage === 100) || isSpecialPromo;
  const shippingFee = items.length > 0 ? (isFreeShipping ? 0 : 3.99) : 0;
  const totalWithShipping = Math.max(0, finalSubtotal + shippingFee);

  const handlePromoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPromoError('');
    setPromoSuccess('');
    if (!promoInput.trim()) return;

    const cleanCode = promoInput.trim().toUpperCase();
    const ok = onApplyPromo(cleanCode);
    if (ok) {
      if (cleanCode === 'C0D3SPEC1AL15') {
        setPromoSuccess('Special code unlocked! Free Shipping + €2 OFF applied!');
      } else if (cleanCode === 'G1VEAWAY013') {
        setPromoSuccess('Secret Giveaway Unlocked! 100% OFF (One-Time Use)!');
      } else if (cleanCode === 'EDITOR15') {
        setPromoSuccess('Secret code unlocked! 15% off active');
      } else if (cleanCode === 'FRIDAY10') {
        setPromoSuccess('Black Friday Weekend applied! 10% off active');
      } else {
        setPromoSuccess(`Applied! ${cleanCode} discount active`);
      }
      setPromoInput('');
    } else {
      if (cleanCode === 'G1VEAWAY013') {
        setPromoError('Code G1VEAWAY013 was a ONE-TIME USE giveaway discount and has already been claimed.');
      } else if (cleanCode === 'FRIDAY10') {
        setPromoError('Black Friday Weekend code FRIDAY10 has ended.');
      } else {
        const bfActive = Date.now() <= new Date(2026, 10, 29, 23, 59, 59).getTime();
        setPromoError(bfActive ? 'Invalid promo code. Try FRIDAY10 or OCI5' : 'Invalid promo code. Try OCI5');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden animate-fade-in">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-[#111114] border-l border-zinc-800 text-white shadow-2xl flex flex-col justify-between">
          
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-black uppercase tracking-wider text-base font-['Outfit']">
                Matchday Bag
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#d4af37] text-black text-[11px] font-black">
                {items.reduce((acc, i) => acc + i.quantity, 0)}
              </span>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
              aria-label="Close cart"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Cart Items List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-zinc-500 py-12">
                <div className="w-14 h-14 rounded-full bg-zinc-900 flex items-center justify-center text-zinc-600 mb-3 border border-zinc-800">
                  <Tag className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-zinc-300 uppercase tracking-wide">Your Match Bag is Empty</p>
                <p className="text-xs text-zinc-500 mt-1 max-w-xs">
                  Gear up with gloves engineered for high Gaelic ball command.
                </p>
                <button
                  onClick={onClose}
                  className="mt-5 px-5 py-2.5 rounded-lg bg-[#d4af37] text-black font-extrabold text-xs uppercase tracking-wider"
                >
                  Explore Collection
                </button>
              </div>
            ) : (
              items.map((item) => {
                const itemTotal = (item.product.price + (item.personalization?.enabled ? 4.0 : 0)) * item.quantity;
                        const prodInv = inventories?.[item.product.id] ?? inventory;
                        const maxStock = prodInv ? (prodInv[item.selectedSize] ?? 99) : 99;
                        const isSoldOut = maxStock <= 0;

                        return (
                          <div
                            key={item.cartItemId}
                            className={`flex gap-3.5 p-3 rounded-xl border ${
                              isSoldOut ? 'bg-red-950/20 border-red-900/40' : 'bg-zinc-900/90 border border-zinc-800'
                            }`}
                          >
                            {/* Thumbnail */}
                            <div className="w-20 h-20 rounded-lg overflow-hidden bg-black shrink-0 border border-zinc-700/60 p-1">
                              <img
                                src={item.product.images.front}
                                alt={item.product.name}
                                className="w-full h-full object-cover rounded"
                                referrerPolicy="no-referrer"
                              />
                            </div>

                            {/* Details */}
                            <div className="flex-1 flex flex-col justify-between">
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <h4 className="text-xs font-bold text-white uppercase tracking-tight line-clamp-1 font-['Outfit']">
                                    {item.product.name}
                                  </h4>
                                  <button
                                    onClick={() => onRemoveItem(item.cartItemId)}
                                    className="text-zinc-500 hover:text-red-400 transition-colors p-0.5"
                                    title="Remove"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div className="text-[11px] text-zinc-400 mt-0.5 space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span>Size: <span className="text-zinc-200 font-semibold">{item.selectedSize}</span></span>
                                    {isSoldOut ? (
                                      <span className="text-red-400 text-[10px] font-black uppercase tracking-tight bg-red-950/80 px-1.5 py-0.5 rounded border border-red-800">
                                        Sold Out
                                      </span>
                                    ) : item.quantity > maxStock ? (
                                      <span className="text-red-400 text-[10px] font-black uppercase tracking-tight bg-red-950/80 px-1.5 py-0.5 rounded border border-red-800">
                                        Only {maxStock} left
                                      </span>
                                    ) : item.quantity === maxStock ? (
                                      <span className="text-[#e5b338] text-[10px] font-bold">
                                        Max in stock ({maxStock})
                                      </span>
                                    ) : null}
                                  </div>
                                  <div>Cut: <span className="text-zinc-300">{item.selectedCut}</span></div>
                                  {item.personalization?.enabled && (
                                    <div className="text-[#d4af37] font-semibold text-[10px]">
                                      Wrist Print: "{item.personalization.text}" ({item.personalization.color} Foil)
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Quantity & Item Total */}
                              <div className="flex items-center justify-between mt-2 pt-2 border-t border-zinc-800">
                                <div className="flex items-center gap-2 bg-black rounded-md p-1 border border-zinc-800">
                                  <button
                                    onClick={() => onUpdateQuantity(item.cartItemId, -1)}
                                    className="p-1 text-zinc-400 hover:text-white"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="text-xs font-bold w-4 text-center">{item.quantity}</span>
                                  <button
                                    onClick={() => onUpdateQuantity(item.cartItemId, 1)}
                                    disabled={item.quantity >= maxStock}
                                    className="p-1 text-zinc-400 hover:text-white disabled:opacity-25 disabled:cursor-not-allowed"
                                    title={item.quantity >= maxStock ? `Only ${maxStock} in stock` : undefined}
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                                <span className="text-xs font-black text-white">
                                  {formatPrice(itemTotal, currency)}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
              })
            )}
          </div>

          {/* Promo Code & Checkout Summary Footer */}
          {items.length > 0 && (
            <div className="p-4 sm:p-5 bg-zinc-950 border-t border-zinc-800 space-y-3">
              
              {/* Enter Discount Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-zinc-300">
                    <Tag className="w-3.5 h-3.5 text-[#d4af37]" />
                    <span>Enter Discount</span>
                  </div>
                  {appliedPromo && (
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#d4af37] bg-[#d4af37]/15 px-2 py-0.5 rounded border border-[#d4af37]/30">
                      {appliedPromo === 'C0D3SPEC1AL15' ? 'Free Shipping + €2 OFF' : `${appliedPromo} (${discountPercentage}% OFF)`}
                    </span>
                  )}
                </div>

                {appliedPromo ? (
                  <div className="flex items-center justify-between p-2 rounded-lg bg-[#d4af37]/10 border border-[#d4af37]/30 text-xs">
                    <div className="flex items-center gap-2 text-white">
                      <CheckCircle className="w-4 h-4 text-[#d4af37] shrink-0" />
                      <span className="font-bold text-[#d4af37]">
                        {appliedPromo === 'C0D3SPEC1AL15'
                          ? 'Special Code C0D3SPEC1AL15 Applied: Free Shipping + €2.00 OFF 🎉'
                          : appliedPromo === 'G1VEAWAY013'
                          ? 'Secret Giveaway Unlocked (100% OFF • One-Time Use) 🎁'
                          : appliedPromo === 'EDITOR15'
                          ? 'Secret Code EDITOR15 Unlocked (15% OFF) 🎉'
                          : `${discountPercentage}% OFF active with code ${appliedPromo}`}
                      </span>
                    </div>
                    {onRemovePromo && (
                      <button
                        type="button"
                        onClick={() => {
                          onRemovePromo();
                          setPromoSuccess('');
                        }}
                        className="text-[11px] text-zinc-400 hover:text-white underline cursor-pointer ml-2"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <form onSubmit={handlePromoSubmit} className="flex gap-2">
                      <input
                        type="text"
                        placeholder={Date.now() <= new Date(2026, 10, 29, 23, 59, 59).getTime() ? 'e.g. FRIDAY10' : 'e.g. OCI5'}
                        value={promoInput}
                        onChange={(e) => {
                          setPromoInput(e.target.value.toUpperCase());
                          setPromoError('');
                        }}
                        className="flex-1 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-white uppercase tracking-wider outline-none focus:border-[#d4af37]"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-[#d4af37] hover:text-black text-xs font-bold text-white uppercase tracking-wider transition-colors cursor-pointer shrink-0"
                      >
                        Apply
                      </button>
                    </form>

                    {promoError && <p className="text-[11px] text-red-400 font-medium">{promoError}</p>}
                    {promoSuccess && <p className="text-[11px] text-emerald-400 font-medium">{promoSuccess}</p>}

                    {/* Active promotional codes */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[10px] text-zinc-500 uppercase font-semibold">Active code:</span>
                      {Date.now() <= new Date(2026, 10, 29, 23, 59, 59).getTime() && (
                        <button
                          type="button"
                          onClick={() => {
                            const ok = onApplyPromo('FRIDAY10');
                            if (ok) {
                              setPromoSuccess('Black Friday 10% discount applied!');
                            } else {
                              setPromoError('Black Friday Weekend code FRIDAY10 has ended.');
                            }
                          }}
                          className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white border border-red-500 transition-all cursor-pointer flex items-center gap-1"
                        >
                          <Percent className="w-2.5 h-2.5" />
                          <span>FRIDAY10 (10% OFF)</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const ok = onApplyPromo('OCI5');
                          if (ok) setPromoSuccess('5% discount applied!');
                        }}
                        className="text-[10px] font-bold px-2 py-0.5 rounded bg-zinc-900 hover:bg-[#d4af37]/20 text-[#d4af37] border border-zinc-700 hover:border-[#d4af37] transition-all cursor-pointer flex items-center gap-1"
                      >
                        <Percent className="w-2.5 h-2.5" />
                        <span>OCI5 (5% OFF)</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Price Breakdown */}
              <div className="space-y-1.5 pt-2 border-t border-zinc-850 text-xs text-zinc-400">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="text-white font-semibold">{formatPrice(subtotal, currency)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-[#d4af37] font-semibold">
                    <span>Discount</span>
                    <span>-{formatPrice(discountAmount, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Tracked Shipping Fee</span>
                  <span className="text-white font-semibold">
                    {shippingFee === 0 ? <span className="text-emerald-400 font-bold uppercase">FREE</span> : formatPrice(shippingFee, currency)}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-black text-white pt-2 border-t border-zinc-800">
                  <span className="uppercase">Total Due</span>
                  <span className="text-gold-gradient text-base font-black font-['Outfit']">
                    {formatPrice(totalWithShipping, currency)}
                  </span>
                </div>
              </div>

              {/* Checkout Button */}
              {items.some((item) => {
                const prodInv = inventories?.[item.product.id] ?? inventory;
                const stock = prodInv ? (prodInv[item.selectedSize] ?? 99) : 99;
                return stock <= 0 || item.quantity > stock;
              }) ? (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-red-400 font-bold text-center">
                    One or more items in your bag are sold out or exceed remaining stock. Please adjust or remove them to continue.
                  </p>
                  <button
                    disabled
                    className="w-full py-3.5 px-6 rounded-xl bg-zinc-800 text-zinc-500 font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 cursor-not-allowed opacity-60"
                  >
                    <Lock className="w-4 h-4 text-zinc-500" />
                    <span>Proceed To Secure Checkout</span>
                  </button>
                </div>
              ) : (
                <button
                  id="drawer-proceed-to-checkout-btn"
                  onClick={onProceedToCheckout}
                  className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-[#d4af37] via-[#f5df88] to-[#d4af37] text-black font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:brightness-110 active:scale-98 transition-all cursor-pointer shadow-lg shadow-[#d4af37]/20"
                >
                  <Lock className="w-4 h-4 text-black" />
                  <span>Proceed To Secure Checkout</span>
                  <ArrowRight className="w-4 h-4 text-black" />
                </button>
              )}

              <div className="flex items-center justify-center gap-2 text-[10px] text-zinc-400 pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>256-Bit SSL Encrypted • Irish & UK Delivery</span>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
