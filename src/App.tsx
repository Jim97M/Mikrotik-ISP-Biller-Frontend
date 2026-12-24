import "./App.css";

function App() {
  const params = new URLSearchParams(window.location.search);

  const clientIp = params.get("ip");
  const clientMac = params.get("mac");

  return (
    <div className="portal">
      <div className="portal-card">
        <h1>Wi-Fi Portal</h1>

        <p className="subtitle">
          Select a package to get internet access.
        </p>

        <div className="device-info">
          <h2>Connected Device</h2>

          <div className="info-row">
            <span>IP Address</span>
            <strong>{clientIp || "Not detected"}</strong>
          </div>

          <div className="info-row">
            <span>MAC Address</span>
            <strong>{clientMac || "Not detected"}</strong>
          </div>
        </div>

        <div className="packages">
          <h2>Choose a Package</h2>

          <div className="package">
            <div>
              <h3>30 Minutes</h3>
              <p>Internet access for 30 minutes</p>
            </div>

            <strong>KES 10</strong>

            <button>Buy</button>
          </div>

          <div className="package">
            <div>
              <h3>1 Hour</h3>
              <p>Internet access for 1 hour</p>
            </div>

            <strong>KES 20</strong>

            <button>Buy</button>
          </div>

          <div className="package">
            <div>
              <h3>2 Hours</h3>
              <p>Internet access for 2 hours</p>
            </div>

            <strong>KES 30</strong>

            <button>Buy</button>
          </div>

          <div className="package">
            <div>
              <h3>24 Hours</h3>
              <p>Unlimited internet access for 24 hours</p>
            </div>

            <strong>KES 100</strong>

            <button>Buy</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
