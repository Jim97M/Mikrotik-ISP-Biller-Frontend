import * as React from "react";
import "./App.css";

interface Package {
  id: number;
  name: string;
  type: "TIME" | "DATA";
  limitValue: number;
  price: number;
  mikrotikProfile: string;
  routerId: number;
}

interface PortalSession {
  id: number;
  status: string;
}

interface PaymentResponse {
  id: string;
  status: "PENDING" | "COMPLETED" | "FAILED" | "CANCELLED" | "EXPIRED";
  failureMessage?: string;
  checkoutRequestId?: string;
}

const PORTAL_API_BASE_URL =
  (import.meta.env.VITE_PORTAL_API_BASE_URL as string | undefined) || "/api";
const PAYMENT_API_BASE_URL =
  (import.meta.env.VITE_PAYMENT_API_BASE_URL as string | undefined) || "/api/payments";

function formatLimit(type: Package["type"], limitValue: number) {
  if (type === "DATA") {
    if (limitValue >= 1024 ** 3) {
      const gigabytes = limitValue / 1024 ** 3;
      return `${gigabytes.toLocaleString(undefined, { maximumFractionDigits: 1 })} GB`;
    }

    if (limitValue >= 1024 ** 2) {
      const megabytes = limitValue / 1024 ** 2;
      return `${megabytes.toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`;
    }

    return `${limitValue} bytes`;
  }

  if (limitValue >= 86400) {
    return `${Math.round(limitValue / 86400)} Day${limitValue >= 172800 ? "s" : ""}`;
  }

  if (limitValue >= 3600) {
    const hours = limitValue / 3600;
    return `${hours.toLocaleString(undefined, { maximumFractionDigits: 1 })} Hour${hours === 1 ? "" : "s"}`;
  }

  if (limitValue >= 60) {
    const minutes = limitValue / 60;
    return `${minutes.toLocaleString(undefined, { maximumFractionDigits: 1 })} Minute${minutes === 1 ? "" : "s"}`;
  }

  return `${limitValue} Seconds`;
}

function normalizeMac(clientMac: string) {
  return clientMac.replace(/[:.-]/g, "").toUpperCase();
}

function submitHotspotLogin(linkLogin: string, clientMac: string, destination: string) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = linkLogin;

  const fields: Record<string, string> = {
    username: normalizeMac(clientMac),
    password: normalizeMac(clientMac),
  };

  if (destination) fields.dst = destination;

  Object.entries(fields).forEach(([name, value]) => {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  });

  document.body.appendChild(form);
  form.submit();
}

