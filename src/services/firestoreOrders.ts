import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  updateDoc,
  onSnapshot,
  query,
  runTransaction
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Order, CartItem, GloveSize } from '../types';

const ORDERS_COLLECTION = 'orders';
const INVENTORY_COLLECTION = 'inventory';
const INVENTORY_DOC_ID = 'oci-elite-2-gloves';
const RDZN1_DOC_ID = 'rdzn1-whiteouts';
const RDZN1_BLACKOUTS_DOC_ID = 'rdzn1-blackouts';
const DEDUCTED_ORDERS_STORAGE_KEY = 'oci_deducted_orders_v1';

// Current default stock for ELITE 1.0 GLOVES
export const DEFAULT_LIVE_INVENTORY: Record<GloveSize, number> = {
  S: 2,
  M: 0,
  L: 0,
  'Youth M': 0,
  'Youth L': 0,
  'Adult S': 0,
  'Adult M': 0,
  'Adult L': 0,
  'Adult XL': 0,
  'Adult XXL': 0,
};

export interface ProductInventoryCounts {
  S: number;
  M: number;
  L: number;
}

export interface DeductInventoryResult {
  success: boolean;
  alreadyProcessed?: boolean;
  updated: Record<string, ProductInventoryCounts>;
}

function getSafeProductId(rawId?: string): string {
  return rawId && /^[a-zA-Z0-9_\-]+$/.test(rawId) ? rawId : INVENTORY_DOC_ID;
}

function getProductDefaults(safeId: string): {
  defaultStock: ProductInventoryCounts;
  defaultVisible: boolean;
  stockVersion: number;
} {
  if (safeId === RDZN1_DOC_ID) {
    return {
      defaultStock: { S: 2, M: 5, L: 6 },
      defaultVisible: true,
      stockVersion: 3,
    };
  }
  if (safeId === RDZN1_BLACKOUTS_DOC_ID) {
    return {
      defaultStock: { S: 3, M: 2, L: 0 },
      defaultVisible: true,
      stockVersion: 1,
    };
  }
  return {
    defaultStock: { S: 2, M: 0, L: 0 },
    defaultVisible: false,
    stockVersion: 1,
  };
}

// Client-side per-orderId idempotency tracking (prevents double deductions across PayPalButton, CheckoutModal, and App)
const deductedOrderIds = new Set<string>();
const inFlightDeductions = new Map<string, Promise<DeductInventoryResult>>();
const lastUpdatedCountsByOrderId = new Map<string, Record<string, ProductInventoryCounts>>();

try {
  if (typeof window !== 'undefined' && window.localStorage) {
    const raw = window.localStorage.getItem(DEDUCTED_ORDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((id) => {
          if (typeof id === 'string' && id) deductedOrderIds.add(id);
        });
      }
    }
  }
} catch {}

export function hasOrderInventoryBeenDeducted(orderId?: string): boolean {
  const clean = typeof orderId === 'string' ? orderId.trim() : '';
  return Boolean(clean && deductedOrderIds.has(clean));
}

function markOrderInventoryDeducted(orderId: string): void {
  const clean = orderId.trim();
  if (!clean) return;
  deductedOrderIds.add(clean);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const recent = Array.from(deductedOrderIds).slice(-100);
      window.localStorage.setItem(DEDUCTED_ORDERS_STORAGE_KEY, JSON.stringify(recent));
    }
  } catch {}
}

/**
 * Persist completed order to Firestore cloud database
 */
