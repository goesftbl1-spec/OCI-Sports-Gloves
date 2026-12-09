/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { ProductPage } from './components/ProductPage';
import { SizingGuideModal } from './components/SizingGuideModal';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { LiveChatWidget } from './components/LiveChatWidget';
import { NotificationToast, ToastMessage } from './components/NotificationToast';
import { OrdersDispatchModal } from './components/OrdersDispatchModal';
import { OrderDetailsPage } from './components/OrderDetailsPage';
import { CollectionPage } from './components/CollectionPage';
import { Lock } from 'lucide-react';

import { SINGLE_PRODUCT, RDZN1_WHITEOUTS_PRODUCT, RDZN1_BLACKOUTS_PRODUCT, REVIEWS } from './data/mockData';
import { Product, CartItem, GloveSize, Currency, Review, Order } from './types';
import { motion, AnimatePresence } from 'motion/react';
import {
  subscribeProductInventory,
  subscribeOrders,
  deductInventoryInFirestore,
  saveOrderToFirestore,
  subscribeProductVisibility,
  setProductVisibilityInFirestore,
  hasOrderInventoryBeenDeducted
} from './services/firestoreOrders';
import {
  hasOrderEmailBeenDispatched,
  markOrderEmailDispatched,
  sendOrderEmailNotification
} from './services/orderEmail';