function App() {
  const params = new URLSearchParams(window.location.search);
  const clientIp = params.get("ip")?.trim() || "";
  const clientMac = params.get("mac")?.trim() || "";
  const linkLogin =
    params.get("link-login")
    || params.get("link-login-only")
    || params.get("linkLogin")
    || params.get("linkLoginOnly")
    || "";
  const destination =
    params.get("dst")
    || params.get("link-orig")
    || params.get("dst-link")
    || "";
  const routerId = Number(
    params.get("routerId")
      || params.get("router_id")
      || (import.meta.env.VITE_ROUTER_ID as string | undefined)
      || "1",
  );

  const [packages, setPackages] = React.useState<Package[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [submittingId, setSubmittingId] = React.useState<number | null>(null);
  const [loadError, setLoadError] = React.useState("");
  const [actionError, setActionError] = React.useState("");
  const [success, setSuccess] = React.useState("");
  const [activated, setActivated] = React.useState(false);
  const [selectedPackage, setSelectedPackage] = React.useState<Package | null>(null);
  const [phoneNumber, setPhoneNumber] = React.useState("");
  const [paymentPending, setPaymentPending] = React.useState(false);

  React.useEffect(() => {
    const controller = new AbortController();

    async function loadPackages() {
      setLoading(true);
      setLoadError("");

      try {
        const response = await fetch(`${PORTAL_API_BASE_URL}/packages/router/${routerId}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Unable to load packages (${response.status})`);
        }

        setPackages(await response.json());
      } catch (loadError) {
        if (loadError instanceof DOMException && loadError.name === "AbortError") return;
        setLoadError(loadError instanceof Error ? loadError.message : "Unable to load packages");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadPackages();
    return () => controller.abort();
  }, [routerId]);

  async function readError(response: Response) {
    try {
      const body = await response.json();
      return body.message || `Request failed (${response.status})`;
    } catch {
      return `Request failed (${response.status})`;
    }
  }

  async function openPayment(pkg: Package) {
    if (!clientIp || !clientMac) {
      setSuccess("");
      setActionError("Hotspot IP and MAC parameters were not detected. Open this page from the MikroTik hotspot.");
      return;
    }

    setActionError("");
    setSuccess("");
    setSelectedPackage(pkg);
  }

  async function initiatePayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPackage) return;

    setSubmittingId(selectedPackage.id);
    setPaymentPending(true);
    setActionError("");
    setSuccess("");

    try {
      const sessionResponse = await fetch(`${PORTAL_API_BASE_URL}/portal-sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientIp,
          clientMac,
          routerId,
          packageId: selectedPackage.id,
        }),
      });

      if (!sessionResponse.ok) {
        throw new Error(await readError(sessionResponse));
      }

      const session = (await sessionResponse.json()) as PortalSession;

      const paymentResponse = await fetch(`${PAYMENT_API_BASE_URL}/stk-push`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portalSessionId: session.id,
          packageId: selectedPackage.id,
          routerId,
          amount: selectedPackage.price,
          phoneNumber,
        }),
      });

      if (!paymentResponse.ok) {
        throw new Error(await readError(paymentResponse));
      }

      const payment = (await paymentResponse.json()) as PaymentResponse;
      if (payment.status === "FAILED") {
        throw new Error(payment.failureMessage || "M-Pesa payment could not be started");
      }

      setSuccess("Check your phone and enter your M-Pesa PIN.");
      await waitForPayment(payment.id, session.id);
    } catch (purchaseError) {
      setActionError(purchaseError instanceof Error ? purchaseError.message : "Unable to start M-Pesa payment");
      setPaymentPending(false);
    } finally {
      setSubmittingId(null);
    }
  }

  async function waitForPayment(paymentId: string, sessionId: number) {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 3000));

      const paymentResponse = await fetch(`${PAYMENT_API_BASE_URL}/${paymentId}`);
      if (!paymentResponse.ok) continue;

      const payment = (await paymentResponse.json()) as PaymentResponse;
      if (payment.status === "COMPLETED") {
        for (let sessionAttempt = 0; sessionAttempt < 20; sessionAttempt += 1) {
          const sessionResponse = await fetch(`${PORTAL_API_BASE_URL}/portal-sessions/${sessionId}`);
          if (sessionResponse.ok) {
            const session = await sessionResponse.json();
            if (session.status === "ACTIVE") {
              setPaymentPending(false);
              setSelectedPackage(null);
              setSuccess("Payment confirmed and internet access activated.");
              setActivated(true);
              return;
            }
          }
          await new Promise((resolve) => window.setTimeout(resolve, 1000));
        }
        setPaymentPending(false);
        setSuccess("Payment confirmed. MikroTik activation is in progress.");
        return;
      }

      if (payment.status === "FAILED" || payment.status === "CANCELLED" || payment.status === "EXPIRED") {
        setPaymentPending(false);
        throw new Error(payment.failureMessage || "M-Pesa payment was not completed");
      }
    }

    setPaymentPending(false);
    throw new Error("Payment confirmation timed out. Check payment status and try again.");
  }

  return (
    <div className="portal">
      <div className="portal-card">
        <header className="portal-header">
          <div className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div>
            <p className="eyebrow">Guest internet</p>
            <h1>Choose your access</h1>
          </div>
        </header>

        <div className="device-info">
          <div className="device-heading">
            <h2>Connected device</h2>
            <span className={clientIp && clientMac ? "status-dot connected" : "status-dot"} />
          </div>
          <div className="info-row">
            <span>IP address</span>
            <strong>{clientIp || "Not detected"}</strong>
          </div>
          <div className="info-row">
            <span>MAC address</span>
            <strong>{clientMac || "Not detected"}</strong>
          </div>
        </div>

        <div className="packages">
          <div className="packages-heading">
            <h2>Available packages</h2>
            <span>{packages.length} options</span>
          </div>

          {loading && (
            <div className="loading-state" role="status">
              <span className="spinner" />
              Loading packages...
            </div>
          )}

          {!loading && loadError && (
            <div className="message error-message" role="alert">
              <span>{loadError}</span>
              <button type="button" onClick={() => window.location.reload()}>
                Retry
              </button>
            </div>
          )}

          {!loading && !loadError && packages.length === 0 && (
            <div className="empty-state">
              <strong>No packages available</strong>
              <span>Ask the network administrator to add packages for this router.</span>
            </div>
          )}

          {!loading && packages.map((pkg) => (
            <article className="package" key={pkg.id}>
              <div className="package-main">
                <div className="package-name-row">
                  <h3>{pkg.name}</h3>
                  <span className="package-type">{pkg.type}</span>
                </div>
                <p>{formatLimit(pkg.type, pkg.limitValue)} of internet access</p>
              </div>
              <div className="package-action">
                <strong className="package-price">KES {pkg.price.toLocaleString()}</strong>
                <button
                  type="button"
                  onClick={() => openPayment(pkg)}
                  disabled={!clientIp || !clientMac || submittingId !== null}
                  aria-busy={submittingId === pkg.id}
                >
                  {submittingId === pkg.id ? (
                    <>
                      <span className="button-spinner" />
                      Processing
                    </>
                  ) : "Buy & Connect"}
                </button>
              </div>
            </article>
          ))}

          {actionError && (
            <div className="message error-message" role="alert">
              {actionError}
            </div>
          )}

          {success && (
            <div className="message success-message" role="status">
              {success}
            </div>
          )}

          {activated && linkLogin && (
            <button
              className="continue-button"
              type="button"
              onClick={() => submitHotspotLogin(linkLogin, clientMac, destination)}
            >
              Continue to the internet
            </button>
          )}
        </div>
      </div>

      {selectedPackage && (
        <div className="payment-overlay" role="presentation">
          <div className="payment-modal" role="dialog" aria-modal="true" aria-labelledby="payment-title">
            <button
              className="modal-close"
              type="button"
              aria-label="Close payment dialog"
              onClick={() => {
                if (!paymentPending) {
                  setSelectedPackage(null);
                  setPhoneNumber("");
                }
              }}
            >
              ×
            </button>

            <p className="eyebrow">M-Pesa payment</p>
            <h2 id="payment-title">{selectedPackage.name}</h2>
            <p className="payment-summary">
              {formatLimit(selectedPackage.type, selectedPackage.limitValue)} internet access
              <strong>KES {selectedPackage.price.toLocaleString()}</strong>
            </p>

            <form onSubmit={initiatePayment}>
              <label htmlFor="phone-number">M-Pesa phone number</label>
              <input
                id="phone-number"
                name="phoneNumber"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="0712 345 678"
                value={phoneNumber}
                onChange={(event) => setPhoneNumber(event.target.value)}
                disabled={paymentPending}
                required
              />
              <small>Use a Safaricom number registered with M-Pesa.</small>

              {actionError && (
                <div className="modal-error" role="alert">
                  {actionError}
                </div>
              )}

              {paymentPending ? (
                <div className="payment-progress" role="status">
                  <span className="spinner" />
                  Waiting for M-Pesa confirmation...
                </div>
              ) : (
                <button className="pay-button" type="submit">
                  Pay KES {selectedPackage.price.toLocaleString()}
                </button>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