export async function saveOrderToFirestore(order: Order): Promise<boolean> {
  const path = `${ORDERS_COLLECTION}/${order.orderId}`;
  try {
    const cleanPayload = {
      orderId: order.orderId,
      paypalOrderId: order.paypalOrderId || '',
      paypalTransactionId: order.paypalTransactionId || '',
      status: String(order.status || 'Processing').slice(0, 32),
      dispatchStatus: order.dispatchStatus || 'processing',
      createdAt: order.createdAt || new Date().toISOString(),
      date: order.date || new Date().toISOString(),
      customerEmail: order.shippingDetails?.email || order.payerEmail || '',
      customerName: order.shippingDetails?.fullName || order.customerName || '',
      items: order.items || [],
      shippingDetails: order.shippingDetails || {},
      subtotal: Number(order.subtotal || 0),
      shippingCost: Number(order.shippingCost || 0),
      discountAmount: Number(order.discountAmount || 0),
      total: Math.max(0, Number(order.total || 0)),
      currency: order.currency || 'EUR',
      appliedPromo: order.appliedPromo || null,
      paymentMethod: order.paymentMethod || 'paypal',
      deliveryMethod: order.deliveryMethod || 'Tracked Express Delivery',
      updatedAt: new Date().toISOString(),
    };

    const orderRef = doc(db, ORDERS_COLLECTION, order.orderId);
    await runTransaction(db, async (transaction) => {
      const existing = await transaction.get(orderRef);
      if (existing.exists()) {
        transaction.set(orderRef, {
          ...cleanPayload,
          orderId: existing.data().orderId || order.orderId,
        });
      } else {
        transaction.set(orderRef, cleanPayload);
      }
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return false;
  }
}

/**
 * Real-time subscription to orders in Firestore
 */
export function subscribeOrders(
  onOrdersUpdated: (orders: Order[]) => void,
  onError?: (err: any) => void
): () => void {
  const path = ORDERS_COLLECTION;
  try {
    const q = query(collection(db, ORDERS_COLLECTION));
    return onSnapshot(
      q,
      (snapshot) => {
        const ordersList: Order[] = [];
        snapshot.forEach((d) => {
          ordersList.push(d.data() as Order);
        });
        // Sort descending by date
        ordersList.sort((a, b) => {
          const dateA = new Date(a.createdAt || a.date || 0).getTime();
          const dateB = new Date(b.createdAt || b.date || 0).getTime();
          return dateB - dateA;
        });
        onOrdersUpdated(ordersList);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
        if (onError) onError(error);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return () => {};
  }
}

/**
 * Update dispatch status, tracking number, or notes for an order
 */
export async function updateOrderInFirestore(
  orderId: string,
  updates: Partial<Order>
): Promise<boolean> {
  const path = `${ORDERS_COLLECTION}/${orderId}`;
  try {
    const docRef = doc(db, ORDERS_COLLECTION, orderId);
    await updateDoc(docRef, {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    return false;
  }
}

/**
 * Real-time subscription to live glove sizes inventory for a specific product
 */
export function subscribeProductInventory(
  productId: string,
  onInventoryUpdated: (inv: Record<string, number>) => void,
  options?: {
    defaultStock?: { S: number; M: number; L: number };
    defaultVisible?: boolean;
    stockVersion?: number;
    onError?: (err: any) => void;
  }
): () => void {
  const safeId = getSafeProductId(productId);
  const defaults = getProductDefaults(safeId);
  const defaultStock = options?.defaultStock || defaults.defaultStock;
  const defaultVisible = options?.defaultVisible ?? defaults.defaultVisible;
  const targetVersion = options?.stockVersion ?? defaults.stockVersion;
  const path = `${INVENTORY_COLLECTION}/${safeId}`;

  try {
    const invRef = doc(db, INVENTORY_COLLECTION, safeId);
    return onSnapshot(
      invRef,
      async (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          const currentVersion = typeof data.stockVersion === 'number' ? data.stockVersion : 1;
          if (targetVersion > 1 && currentVersion < targetVersion) {
            try {
              let finalCounts: Record<string, number> = { ...defaultStock };
              await runTransaction(db, async (transaction) => {
                const fresh = await transaction.get(invRef);
                const freshData: Record<string, any> = fresh.exists() ? fresh.data() : {};
                const freshVer = typeof freshData.stockVersion === 'number' ? freshData.stockVersion : 1;
                if (freshVer < targetVersion) {
                  transaction.set(invRef, {
                    S: defaultStock.S,
                    M: defaultStock.M,
                    L: defaultStock.L,
                    isVisible: typeof freshData.isVisible === 'boolean' ? freshData.isVisible : defaultVisible,
                    stockVersion: targetVersion,
                    processedOrderIds: [],
                    updatedAt: new Date().toISOString(),
                  });
                  finalCounts = { ...defaultStock };
                } else {
                  finalCounts = {
                    S: typeof freshData.S === 'number' ? freshData.S : defaultStock.S,
                    M: typeof freshData.M === 'number' ? freshData.M : defaultStock.M,
                    L: typeof freshData.L === 'number' ? freshData.L : defaultStock.L,
                  };
                }
              });
              onInventoryUpdated(finalCounts);
              return;
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, path);
            }
          }
          onInventoryUpdated({
            S: typeof data.S === 'number' ? data.S : defaultStock.S,
            M: typeof data.M === 'number' ? data.M : defaultStock.M,
            L: typeof data.L === 'number' ? data.L : defaultStock.L,
          });
        } else {
          // Initialize live cloud inventory atomically so it never overwrites a concurrent purchase
          try {
            let finalCounts: Record<string, number> = { ...defaultStock };
            await runTransaction(db, async (transaction) => {
              const fresh = await transaction.get(invRef);
              if (!fresh.exists()) {
                transaction.set(invRef, {
                  S: defaultStock.S,
                  M: defaultStock.M,
                  L: defaultStock.L,
                  isVisible: defaultVisible,
                  stockVersion: targetVersion,
                  processedOrderIds: [],
                  updatedAt: new Date().toISOString(),
                });
                finalCounts = { ...defaultStock };
              } else {
                const freshData = fresh.data();
                finalCounts = {
                  S: typeof freshData.S === 'number' ? freshData.S : defaultStock.S,
                  M: typeof freshData.M === 'number' ? freshData.M : defaultStock.M,
                  L: typeof freshData.L === 'number' ? freshData.L : defaultStock.L,
                };
              }
            });
            onInventoryUpdated(finalCounts);
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, path);
          }
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
        if (options?.onError) options.onError(error);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return () => {};
  }
}

/**
 * Real-time subscription to live glove sizes inventory (default product)
 */
export function subscribeInventory(
  onInventoryUpdated: (inv: Record<string, number>) => void,
  onError?: (err: any) => void
): () => void {
  return subscribeProductInventory(INVENTORY_DOC_ID, onInventoryUpdated, {
    defaultStock: { S: 2, M: 0, L: 0 },
    defaultVisible: false,
    onError,
  });
}

/**
 * Pre-checkout live stock validation against Firestore server counts
 */
export async function validateStockInFirestore(
  items: CartItem[]
): Promise<{ available: boolean; error?: string }> {
  if (!Array.isArray(items) || items.length === 0) {
    return { available: false, error: 'Your match bag is empty.' };
  }

  // Sum requested quantity per (productId, size) so multiple line items are validated together
  const requestedMap = new Map<string, { productId: string; productName: string; size: string; qty: number }>();
  for (const item of items) {
    const productId = getSafeProductId(item.product?.id);
    const size = String(item.selectedSize || 'M').trim();
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const key = `${productId}::${size}`;
    const existing = requestedMap.get(key);
    if (existing) {
      existing.qty += qty;
    } else {
      requestedMap.set(key, {
        productId,
        productName: item.product?.name || productId,
        size,
        qty,
      });
    }
  }

  const productCache = new Map<string, Record<string, number>>();

  for (const req of requestedMap.values()) {
    let counts = productCache.get(req.productId);
    if (!counts) {
      const defaults = getProductDefaults(req.productId);
      const invRef = doc(db, INVENTORY_COLLECTION, req.productId);
      const path = `${INVENTORY_COLLECTION}/${req.productId}`;
      try {
        let snap;
        try {
          snap = await getDocFromServer(invRef);
        } catch {
          snap = await getDoc(invRef);
        }

        if (snap.exists()) {
          const data: Record<string, any> = snap.data();
          const currentVer = typeof data.stockVersion === 'number' ? data.stockVersion : 1;
          if (defaults.stockVersion > 1 && currentVer < defaults.stockVersion) {
            counts = { ...defaults.defaultStock };
          } else {
            counts = {
              S: typeof data.S === 'number' ? data.S : defaults.defaultStock.S,
              M: typeof data.M === 'number' ? data.M : defaults.defaultStock.M,
              L: typeof data.L === 'number' ? data.L : defaults.defaultStock.L,
            };
          }
        } else {
          counts = { ...defaults.defaultStock };
        }
        productCache.set(req.productId, counts);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, path);
        // Do not hard-block checkout if Firestore is temporarily unreachable; transaction still protects consistency
        counts = { ...defaults.defaultStock };
        productCache.set(req.productId, counts);
      }
    }

    const availableCount = counts[req.size] !== undefined ? counts[req.size] : 0;
    if (availableCount <= 0) {
      return {
        available: false,
        error: `${req.productName} (Size ${req.size}) is now SOLD OUT and can no longer be purchased.`,
      };
    }
    if (req.qty > availableCount) {
      return {
        available: false,
        error: `Only ${availableCount} pair${availableCount === 1 ? '' : 's'} remaining for ${req.productName} (Size ${req.size}). Please lower your quantity.`,
      };
    }
  }

  return { available: true };
}

/**
 * Atomically decrement inventory in Firestore per product when a customer completes a sale.
 * Enforces strict single-deduction idempotency per orderId across both client and Firestore.
 */
export async function deductInventoryInFirestore(
  items: CartItem[],
  orderId?: string
): Promise<DeductInventoryResult> {
  if (!Array.isArray(items) || items.length === 0) {
    return { success: true, updated: {} };
  }

  const cleanOrderId = typeof orderId === 'string' && orderId.trim() ? orderId.trim() : undefined;

  if (cleanOrderId) {
    const existingFlight = inFlightDeductions.get(cleanOrderId);
    if (existingFlight) {
      return existingFlight;
    }
    if (deductedOrderIds.has(cleanOrderId)) {
      return {
        success: true,
        alreadyProcessed: true,
        updated: lastUpdatedCountsByOrderId.get(cleanOrderId) || {},
      };
    }
  }

  const runDeduction = async (): Promise<DeductInventoryResult> => {
    // Group items by productId so each product updates its own Firestore inventory doc atomically
    const grouped = new Map<string, CartItem[]>();
    for (const item of items) {
      const safeId = getSafeProductId(item.product?.id);
      const list = grouped.get(safeId) || [];
      list.push(item);
      grouped.set(safeId, list);
    }

    let allSucceeded = true;
    const updatedCounts: Record<string, ProductInventoryCounts> = {};

    for (const [productId, prodItems] of grouped.entries()) {
      const path = `${INVENTORY_COLLECTION}/${productId}`;
      const defaults = getProductDefaults(productId);
      const fallbackStock = defaults.defaultStock;
      const defaultVisible = defaults.defaultVisible;
      const defaultVersion = defaults.stockVersion;

      try {
        const invRef = doc(db, INVENTORY_COLLECTION, productId);
        const resultForProduct = await runTransaction(db, async (transaction) => {
          const invDoc = await transaction.get(invRef);
          const current: Record<string, any> = invDoc.exists() ? invDoc.data() : {};
          const currentVer = typeof current.stockVersion === 'number' ? current.stockVersion : 1;
          const needsMigration = !invDoc.exists() || (defaultVersion > 1 && currentVer < defaultVersion);

          const existingProcessed: string[] = !needsMigration && Array.isArray(current.processedOrderIds)
            ? current.processedOrderIds.filter((id: any) => typeof id === 'string')
            : [];

          const updated: Record<string, any> = {
            S: !needsMigration && typeof current.S === 'number' ? current.S : fallbackStock.S,
            M: !needsMigration && typeof current.M === 'number' ? current.M : fallbackStock.M,
            L: !needsMigration && typeof current.L === 'number' ? current.L : fallbackStock.L,
            isVisible: typeof current.isVisible === 'boolean' ? current.isVisible : defaultVisible,
            stockVersion: needsMigration ? defaultVersion : currentVer,
            processedOrderIds: existingProcessed,
          };

          // Cloud-side atomic idempotency: if this orderId already deducted from this doc, do nothing
          if (cleanOrderId && existingProcessed.includes(cleanOrderId)) {
            return {
              S: updated.S,
              M: updated.M,
              L: updated.L,
            };
          }

          for (const item of prodItems) {
            const size = String(item.selectedSize || '').trim() as 'S' | 'M' | 'L';
            const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
            if (size === 'S' || size === 'M' || size === 'L') {
              updated[size] = Math.max(0, Math.min(1000, updated[size] - qty));
            }
          }

          if (cleanOrderId) {
            updated.processedOrderIds = [...existingProcessed, cleanOrderId].slice(-50);
          }

          transaction.set(invRef, {
            ...updated,
            updatedAt: new Date().toISOString(),
          });

          return {
            S: updated.S,
            M: updated.M,
            L: updated.L,
          };
        });

        updatedCounts[productId] = resultForProduct;
      } catch (error) {
        allSucceeded = false;
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    }

    if (allSucceeded && cleanOrderId) {
      lastUpdatedCountsByOrderId.set(cleanOrderId, updatedCounts);
      markOrderInventoryDeducted(cleanOrderId);
    }

    return {
      success: allSucceeded,
      alreadyProcessed: false,
      updated: updatedCounts,
    };
  };

  if (cleanOrderId) {
    const promise = runDeduction().finally(() => {
      inFlightDeductions.delete(cleanOrderId);
    });
    inFlightDeductions.set(cleanOrderId, promise);
    return promise;
  }

  return runDeduction();
}

/**
 * Set stock directly (for store owner inventory management)
 */
export async function setInventoryInFirestore(
  sizes: { S: number; M: number; L: number },
  productId: string = INVENTORY_DOC_ID
): Promise<boolean> {
  const safeId = getSafeProductId(productId);
  const defaults = getProductDefaults(safeId);
  const path = `${INVENTORY_COLLECTION}/${safeId}`;
  try {
    const invRef = doc(db, INVENTORY_COLLECTION, safeId);
    await runTransaction(db, async (transaction) => {
      const invDoc = await transaction.get(invRef);
      const current: Record<string, any> = invDoc.exists() ? invDoc.data() : {};
      transaction.set(invRef, {
        S: Math.max(0, Math.min(1000, sizes.S)),
        M: Math.max(0, Math.min(1000, sizes.M)),
        L: Math.max(0, Math.min(1000, sizes.L)),
        isVisible: typeof current.isVisible === 'boolean' ? current.isVisible : defaults.defaultVisible,
        stockVersion: typeof current.stockVersion === 'number' ? current.stockVersion : defaults.stockVersion,
        processedOrderIds: Array.isArray(current.processedOrderIds) ? current.processedOrderIds.slice(-50) : [],
        updatedAt: new Date().toISOString(),
      });
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return false;
  }
}

/**
 * Real-time subscription to product storefront visibility
 */
export function subscribeProductVisibility(
  onVisibilityUpdated: (isVisible: boolean) => void,
  productId: string = INVENTORY_DOC_ID,
  defaultVisible: boolean = false
): () => void {
  const safeId = getSafeProductId(productId);
  const path = `${INVENTORY_COLLECTION}/${safeId}`;
  try {
    const invRef = doc(db, INVENTORY_COLLECTION, safeId);
    return onSnapshot(
      invRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          onVisibilityUpdated(typeof data.isVisible === 'boolean' ? data.isVisible : defaultVisible);
        } else {
          onVisibilityUpdated(defaultVisible);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return () => {};
  }
}

/**
 * Toggle product visibility on the Collection page (synced in Firestore)
 */
export async function setProductVisibilityInFirestore(
  isVisible: boolean,
  productId: string = INVENTORY_DOC_ID
): Promise<boolean> {
  const safeId = getSafeProductId(productId);
  const defaults = getProductDefaults(safeId);
  const path = `${INVENTORY_COLLECTION}/${safeId}`;
  try {
    const invRef = doc(db, INVENTORY_COLLECTION, safeId);
    await runTransaction(db, async (transaction) => {
      const invDoc = await transaction.get(invRef);
      const current: Record<string, any> = invDoc.exists()
        ? invDoc.data()
        : defaults.defaultStock;

      transaction.set(invRef, {
        S: typeof current.S === 'number' ? current.S : defaults.defaultStock.S,
        M: typeof current.M === 'number' ? current.M : defaults.defaultStock.M,
        L: typeof current.L === 'number' ? current.L : defaults.defaultStock.L,
        isVisible: Boolean(isVisible),
        stockVersion: typeof current.stockVersion === 'number' ? current.stockVersion : defaults.stockVersion,
        processedOrderIds: Array.isArray(current.processedOrderIds) ? current.processedOrderIds.slice(-50) : [],
        updatedAt: new Date().toISOString(),
      });
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return false;
  }
}
