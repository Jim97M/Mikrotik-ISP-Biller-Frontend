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

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || "/api";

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

  React.useEffect(() => {
    const controller = new AbortController();

    async function loadPackages() {
      setLoading(true);
      setLoadError("");

      try {
        const response = await fetch(`${API_BASE_URL}/packages/router/${routerId}`, {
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

  async function buyPackage(pkg: Package) {
    if (!clientIp || !clientMac) {
      setSuccess("");
      setActionError("Hotspot IP and MAC parameters were not detected. Open this page from the MikroTik hotspot.");
      return;
    }

    setSubmittingId(pkg.id);
    setActionError("");
    setSuccess("");

    try {
      const sessionResponse = await fetch(`${API_BASE_URL}/portal-sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientIp,
          clientMac,
          routerId,
          packageId: pkg.id,
        }),
      });

      if (!sessionResponse.ok) {
        throw new Error(await readError(sessionResponse));
      }

      const session = (await sessionResponse.json()) as PortalSession;

      const activationResponse = await fetch(
        `${API_BASE_URL}/portal-sessions/${session.id}/activate`,
        { method: "POST" },
      );

      if (!activationResponse.ok) {
        throw new Error(await readError(activationResponse));
      }

      setSuccess(`${pkg.name} activated successfully. You can now continue to the internet.`);
      setActivated(true);
    } catch (purchaseError) {
      setActionError(purchaseError instanceof Error ? purchaseError.message : "Unable to activate the package");
    } finally {
      setSubmittingId(null);
    }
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
                  onClick={() => buyPackage(pkg)}
                  disabled={!clientIp || !clientMac || submittingId !== null}
                  aria-busy={submittingId === pkg.id}
                >
                  {submittingId === pkg.id ? (
                    <>
                      <span className="button-spinner" />
                      Activating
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
    </div>
  );
}

export default App;