export default function App() {
  const [currentPage, setCurrentPage] = useState<'home' | 'collection' | 'product'>('home');
  const [currency, setCurrency] = useState<Currency>('EUR');
  
  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('oci_cart_items_v2');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [discountPercentage, setDiscountPercentage] = useState<number>(0);
  const [reviews, setReviews] = useState<Review[]>(REVIEWS);
  const [selectedProduct, setSelectedProduct] = useState<Product>(RDZN1_WHITEOUTS_PRODUCT);

  const getDefaultStockForProduct = (productId?: string): Record<GloveSize, number> => {
    if (productId === RDZN1_WHITEOUTS_PRODUCT.id) {
      return { S: 1, M: 2, L: 4 } as Record<GloveSize, number>;
    }
    if (productId === RDZN1_BLACKOUTS_PRODUCT.id) {
      return { S: 0, M: 0, L: 1 } as Record<GloveSize, number>;
    }
    return { S: 2, M: 0, L: 0 } as Record<GloveSize, number>;
  };

  // Per-product inventory tracking
  const [inventories, setInventories] = useState<Record<string, Record<GloveSize, number>>>(() => {
    const defaultEliteStock = { S: 2, M: 0, L: 0 } as Record<GloveSize, number>;
    const defaultRdzn1Stock = { S: 1, M: 2, L: 4 } as Record<GloveSize, number>;
    const defaultRdzn1BlackoutsStock = { S: 0, M: 0, L: 1 } as Record<GloveSize, number>;
    try {
      const savedAll = localStorage.getItem('oci_inventories_v10');
      if (savedAll) {
        const parsed = JSON.parse(savedAll);
        return {
          [RDZN1_WHITEOUTS_PRODUCT.id]: parsed[RDZN1_WHITEOUTS_PRODUCT.id] || { ...defaultRdzn1Stock },
          [RDZN1_BLACKOUTS_PRODUCT.id]: parsed[RDZN1_BLACKOUTS_PRODUCT.id] || { ...defaultRdzn1BlackoutsStock },
          [SINGLE_PRODUCT.id]: parsed[SINGLE_PRODUCT.id] || { ...defaultEliteStock },
        };
      }
      const savedV9 = localStorage.getItem('oci_inventories_v9');
      if (savedV9) {
        const parsedV9 = JSON.parse(savedV9);
        const prevWhiteouts = parsedV9[RDZN1_WHITEOUTS_PRODUCT.id];
        return {
          [RDZN1_WHITEOUTS_PRODUCT.id]: {
            S: 1,
            M: typeof prevWhiteouts?.M === 'number' ? prevWhiteouts.M : defaultRdzn1Stock.M,
            L: typeof prevWhiteouts?.L === 'number' ? prevWhiteouts.L : defaultRdzn1Stock.L,
          },
          [RDZN1_BLACKOUTS_PRODUCT.id]: parsedV9[RDZN1_BLACKOUTS_PRODUCT.id] || { ...defaultRdzn1BlackoutsStock },
          [SINGLE_PRODUCT.id]: parsedV9[SINGLE_PRODUCT.id] || { ...defaultEliteStock },
        };
      }
      const savedV8 = localStorage.getItem('oci_inventories_v8');
      if (savedV8) {
        const parsedV8 = JSON.parse(savedV8);
        return {
          [RDZN1_WHITEOUTS_PRODUCT.id]: { ...defaultRdzn1Stock },
          [RDZN1_BLACKOUTS_PRODUCT.id]: { ...defaultRdzn1BlackoutsStock },
          [SINGLE_PRODUCT.id]: parsedV8[SINGLE_PRODUCT.id] || { ...defaultEliteStock },
        };
      }
      const savedV7 = localStorage.getItem('oci_inventories_v7');
      if (savedV7) {
        const parsedV7 = JSON.parse(savedV7);
        return {
          [RDZN1_WHITEOUTS_PRODUCT.id]: { ...defaultRdzn1Stock },
          [RDZN1_BLACKOUTS_PRODUCT.id]: { ...defaultRdzn1BlackoutsStock },
          [SINGLE_PRODUCT.id]: parsedV7[SINGLE_PRODUCT.id] || { ...defaultEliteStock },
        };
      }
      const savedV6 = localStorage.getItem('oci_inventories_v6');
      if (savedV6) {
        const parsedV6 = JSON.parse(savedV6);
        return {
          [RDZN1_WHITEOUTS_PRODUCT.id]: { ...defaultRdzn1Stock },
          [RDZN1_BLACKOUTS_PRODUCT.id]: { ...defaultRdzn1BlackoutsStock },
          [SINGLE_PRODUCT.id]: parsedV6[SINGLE_PRODUCT.id] || { ...defaultEliteStock },
        };
      }
      const savedLegacy = localStorage.getItem('oci_inventory_v5');
      if (savedLegacy) {
        return {
          [RDZN1_WHITEOUTS_PRODUCT.id]: { ...defaultRdzn1Stock },
          [RDZN1_BLACKOUTS_PRODUCT.id]: { ...defaultRdzn1BlackoutsStock },
          [SINGLE_PRODUCT.id]: JSON.parse(savedLegacy),
        };
      }
    } catch {}
    return {
      [RDZN1_WHITEOUTS_PRODUCT.id]: { ...defaultRdzn1Stock },
      [RDZN1_BLACKOUTS_PRODUCT.id]: { ...defaultRdzn1BlackoutsStock },
      [SINGLE_PRODUCT.id]: { ...defaultEliteStock },
    };
  });

  // Product Storefront Visibility (RDZN1 WHITEOUTS & RDZN1 BLACKOUTS live by default; ELITE 1.0 GLOVES removed by default)
  const [isRdzn1Active, setIsRdzn1Active] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('oci_rdzn1_active_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [isRdzn1BlackoutsActive, setIsRdzn1BlackoutsActive] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('oci_rdzn1_blackouts_active_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [isEliteGlovesActive, setIsEliteGlovesActive] = useState<boolean>(() => {
    try {
      return localStorage.getItem('oci_elite_gloves_active_v1') === 'true';
    } catch {
      return false;
    }
  });

  // Real-time Firestore Cloud Synchronization for Inventory, Orders & Product Visibility
  useEffect(() => {
    // 1. Live Firestore Inventory Listeners (per product)
    const unsubRdzn1Inv = subscribeProductInventory(
      RDZN1_WHITEOUTS_PRODUCT.id,
      (liveInv) => {
        setInventories((prev) => ({
          ...prev,
          [RDZN1_WHITEOUTS_PRODUCT.id]: {
            ...(prev[RDZN1_WHITEOUTS_PRODUCT.id] || { S: 1, M: 2, L: 4 }),
            S: typeof liveInv.S === 'number' ? liveInv.S : (prev[RDZN1_WHITEOUTS_PRODUCT.id]?.S ?? 1),
            M: typeof liveInv.M === 'number' ? liveInv.M : (prev[RDZN1_WHITEOUTS_PRODUCT.id]?.M ?? 2),
            L: typeof liveInv.L === 'number' ? liveInv.L : (prev[RDZN1_WHITEOUTS_PRODUCT.id]?.L ?? 4),
          } as Record<GloveSize, number>,
        }));
      },
      { defaultStock: { S: 1, M: 2, L: 4 }, defaultVisible: true, stockVersion: 5 }
    );

    const unsubRdzn1BlackoutsInv = subscribeProductInventory(
      RDZN1_BLACKOUTS_PRODUCT.id,
      (liveInv) => {
        setInventories((prev) => ({
          ...prev,
          [RDZN1_BLACKOUTS_PRODUCT.id]: {
            ...(prev[RDZN1_BLACKOUTS_PRODUCT.id] || { S: 0, M: 0, L: 1 }),
            S: typeof liveInv.S === 'number' ? liveInv.S : (prev[RDZN1_BLACKOUTS_PRODUCT.id]?.S ?? 0),
            M: typeof liveInv.M === 'number' ? liveInv.M : (prev[RDZN1_BLACKOUTS_PRODUCT.id]?.M ?? 0),
            L: typeof liveInv.L === 'number' ? liveInv.L : (prev[RDZN1_BLACKOUTS_PRODUCT.id]?.L ?? 1),
          } as Record<GloveSize, number>,
        }));
      },
      { defaultStock: { S: 0, M: 0, L: 1 }, defaultVisible: true, stockVersion: 2 }
    );

    const unsubEliteInv = subscribeProductInventory(
      SINGLE_PRODUCT.id,
      (liveInv) => {
        setInventories((prev) => ({
          ...prev,
          [SINGLE_PRODUCT.id]: {
            ...(prev[SINGLE_PRODUCT.id] || { S: 2, M: 0, L: 0 }),
            S: typeof liveInv.S === 'number' ? liveInv.S : (prev[SINGLE_PRODUCT.id]?.S ?? 2),
            M: typeof liveInv.M === 'number' ? liveInv.M : (prev[SINGLE_PRODUCT.id]?.M ?? 0),
            L: typeof liveInv.L === 'number' ? liveInv.L : (prev[SINGLE_PRODUCT.id]?.L ?? 0),
          } as Record<GloveSize, number>,
        }));
      },
      { defaultStock: { S: 2, M: 0, L: 0 }, defaultVisible: false }
    );

    // 2. Live Firestore Product Visibility Listeners
    const unsubRdzn1Vis = subscribeProductVisibility(
      (visible) => {
        setIsRdzn1Active(visible);
        try {
          localStorage.setItem('oci_rdzn1_active_v1', String(visible));
        } catch {}
      },
      RDZN1_WHITEOUTS_PRODUCT.id,
      true
    );

    const unsubRdzn1BlackoutsVis = subscribeProductVisibility(
      (visible) => {
        setIsRdzn1BlackoutsActive(visible);
        try {
          localStorage.setItem('oci_rdzn1_blackouts_active_v1', String(visible));
        } catch {}
      },
      RDZN1_BLACKOUTS_PRODUCT.id,
      true
    );

    const unsubEliteVis = subscribeProductVisibility(
      (visible) => {
        setIsEliteGlovesActive(visible);
        try {
          localStorage.setItem('oci_elite_gloves_active_v1', String(visible));
        } catch {}
      },
      SINGLE_PRODUCT.id,
      false
    );

    // 3. Live Firestore Orders Listener
    const unsubOrders = subscribeOrders((liveOrders) => {
      if (Array.isArray(liveOrders)) {
        setRecentOrders(liveOrders);
      }
    });

    return () => {
      unsubRdzn1Inv();
      unsubRdzn1BlackoutsInv();
      unsubEliteInv();
      unsubRdzn1Vis();
      unsubRdzn1BlackoutsVis();
      unsubEliteVis();
      unsubOrders();
    };
  }, []);

  // Persist inventories state locally
  useEffect(() => {
    try {
      localStorage.setItem('oci_inventories_v10', JSON.stringify(inventories));
    } catch (e) {
      console.warn('Could not save inventory to localStorage:', e);
    }
  }, [inventories]);

  const mergeProductInventory = (baseProduct: Product): Product => {
    const fallback = getDefaultStockForProduct(baseProduct.id);
    const prodInv = inventories[baseProduct.id] || fallback;
    const sStock = prodInv['S'] !== undefined ? prodInv['S'] : fallback.S;
    const mStock = prodInv['M'] !== undefined ? prodInv['M'] : fallback.M;
    const lStock = prodInv['L'] !== undefined ? prodInv['L'] : fallback.L;

    return {
      ...baseProduct,
      sizes: [
        { size: 'S' as GloveSize, inStock: sStock > 0, stockCount: sStock },
        { size: 'M' as GloveSize, inStock: mStock > 0, stockCount: mStock },
        { size: 'L' as GloveSize, inStock: lStock > 0, stockCount: lStock },
      ],
    };
  };

  const rdzn1Product = React.useMemo(
    () => mergeProductInventory(RDZN1_WHITEOUTS_PRODUCT),
    [inventories]
  );

  const rdzn1BlackoutsProduct = React.useMemo(
    () => mergeProductInventory(RDZN1_BLACKOUTS_PRODUCT),
    [inventories]
  );

  const eliteProduct = React.useMemo(
    () => mergeProductInventory(SINGLE_PRODUCT),
    [inventories]
  );

  const activeProduct = React.useMemo(() => {
    if (selectedProduct.id === SINGLE_PRODUCT.id) return eliteProduct;
    if (selectedProduct.id === RDZN1_BLACKOUTS_PRODUCT.id) return rdzn1BlackoutsProduct;
    return rdzn1Product;
  }, [selectedProduct.id, rdzn1Product, rdzn1BlackoutsProduct, eliteProduct]);

  const activeProducts = React.useMemo(() => {
    const list: Product[] = [];
    if (isRdzn1Active) list.push(rdzn1Product);
    if (isRdzn1BlackoutsActive) list.push(rdzn1BlackoutsProduct);
    if (isEliteGlovesActive) list.push(eliteProduct);
    return list;
  }, [rdzn1Product, rdzn1BlackoutsProduct, eliteProduct, isRdzn1Active, isRdzn1BlackoutsActive, isEliteGlovesActive]);

  const handleToggleRdzn1 = async (nextActive: boolean) => {
    setIsRdzn1Active(nextActive);
    try {
      localStorage.setItem('oci_rdzn1_active_v1', String(nextActive));
    } catch {}
    await setProductVisibilityInFirestore(nextActive, RDZN1_WHITEOUTS_PRODUCT.id);
    addToast(
      nextActive ? 'Product Live' : 'Product Removed',
      nextActive
        ? 'RDZN1 WHITEOUTS are now live in Collection.'
        : 'RDZN1 WHITEOUTS have been removed from Collection.'
    );
  };

  const handleToggleRdzn1Blackouts = async (nextActive: boolean) => {
    setIsRdzn1BlackoutsActive(nextActive);
    try {
      localStorage.setItem('oci_rdzn1_blackouts_active_v1', String(nextActive));
    } catch {}
    await setProductVisibilityInFirestore(nextActive, RDZN1_BLACKOUTS_PRODUCT.id);
    addToast(
      nextActive ? 'Product Live' : 'Product Removed',
      nextActive
        ? 'RDZN1 BLACKOUTS are now live in Collection.'
        : 'RDZN1 BLACKOUTS have been removed from Collection.'
    );
  };

  const handleToggleEliteGloves = async (nextActive: boolean) => {
    setIsEliteGlovesActive(nextActive);
    try {
      localStorage.setItem('oci_elite_gloves_active_v1', String(nextActive));
    } catch {}
    await setProductVisibilityInFirestore(nextActive, SINGLE_PRODUCT.id);
    addToast(
      nextActive ? 'Product Re-Added' : 'Product Removed',
      nextActive
        ? 'ELITE 1.0 GLOVES are now live in Collection.'
        : 'ELITE 1.0 GLOVES have been removed from Collection.'
    );
  };

  // Modals & Drawers
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isSizingModalOpen, setIsSizingModalOpen] = useState(false);
  const [isReviewsModalOpen, setIsReviewsModalOpen] = useState(false);
  const [isOrdersModalOpen, setIsOrdersModalOpen] = useState(false);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);

  // Private Order Details Route (Accessible exclusively via direct URL: /order-details)
  const [isOrderDetailsRoute, setIsOrderDetailsRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const path = window.location.pathname.toLowerCase();
    return path === '/order-details' || path === '/order-details/';
  });

  // Secret Giveaway Promo status (One-Time Use)
  const [isGiveawayUsed, setIsGiveawayUsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('oci_promo_G1VEAWAY013_used') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    fetch('/api/promos/check/G1VEAWAY013')
      .then((res) => res.json())
      .then((data) => {
        if (data.isUsed) {
          setIsGiveawayUsed(true);
          try {
            localStorage.setItem('oci_promo_G1VEAWAY013_used', 'true');
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname.toLowerCase();
      setIsOrderDetailsRoute(path === '/order-details' || path === '/order-details/');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Owner shortcut: Ctrl+Shift+O (or Cmd+Shift+O) or URL param ?dispatch=1 / ?admin=1 to toggle protected Orders & Dispatch Hub
  useEffect(() => {
    // 1. Check URL parameters for direct mobile bookmark access (e.g. yourstore.com/?dispatch=1)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('dispatch') === '1' || urlParams.get('admin') === '1' || urlParams.get('portal') === '1') {
      setIsOrdersModalOpen(true);
    }

    // 2. Keyboard shortcut for desktop
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        setIsOrdersModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Pop-up Toast Notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Scroll to top on page navigation
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentPage]);

  useEffect(() => {
    try {
      localStorage.setItem('oci_cart_items_v2', JSON.stringify(cartItems));
    } catch (e) {
      console.warn('Could not persist cart:', e);
    }
  }, [cartItems]);

  const addToast = (title: string, description?: string) => {
    const id = `toast-${Date.now()}`;
    setToasts((prev) => [...prev, { id, title, description }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  const handleDismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleAddToCart = (product: Product, size: GloveSize, quantity: number = 1): boolean => {
    const prodInv = inventories[product.id] || getDefaultStockForProduct(product.id);
    const stockAvailable = prodInv[size] !== undefined ? prodInv[size] : 0;
    if (stockAvailable <= 0) {
      addToast('Size Sold Out', `Size ${size} is currently sold out and cannot be purchased.`);
      return false;
    }

    const cartItemId = `${product.id}-${size}`;
    const existing = cartItems.find((item) => item.cartItemId === cartItemId);
    const existingQty = existing ? existing.quantity : 0;
    const requestedTotal = existingQty + quantity;

    if (requestedTotal > stockAvailable) {
      if (existingQty >= stockAvailable) {
        addToast('Stock Limit Reached', `Only ${stockAvailable} available in Size ${size}. You already have ${existingQty} in your match bag.`);
        return false;
      }
      const allowedAdd = stockAvailable - existingQty;
      setCartItems((prev) =>
        prev.map((item) =>
          item.cartItemId === cartItemId ? { ...item, quantity: stockAvailable } : item
        )
      );
      addToast('Bag Adjusted to Max Stock', `Added ${allowedAdd} pair${allowedAdd > 1 ? 's' : ''} (all ${stockAvailable} remaining in Size ${size}).`);
      return true;
    }

    setCartItems((prev) => {
      if (existing) {
        return prev.map((item) =>
          item.cartItemId === cartItemId ? { ...item, quantity: item.quantity + quantity } : item
        );
      }
      return [
        ...prev,
        {
          cartItemId,
          product,
          selectedSize: size,
          selectedCut: product.cut,
          quantity
        }
      ];
    });

    addToast('Added to Match Bag', `${product.name} (Size ${size})`);
    return true;
  };

  const handleBuyNow = (product: Product, size: GloveSize, quantity: number = 1) => {
    const prodInv = inventories[product.id] || getDefaultStockForProduct(product.id);
    const stockAvailable = prodInv[size] !== undefined ? prodInv[size] : 0;
    if (stockAvailable <= 0) {
      addToast('Size Sold Out', `Size ${size} is sold out. Please select another size.`);
      return;
    }
    const added = handleAddToCart(product, size, quantity);
    if (added) {
      setIsCheckoutOpen(true);
    }
  };

  const handleUpdateQuantity = (cartItemId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.cartItemId === cartItemId) {
            const newQty = item.quantity + delta;
            if (newQty <= 0) return null;
            const prodInv = inventories[item.product.id] || getDefaultStockForProduct(item.product.id);
            const stockAvailable = prodInv[item.selectedSize] !== undefined ? prodInv[item.selectedSize] : 99;
            if (delta > 0 && newQty > stockAvailable) {
              addToast('Maximum Stock Reached', `Only ${stockAvailable} pair${stockAvailable === 1 ? '' : 's'} available in Size ${item.selectedSize}.`);
              return item;
            }
            return { ...item, quantity: newQty };
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const handleRemoveCartItem = (cartItemId: string) => {
    setCartItems((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
    addToast('Item Removed', 'Matchday bag updated');
  };

  const handleApplyPromo = (code: string): boolean => {
    const clean = code.trim().toUpperCase();
    if (clean === 'G1VEAWAY013') {
      const isAlreadyUsed = isGiveawayUsed || localStorage.getItem('oci_promo_G1VEAWAY013_used') === 'true';
      if (isAlreadyUsed) {
        addToast('Promo Code Already Claimed', 'Code G1VEAWAY013 was a ONE-TIME USE discount and has already been redeemed.');
        return false;
      }
      setAppliedPromo('G1VEAWAY013');
      setDiscountPercentage(100);
      addToast('Secret Giveaway Unlocked! 🎁', 'G1VEAWAY013 applied: 100% OFF (One-Time Use)!');
      return true;
    }
    if (clean === 'C0D3SPEC1AL15') {
      setAppliedPromo('C0D3SPEC1AL15');
      setDiscountPercentage(0);
      addToast('Special Code Unlocked! 🎉', 'Code C0D3SPEC1AL15 applied: Free Shipping + €2 OFF!');
      return true;
    }
    if (clean === 'EDITOR15') {
      setAppliedPromo('EDITOR15');
      setDiscountPercentage(15);
      addToast('Secret Code Unlocked! 🎉', 'Code EDITOR15 applied: 15% off your Gaelic gloves!');
      return true;
    }
    if (clean === 'OCI5') {
      setAppliedPromo('OCI5');
      setDiscountPercentage(5);
      addToast('5% Discount Applied', 'Code OCI5 applied: 5% off your order!');
      return true;
    }
    if (clean === 'FRIDAY10') {
      const endMs = new Date(2026, 10, 29, 23, 59, 59).getTime();
      if (Date.now() > endMs) {
        addToast('Black Friday Ended', 'Code FRIDAY10 expired on Sunday 29 Nov at 11:59 PM.');
        return false;
      }
      setAppliedPromo('FRIDAY10');
      setDiscountPercentage(10);
      addToast('Black Friday 10% OFF Applied', 'Code FRIDAY10 applied: 10% off your order!');
      return true;
    }
    if (clean === 'OCI10') {
      setAppliedPromo('OCI10');
      setDiscountPercentage(10);
      addToast('Promo Applied', '10% Locker Room discount applied');
      return true;
    }
    return false;
  };

  const handleRemovePromo = () => {
    setAppliedPromo(null);
    setDiscountPercentage(0);
    addToast('Discount Removed', 'Standard pricing restored');
  };

  // Automatically remove FRIDAY10 if it was already applied when the Black Friday deadline passes
  useEffect(() => {
    if (appliedPromo !== 'FRIDAY10') return;
    const endMs = new Date(2026, 10, 29, 23, 59, 59).getTime();
    const remaining = endMs - Date.now();
    if (remaining <= 0) {
      setAppliedPromo(null);
      setDiscountPercentage(0);
      return;
    }
    const timer = setTimeout(() => {
      setAppliedPromo(null);
      setDiscountPercentage(0);
    }, Math.min(remaining + 500, 2147483647));
    return () => clearTimeout(timer);
  }, [appliedPromo]);

  const handleAddReview = (newRev: Omit<Review, 'id' | 'date' | 'helpfulCount'>) => {
    const created: Review = {
      ...newRev,
      id: `rev-${Date.now()}`,
      date: 'Just now',
      helpfulCount: 0
    };
    setReviews((prev) => [created, ...prev]);
    addToast('Review Published', 'Thank you for your Gaelic matchday feedback!');
  };

  const localDeductedOrderIdsRef = React.useRef<Set<string>>(new Set());

  const handleOrderCompleted = async (order: Order) => {
    setRecentOrders((prev) => [order, ...prev.filter((o) => o.orderId !== order.orderId)]);

    // Save to client backup storage for immediate visibility in Orders Dispatch Hub
    try {
      const stored = JSON.parse(localStorage.getItem('oci_orders_store') || '[]');
      const updated = [order, ...stored.filter((o: any) => o && o.orderId !== order.orderId)];
      localStorage.setItem('oci_orders_store', JSON.stringify(updated));
    } catch {}

    // Ensure order is sent and persisted to server database without duplicating emails
    const alreadyEmailed = hasOrderEmailBeenDispatched(order.orderId);
    try {
      fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...order, skipEmail: alreadyEmailed }),
      })
        .then(async (res) => {
          if (alreadyEmailed) return;
          const cType = res.headers.get('content-type') || '';
          if (res.ok && cType.includes('application/json')) {
            const data = await res.json();
            if (data?.emailDispatched === true) {
              markOrderEmailDispatched(order.orderId);
              return;
            }
          }
          await sendOrderEmailNotification(order);
        })
        .catch(() => {
          if (!alreadyEmailed) {
            sendOrderEmailNotification(order).catch(() => {});
          }
        });
    } catch {
      if (!alreadyEmailed) {
        sendOrderEmailNotification(order).catch(() => {});
      }
    }

    // If giveaway promo was used, mark it permanently consumed
    if (order.appliedPromo === 'G1VEAWAY013' || appliedPromo === 'G1VEAWAY013') {
      setIsGiveawayUsed(true);
      try {
        localStorage.setItem('oci_promo_G1VEAWAY013_used', 'true');
      } catch {}
      fetch('/api/promos/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'G1VEAWAY013', orderId: order.orderId }),
      }).catch(() => {});
    }

    // Strictly deduct purchased sizes ONCE per orderId across Firestore, React state, and server
    if (Array.isArray(order.items) && order.items.length > 0) {
      const alreadyDeductedBefore =
        hasOrderInventoryBeenDeducted(order.orderId) ||
        localDeductedOrderIdsRef.current.has(order.orderId);

      const fsResult = await deductInventoryInFirestore(order.items, order.orderId).catch(() => ({
        success: false,
        alreadyProcessed: false,
        updated: {} as Record<string, { S: number; M: number; L: number }>,
      }));

      if (fsResult.success && fsResult.updated && Object.keys(fsResult.updated).length > 0) {
        // Set exact authoritative post-deduction counts returned by Firestore (idempotent, never double-subtracts)
        setInventories((prev) => {
          const next = { ...prev };
          Object.entries(fsResult.updated).forEach(([pid, counts]) => {
            next[pid] = {
              ...(next[pid] || {}),
              S: counts.S,
              M: counts.M,
              L: counts.L,
            } as Record<GloveSize, number>;
          });
          return next;
        });
      } else if (!fsResult.success && !alreadyDeductedBefore) {
        // Offline / Firestore unavailable fallback: deduct once locally
        localDeductedOrderIdsRef.current.add(order.orderId);
        setInventories((prev) => {
          const next = { ...prev };
          order.items.forEach((it) => {
            const pid = it.product?.id || SINGLE_PRODUCT.id;
            const fallback = getDefaultStockForProduct(pid);
            const prodInv = { ...(next[pid] || fallback) };
            const sz = it.selectedSize;
            if (prodInv[sz] !== undefined) {
              prodInv[sz] = Math.max(0, prodInv[sz] - (it.quantity || 1));
            }
            next[pid] = prodInv as Record<GloveSize, number>;
          });
          return next;
        });
      }

      saveOrderToFirestore(order).catch(() => {});

      // Fallback local server API call (pass orderId so Express never double-deducts)
      fetch('/api/inventory/deduct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: order.items, orderId: order.orderId }),
      }).catch((e) => console.warn('Could not sync inventory deduction to server:', e));
    }

    addToast('Order Dispatched', `Order #${order.orderId} logged & dispatched to contactocisports@gmail.com`);
  };

  const cartTotalCount = cartItems.reduce((acc, i) => acc + i.quantity, 0);

  // Dedicated Private Store Owner "Order Details" View
  if (isOrderDetailsRoute) {
    return <OrderDetailsPage />;
  }

  return (
    <div className="min-h-screen bg-black text-[#f4f4f5] flex flex-col font-['Plus_Jakarta_Sans',sans-serif] selection:bg-[#e5b338]/30 selection:text-white">
      
      {/* Minimal Top Header */}
      <Navbar
        currentPage={currentPage}
        onNavigate={(page) => setCurrentPage(page)}
        cartCount={cartTotalCount}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenReviews={() => setIsReviewsModalOpen(true)}
        onOpenChat={() => {
          const chatBtn = document.getElementById('open-live-chat-btn');
          if (chatBtn) chatBtn.click();
        }}
        currency={currency}
        onCurrencyChange={setCurrency}
        onApplyPromo={handleApplyPromo}
      />

      {/* Page Routing (No long scroll: Loads new page when clicking SHOP NOW) */}
      <main className="flex-1 flex flex-col">
        <AnimatePresence mode="wait">
          {currentPage === 'home' ? (
            <motion.div
              key="home"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="flex-1 flex flex-col"
            >
              <Hero 
                onShopNow={() => {
                  setCurrentPage('collection');
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }} 
                onViewReviews={() => setIsReviewsModalOpen(true)}
              />
            </motion.div>
          ) : currentPage === 'collection' ? (
            <motion.div
              key="collection"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="flex-1 flex flex-col"
            >
              <CollectionPage
                products={activeProducts}
                currency={currency}
                onSelectProduct={(prod) => {
                  setSelectedProduct(prod);
                  setCurrentPage('product');
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
                onBackToHome={() => {
                  setCurrentPage('home');
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
                onAddToCart={handleAddToCart}
                onOpenSizingModal={() => setIsSizingModalOpen(true)}
              />
            </motion.div>
          ) : activeProducts.some((p) => p.id === activeProduct.id) ? (
            <motion.div
              key="product"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="flex-1 flex flex-col"
            >
              <ProductPage
                product={activeProduct}
                currency={currency}
                onBackToHome={() => {
                  setCurrentPage('collection');
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
                onAddToCart={handleAddToCart}
                onBuyNow={handleBuyNow}
                onOpenSizingModal={() => setIsSizingModalOpen(true)}
                reviews={reviews}
                onAddReview={handleAddReview}
                appliedPromo={appliedPromo}
                discountPercentage={discountPercentage}
                onApplyPromo={handleApplyPromo}
                onRemovePromo={handleRemovePromo}
              />
            </motion.div>
          ) : (
            <motion.div
              key="collection-empty"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="flex-1 flex flex-col"
            >
              <CollectionPage
                products={activeProducts}
                currency={currency}
                onSelectProduct={(prod) => {
                  setSelectedProduct(prod);
                  setCurrentPage('product');
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
                onBackToHome={() => {
                  setCurrentPage('home');
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
                onAddToCart={handleAddToCart}
                onOpenSizingModal={() => setIsSizingModalOpen(true)}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Minimalistic Footer */}
      <footer className="py-7 border-t border-zinc-900 bg-black text-xs text-zinc-400">
        <div className="max-w-6xl mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
            <span className="font-bold text-white uppercase tracking-wider font-['Outfit']">OCI</span>
            <span className="text-zinc-600">•</span>
            <span>Any Condition. We Have You Covered.</span>
            <span className="text-zinc-600">•</span>
            <a
              href="mailto:contactocisports@gmail.com"
              className="text-zinc-300 hover:text-[#d4af37] underline decoration-zinc-800 hover:decoration-[#d4af37] transition-colors"
            >
              contactocisports@gmail.com
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 text-[11px]">
            <span>Fast DPD & An Post Tracked</span>
            <span className="text-zinc-600">•</span>
            <button
              onClick={() => setIsSizingModalOpen(true)}
              className="hover:text-white underline cursor-pointer"
            >
              Hand Sizing Guide
            </button>
            <span className="text-zinc-600">•</span>
            <button
              onClick={() => setIsOrdersModalOpen(true)}
              className="text-zinc-500 hover:text-zinc-300 py-1.5 px-2 -my-1 rounded-md flex items-center gap-1 cursor-pointer transition-colors active:bg-zinc-800"
              title="Owner Dispatch Portal"
            >
              <Lock className="w-3 h-3 text-zinc-500" />
              <span>Staff Portal</span>
            </button>
          </div>

          <div className="text-[11px] text-zinc-500">
            © {new Date().getFullYear()} OCI. All rights reserved.
          </div>
        </div>
      </footer>

      {/* MODALS & DRAWERS */}

      {/* Hand Sizing Guide Calculator Modal */}
      <SizingGuideModal
        isOpen={isSizingModalOpen}
        onClose={() => setIsSizingModalOpen(false)}
        onSelectSize={(selectedSize) => {
          addToast('Size Selected', `Selected size ${selectedSize}`);
        }}
      />

      {/* Shopping Bag Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cartItems}
        currency={currency}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveCartItem}
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          setIsCheckoutOpen(true);
        }}
        appliedPromo={appliedPromo}
        discountPercentage={discountPercentage}
        onApplyPromo={handleApplyPromo}
        onRemovePromo={handleRemovePromo}
        inventory={inventories[activeProduct.id]}
        inventories={inventories}
      />

      {/* Multi-Step Secure Checkout Modal */}
      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        items={cartItems}
        currency={currency}
        discountPercentage={discountPercentage}
        appliedPromo={appliedPromo}
        onApplyPromo={handleApplyPromo}
        onRemovePromo={handleRemovePromo}
        onOrderCompleted={handleOrderCompleted}
        onClearCart={() => setCartItems([])}
        onOpenStaffPortal={() => setIsOrdersModalOpen(true)}
      />

      {/* Orders & Dispatch Hub for Store Manager */}
      <OrdersDispatchModal
        isOpen={isOrdersModalOpen}
        onClose={() => setIsOrdersModalOpen(false)}
        recentOrders={recentOrders}
        isEliteGlovesActive={isEliteGlovesActive}
        onToggleEliteGloves={handleToggleEliteGloves}
        isRdzn1Active={isRdzn1Active}
        onToggleRdzn1={handleToggleRdzn1}
        isRdzn1BlackoutsActive={isRdzn1BlackoutsActive}
        onToggleRdzn1Blackouts={handleToggleRdzn1Blackouts}
      />

      {/* Live Chat Support Widget */}
      <LiveChatWidget />

      {/* Pop-up Micro-Notification Toast */}
      <NotificationToast
        toasts={toasts}
        onDismiss={handleDismissToast}
      />

    </div>
  );
}
