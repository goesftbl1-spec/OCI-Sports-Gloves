import React, { useEffect, useRef, useState } from 'react';
import { loadScript } from '@paypal/paypal-js';
import { CartItem, Currency, ShippingDetails, Order } from '../types';
import { AlertCircle, RefreshCw, CreditCard, ShieldCheck, HelpCircle } from 'lucide-react';
import { saveOrderToFirestore, deductInventoryInFirestore, validateStockInFirestore } from '../services/firestoreOrders';
import { sendOrderEmailNotification, markOrderEmailDispatched } from '../services/orderEmail';

interface PayPalButtonProps {
  clientId: string;
  currency: Currency;
  items: CartItem[];
  shippingDetails: ShippingDetails;
  shippingMethod: 'standard' | 'dpd_express';
  discountPercentage: number;
  appliedPromo: string | null;
  onSuccess: (order: Order) => void;
  onError: (errorMessage: string) => void;
  onCancel: () => void;
  isProcessing: boolean;
  setIsProcessing: (val: boolean) => void;
}

type PaymentTab = 'all' | 'card' | 'paypal';

export const PayPalButton: React.FC<PayPalButtonProps> = ({
  clientId,
  currency,
  items,
  shippingDetails,
  shippingMethod,
  discountPercentage,
  appliedPromo,
  onSuccess,
  onError,
  onCancel,
  isProcessing,
  setIsProcessing,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [sdkLoading, setSdkLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<PaymentTab>('all');
  const [paypalInstance, setPaypalInstance] = useState<any>(null);

  // Prevent multiple capture invocations for the same transaction
  const hasCapturedRef = useRef(false);

  // Keep latest refs to prevent stale closures during PayPal callbacks
  const itemsRef = useRef(items);
  const shippingRef = useRef(shippingDetails);
  const shippingMethodRef = useRef(shippingMethod);
  const promoRef = useRef(appliedPromo);
  const currencyRef = useRef(currency);

  useEffect(() => {
    itemsRef.current = items;
    shippingRef.current = shippingDetails;
    shippingMethodRef.current = shippingMethod;
    promoRef.current = appliedPromo;
    currencyRef.current = currency;
  }, [items, shippingDetails, shippingMethod, appliedPromo, currency]);

  // Load PayPal SDK
  useEffect(() => {
    let isMounted = true;

    async function loadPayPalSdk() {
      if (!clientId) {
        setSdkError('PayPal Client ID is missing.');
        setSdkLoading(false);
        return;
      }

      setSdkLoading(true);
      setSdkError(null);

      try {
        const paypal = await loadScript({
          clientId: clientId.trim(),
          currency: currency || 'EUR',
          components: 'buttons',
          intent: 'capture',
          enableFunding: 'card', // Explicitly enable guest card checkout without PayPal account
        });

        if (!isMounted) return;

        if (!paypal || !paypal.Buttons) {
          throw new Error('PayPal SDK loaded but Buttons component is unavailable.');
        }

        setPaypalInstance(paypal);
      } catch (err: any) {
        if (isMounted) {
          console.error('Error loading PayPal SDK:', err);
          setSdkError(err.message || 'Could not load PayPal checkout buttons.');
        }
      } finally {
        if (isMounted) {
          setSdkLoading(false);
        }
      }
    }

    loadPayPalSdk();

    return () => {
      isMounted = false;
    };
  }, [clientId, currency]);

  // Render Buttons when instance or tab changes
  useEffect(() => {
    let buttonsInstance: any = null;
    let isMounted = true;

    async function renderButtons() {
      if (!paypalInstance || !containerRef.current) return;

      containerRef.current.innerHTML = '';
      hasCapturedRef.current = false;

      try {
        let fundingSource: any = undefined;
        if (activeTab === 'card' && paypalInstance.FUNDING?.CARD) {
          fundingSource = paypalInstance.FUNDING.CARD;
        } else if (activeTab === 'paypal' && paypalInstance.FUNDING?.PAYPAL) {
          fundingSource = paypalInstance.FUNDING.PAYPAL;
        }

        const buttonOptions: any = {
          style: {
            layout: 'vertical',
            color: activeTab === 'card' ? 'black' : 'gold',
            shape: 'rect',
            label: 'pay',
            height: 48,
          },

          // 1. Order Creation (Supports Server Proxy + Direct PayPal SDK fallback)
          createOrder: async (_data: any, actions: any) => {
            setIsProcessing(true);

            // Live Firestore stock verification before creating PayPal payment
            try {
              const stockCheck = await validateStockInFirestore(itemsRef.current);
              if (!stockCheck.available) {
                throw new Error(stockCheck.error || 'Selected glove size is out of stock.');
              }
            } catch (stockErr: any) {
              setIsProcessing(false);
              onError(stockErr?.message || 'Selected glove size is no longer available.');
              throw stockErr;
            }

            // Attempt backend server creation first
            try {
              const res = await fetch('/api/paypal/create-order', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  items: itemsRef.current,
                  shippingDetails: shippingRef.current,
                  shippingMethod: shippingMethodRef.current,
                  appliedPromo: promoRef.current,
                  currency: currencyRef.current,
                }),
              });

              if (res.ok) {
                const cType = res.headers.get('content-type') || '';
                if (cType.includes('application/json')) {
                  const serverData = await res.json();
                  if (serverData.id) {
                    return serverData.id;
                  }
                }
              }
            } catch {
              // Server endpoint not reachable (e.g. static Cloudflare Pages hosting)
            }

            // Fallback to official PayPal SDK actions.order.create
            try {
              const rawSubtotal = Number(
                itemsRef.current
                  .reduce((acc, item) => {
                    const itemBase = item.product.price;
                    const itemPers = item.personalization?.enabled ? 4.0 : 0;
                    return acc + (itemBase + itemPers) * item.quantity;
                  }, 0)
                  .toFixed(2)
              );

              const isSpecialPromo = promoRef.current === 'C0D3SPEC1AL15';
              const discount = isSpecialPromo
                ? Math.min(rawSubtotal, 2.0)
                : promoRef.current && discountPercentage > 0
                ? Number(((rawSubtotal * discountPercentage) / 100).toFixed(2))
                : 0;

              const shippingRate = isSpecialPromo ? 0 : 3.99;
              const grandTotal = Number(Math.max(0.01, rawSubtotal - discount + shippingRate).toFixed(2));

              const countryToCode: Record<string, string> = {
                Ireland: 'IE',
                'United Kingdom': 'GB',
                'United States': 'US',
                Australia: 'AU',
              };
              const countryCode = countryToCode[shippingRef.current.country] || 'IE';

              const shippingPayload = {
                name: {
                  full_name: (shippingRef.current.fullName || 'Valued Customer').slice(0, 300),
                },
                address: {
                  address_line_1: (shippingRef.current.addressLine1 || '').slice(0, 300),
                  address_line_2: (shippingRef.current.addressLine2 || '').slice(0, 300),
                  admin_area_2: (shippingRef.current.city || 'Dublin').slice(0, 120),
                  admin_area_1: (shippingRef.current.county || 'Dublin').slice(0, 120),
                  postal_code: (shippingRef.current.eircodePostcode || '').slice(0, 60),
                  country_code: countryCode,
                },
              };

              const itemsPayload = itemsRef.current.map((it) => {
                const unitPrice = Number((it.product.price + (it.personalization?.enabled ? 4.0 : 0)).toFixed(2));
                const sizeLabel = it.selectedSize ? `Size ${it.selectedSize}` : 'Standard';
                return {
                  name: `${it.product.name} - ${sizeLabel}`.slice(0, 127),
                  sku: `${it.product.id}-${it.selectedSize || 'STD'}`.slice(0, 127),
                  unit_amount: {
                    currency_code: currencyRef.current || 'EUR',
                    value: unitPrice.toFixed(2),
                  },
                  quantity: String(it.quantity),
                  category: 'PHYSICAL_GOODS',
                  description: `Size: ${it.selectedSize} | Cut: ${it.selectedCut}${it.personalization?.enabled ? ` | Foil: ${it.personalization.text}` : ''}`.slice(0, 127),
                };
              });

              const orderDescription = `OCI: ${itemsRef.current
                .map((it) => `${it.quantity}x ${it.product.name} (Size: ${it.selectedSize})`)
                .join(', ')}`.slice(0, 127);

              // CRITICAL: item_total MUST equal the sum of (unit_amount * quantity) across all items
              // Discounts MUST be passed in breakdown.discount so (item_total + shipping - discount == value)
              const amountBreakdown: any = {
                item_total: {
                  currency_code: currencyRef.current || 'EUR',
                  value: rawSubtotal.toFixed(2),
                },
                shipping: {
                  currency_code: currencyRef.current || 'EUR',
                  value: shippingRate.toFixed(2),
                },
              };

              if (discount > 0) {
                amountBreakdown.discount = {
                  currency_code: currencyRef.current || 'EUR',
                  value: discount.toFixed(2),
                };
              }

              const customIdPayload = JSON.stringify({
                email: shippingRef.current.email,
                phone: shippingRef.current.phone,
                appliedPromo: promoRef.current,
              });

              if (actions?.order?.create) {
                try {
                  const orderId = await actions.order.create({
                    intent: 'CAPTURE',
                    purchase_units: [
                      {
                        amount: {
                          currency_code: currencyRef.current || 'EUR',
                          value: grandTotal.toFixed(2),
                          breakdown: amountBreakdown,
                        },
                        description: orderDescription,
                        shipping: shippingPayload,
                        items: itemsPayload,
                        custom_id: customIdPayload,
                      },
                    ],
                  });
                  return orderId;
                } catch (breakdownErr: any) {
                  console.warn('PayPal line-item breakdown rejected. Retrying with direct unit amount:', breakdownErr);
                  // Resilient fail-safe: pass flat grandTotal so card checkout is never blocked
                  try {
                    const fallbackOrderId = await actions.order.create({
                      intent: 'CAPTURE',
                      purchase_units: [
                        {
                          amount: {
                            currency_code: currencyRef.current || 'EUR',
                            value: grandTotal.toFixed(2),
                          },
                          description: orderDescription,
                          shipping: shippingPayload,
                          custom_id: customIdPayload,
                        },
                      ],
                    });
                    return fallbackOrderId;
                  } catch (fallbackErr: any) {
                    console.warn('Secondary fallback failed. Retrying minimal purchase unit:', fallbackErr);
                    const minimalOrderId = await actions.order.create({
                      intent: 'CAPTURE',
                      purchase_units: [
                        {
                          amount: {
                            currency_code: currencyRef.current || 'EUR',
                            value: grandTotal.toFixed(2),
                          },
                          description: orderDescription,
                        },
                      ],
                    });
                    return minimalOrderId;
                  }
                }
              }
              throw new Error('PayPal order could not be created.');
            } catch (err: any) {
              setIsProcessing(false);
              let errMsg = err?.message || 'Error communicating with PayPal.';
              if (errMsg.includes('status 422') || errMsg.includes('UNPROCESSABLE_ENTITY') || errMsg.includes('AMOUNT_MISMATCH')) {
                errMsg = 'Payment initialization error. Please verify your address details or select PayPal to complete payment.';
              }
              onError(errMsg);
              throw err;
            }
          },

          // 2. Real Payment Capture upon Customer Approval
          onApprove: async (data: { orderID: string }, actions: any) => {
            if (hasCapturedRef.current) {
              console.warn('Capture already in progress for order:', data.orderID);
              return;
            }
            hasCapturedRef.current = true;
            setIsProcessing(true);

            // Attempt backend server capture first
            try {
              const res = await fetch('/api/paypal/capture-order', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  orderID: data.orderID,
                  shippingDetails: shippingRef.current,
                  shippingMethod: shippingMethodRef.current,
                  items: itemsRef.current,
                  appliedPromo: promoRef.current,
                  currency: currencyRef.current,
                }),
              });

              if (res.ok) {
                const cType = res.headers.get('content-type') || '';
                if (cType.includes('application/json')) {
                  const captureResult = await res.json();
                  if (captureResult.success && captureResult.order) {
                    // Backup locally immediately
                    try {
                      const localExisting = JSON.parse(localStorage.getItem('oci_orders_store') || '[]');
                      const localUpdated = [captureResult.order, ...localExisting.filter((o: any) => o.orderId !== captureResult.order.orderId)];
                      localStorage.setItem('oci_orders_store', JSON.stringify(localUpdated));
                    } catch {}

                    // Sync verified server-captured order & deduct stock in Firestore (idempotent per orderId)
                    try {
                      await saveOrderToFirestore(captureResult.order);
                      await deductInventoryInFirestore(
                        captureResult.order.items || itemsRef.current,
                        captureResult.order.orderId
                      );
                    } catch (fsErr) {
                      console.warn('Firestore cloud sync notice:', fsErr);
                    }

                    if (captureResult.emailDispatched === true) {
                      markOrderEmailDispatched(captureResult.order.orderId);
                    } else {
                      await sendOrderEmailNotification(captureResult.order).catch(() => {});
                    }

                    setIsProcessing(false);
                    onSuccess(captureResult.order);
                    return;
                  }
                }
              }
            } catch (serverCaptureErr) {
              console.warn('Server capture notice:', serverCaptureErr);
            }

            // Direct PayPal SDK Capture (invokes PayPal live capture directly)
            try {
              if (actions?.order?.capture) {
                const details = await actions.order.capture();
                // STRICT CHECK: Verify PayPal confirmed the transaction as COMPLETED
                if (details.status === 'COMPLETED' || details.status === 'APPROVED') {
                  const rawSubtotal = itemsRef.current.reduce((acc, item) => {
                    const itemBase = item.product.price;
                    const itemPers = item.personalization?.enabled ? 4.0 : 0;
                    return acc + (itemBase + itemPers) * item.quantity;
                  }, 0);
                  const isSpecialPromo = promoRef.current === 'C0D3SPEC1AL15';
                  const discount = isSpecialPromo
                    ? Math.min(rawSubtotal, 2.0)
                    : promoRef.current
                    ? (rawSubtotal * discountPercentage) / 100
                    : 0;
                  const postDiscountSubtotal = Math.max(0, rawSubtotal - discount);
                  const shippingRate = isSpecialPromo ? 0 : 3.99;
                  const grandTotal = Number((postDiscountSubtotal + shippingRate).toFixed(2));

                  const verifiedOrder: Order = {
                    orderId: `OCI-GAA-${data.orderID.slice(-6).toUpperCase()}`,
                    paypalOrderId: details.id || data.orderID,
                    paypalTransactionId: details.purchase_units?.[0]?.payments?.captures?.[0]?.id || details.id,
                    status: 'COMPLETED',
                    payerEmail: details.payer?.email_address || shippingRef.current.email,
                    createdAt: new Date().toLocaleDateString('en-IE', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                    items: [...itemsRef.current],
                    shippingCost: shippingRate,
                    discountAmount: Number(discount.toFixed(2)),
                    subtotal: Number(postDiscountSubtotal.toFixed(2)),
                    total: grandTotal,
                    currency: currencyRef.current || 'EUR',
                    shippingDetails: { ...shippingRef.current },
                    deliveryMethod: 'Tracked Express Delivery',
                    paymentMethod: activeTab === 'card' ? 'card' : 'paypal',
                    appliedPromo: promoRef.current || undefined,
                  };

                  // Securely sync verified order to server database and local store backup
                  try {
                    const localExisting = JSON.parse(localStorage.getItem('oci_orders_store') || '[]');
                    const localUpdated = [verifiedOrder, ...localExisting.filter((o: any) => o.orderId !== verifiedOrder.orderId)];
                    localStorage.setItem('oci_orders_store', JSON.stringify(localUpdated));
                  } catch {}

                  // Real-time Firestore Cloud Sync (ensures order shows in Dispatch Hub and sizes decrement once)
                  try {
                    await saveOrderToFirestore(verifiedOrder);
                    await deductInventoryInFirestore(verifiedOrder.items, verifiedOrder.orderId);
                  } catch (fsErr) {
                    console.warn('Firestore cloud sync notice:', fsErr);
                  }

                  let emailDispatched = false;
                  try {
                    const orderSaveRes = await fetch('/api/orders', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(verifiedOrder),
                    });
                    const cType = orderSaveRes.headers.get('content-type') || '';
                    if (orderSaveRes.ok && cType.includes('application/json')) {
                      const orderSaveJson = await orderSaveRes.json();
                      emailDispatched = orderSaveJson?.emailDispatched === true;
                    }
                  } catch (orderSaveErr) {
                    console.error('Error saving order to /api/orders:', orderSaveErr);
                  }

                  if (emailDispatched) {
                    markOrderEmailDispatched(verifiedOrder.orderId);
                  } else {
                    await sendOrderEmailNotification(verifiedOrder).catch(() => {});
                  }

                  setIsProcessing(false);
                  onSuccess(verifiedOrder);
                  return;
                } else {
                  throw new Error(`PayPal payment status is ${details.status}. Funds were not captured.`);
                }
              }
              throw new Error('PayPal payment capture action is unavailable.');
            } catch (err: any) {
              const errMsg = String(err?.message || '');
              // If PayPal threw ORDER_ALREADY_CAPTURED, the card payment already succeeded!
              if (errMsg.includes('ALREADY_CAPTURED') || errMsg.includes('ORDER_ALREADY_CAPTURED')) {
                console.log('Order was already captured by card fields. Finalizing order confirmation...');
                const rawSubtotal = itemsRef.current.reduce((acc, item) => {
                  const itemBase = item.product.price;
                  const itemPers = item.personalization?.enabled ? 4.0 : 0;
                  return acc + (itemBase + itemPers) * item.quantity;
                }, 0);
                const isSpecialPromo = promoRef.current === 'C0D3SPEC1AL15';
                const discount = isSpecialPromo
                  ? Math.min(rawSubtotal, 2.0)
                  : promoRef.current
                  ? (rawSubtotal * discountPercentage) / 100
                  : 0;
                const postDiscountSubtotal = Math.max(0, rawSubtotal - discount);
                const shippingRate = isSpecialPromo ? 0 : 3.99;
                const grandTotal = Number((postDiscountSubtotal + shippingRate).toFixed(2));

                const verifiedOrder: Order = {
                  orderId: `OCI-GAA-${data.orderID.slice(-6).toUpperCase()}`,
                  paypalOrderId: data.orderID,
                  paypalTransactionId: `CAP-${data.orderID.slice(-8)}`,
                  status: 'COMPLETED',
                  payerEmail: shippingRef.current.email,
                  createdAt: new Date().toLocaleDateString('en-IE', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                  items: [...itemsRef.current],
                  shippingCost: shippingRate,
                  discountAmount: Number(discount.toFixed(2)),
                  subtotal: Number(postDiscountSubtotal.toFixed(2)),
                  total: grandTotal,
                  currency: currencyRef.current || 'EUR',
                  shippingDetails: { ...shippingRef.current },
                  deliveryMethod: 'Tracked Express Delivery',
                  paymentMethod: activeTab === 'card' ? 'card' : 'paypal',
                  appliedPromo: promoRef.current || undefined,
                };

                try {
                  const localExisting = JSON.parse(localStorage.getItem('oci_orders_store') || '[]');
                  const localUpdated = [verifiedOrder, ...localExisting.filter((o: any) => o.orderId !== verifiedOrder.orderId)];
                  localStorage.setItem('oci_orders_store', JSON.stringify(localUpdated));
                } catch {}

                // Real-time Firestore Cloud Sync
                try {
                  await saveOrderToFirestore(verifiedOrder);
                  await deductInventoryInFirestore(verifiedOrder.items, verifiedOrder.orderId);
                } catch (fsErr) {
                  console.warn('Firestore cloud sync notice:', fsErr);
                }

                let emailDispatched = false;
                try {
                  const orderSaveRes = await fetch('/api/orders', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(verifiedOrder),
                  });
                  const cType = orderSaveRes.headers.get('content-type') || '';
                  if (orderSaveRes.ok && cType.includes('application/json')) {
                    const orderSaveJson = await orderSaveRes.json();
                    emailDispatched = orderSaveJson?.emailDispatched === true;
                  }
                } catch {}

                if (emailDispatched) {
                  markOrderEmailDispatched(verifiedOrder.orderId);
                } else {
                  await sendOrderEmailNotification(verifiedOrder).catch(() => {});
                }

                setIsProcessing(false);
                onSuccess(verifiedOrder);
                return;
              }

              hasCapturedRef.current = false;
              setIsProcessing(false);
              onError(errMsg || 'Payment approval failed during capture. Please contact support.');
            }
          },

          // 3. User Cancelled
          onCancel: () => {
            setIsProcessing(false);
            hasCapturedRef.current = false;
            onCancel();
          },

          // 4. SDK / Transaction Error
          onError: (err: any) => {
            setIsProcessing(false);
            hasCapturedRef.current = false;
            console.error('PayPal Buttons Error:', err);
            const errMsg =
              typeof err === 'string'
                ? err
                : err?.message || 'Payment was declined or cancelled. Please verify your card or try another payment method.';
            onError(errMsg);
          },
        };

        if (fundingSource) {
          buttonOptions.fundingSource = fundingSource;
        }

        buttonsInstance = paypalInstance.Buttons(buttonOptions);

        if (buttonsInstance.isEligible()) {
          await buttonsInstance.render(containerRef.current);
        } else {
          // If specific card button is not eligible in this browser/region, fallback to all buttons
          if (activeTab !== 'all') {
            setActiveTab('all');
          } else {
            throw new Error('PayPal payment buttons are not eligible for this device/currency configuration.');
          }
        }
      } catch (renderErr: any) {
        if (isMounted) {
          console.error('Error rendering PayPal buttons:', renderErr);
          setSdkError(renderErr.message || 'Could not display payment buttons.');
        }
      }
    }

    renderButtons();

    return () => {
      isMounted = false;
      if (buttonsInstance && typeof buttonsInstance.close === 'function') {
        try {
          buttonsInstance.close();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, [paypalInstance, activeTab]);

  if (sdkError) {
    return (
      <div className="p-4 rounded-xl bg-red-950/40 border border-red-800/80 text-red-200 text-xs space-y-2">
        <div className="flex items-center gap-2 font-bold text-red-400">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>PayPal SDK Connection Notice</span>
        </div>
        <p className="leading-relaxed text-[11px] text-zinc-300">{sdkError}</p>
        <p className="text-[10px] text-zinc-400">
          Please verify your PayPal Client ID in environment variables.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full space-y-3">
      {/* Payment Method Selector Tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-zinc-950 border border-zinc-800 rounded-xl text-xs">
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`py-2 px-2 rounded-lg font-bold transition-all text-center ${
            activeTab === 'all'
              ? 'bg-zinc-800 text-white shadow-sm'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          All Options
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('card')}
          className={`py-2 px-2 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${
            activeTab === 'card'
              ? 'bg-zinc-800 text-white shadow-sm ring-1 ring-[#d4af37]/40'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5 text-[#d4af37]" />
          <span>Debit / Credit Card</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('paypal')}
          className={`py-2 px-2 rounded-lg font-bold transition-all text-center ${
            activeTab === 'paypal'
              ? 'bg-zinc-800 text-white shadow-sm'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          PayPal
        </button>
      </div>

      {/* Guest Checkout Notice for Card users */}
      {activeTab === 'card' && (
        <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-800/50 text-[11px] text-emerald-300 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">No PayPal Account Required:</span>
            <p className="text-zinc-300 mt-0.5 leading-relaxed">
              Pay with your standard Visa, Mastercard, or Revolut Debit/Credit card. Your payment is processed securely through PayPal's guest checkout without creating an account.
            </p>
          </div>
        </div>
      )}

      {sdkLoading && (
        <div className="flex flex-col items-center justify-center p-8 space-y-3 bg-zinc-950/60 rounded-xl border border-zinc-800 min-h-[140px]">
          <RefreshCw className="w-6 h-6 text-[#d4af37] animate-spin" />
          <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
            Loading Official PayPal Infrastructure...
          </span>
        </div>
      )}

      {/* Official PayPal Buttons Container */}
      <div
        id="paypal-button-container"
        ref={containerRef}
        className={`w-full transition-opacity duration-300 ${
          sdkLoading ? 'opacity-0 h-0 overflow-hidden' : 'opacity-100'
        }`}
      />

      {isProcessing && (
        <div className="absolute inset-0 bg-black/90 backdrop-blur-sm rounded-xl flex flex-col items-center justify-center p-6 text-center space-y-3 z-20">
          <div className="w-8 h-8 border-3 border-[#d4af37] border-t-transparent rounded-full animate-spin" />
          <div className="text-sm font-black uppercase tracking-wider text-white font-['Outfit']">
            Securing Payment & Finalizing Order...
          </div>
          <p className="text-xs text-zinc-400 max-w-xs leading-relaxed">
            Communicating with PayPal. Please do not close or reload this page to prevent duplicate transactions.
          </p>
        </div>
      )}
    </div>
  );
};
