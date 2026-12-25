# MikroTik Captive Portal Frontend

React and TypeScript captive-portal page for the MikroTik ISP billing system.

## Features

- Reads the hotspot device IP and MAC from `?ip=...&mac=...` URL parameters
- Loads packages from the portal-management backend
- Supports `TIME` and `DATA` package limits
- Creates a portal session and activates the selected package
- Displays loading, empty, success, and error states
- Responsive package cards for mobile hotspot clients

## Development

Create a local environment file:

```bash
cp .env.example .env
```

The default configuration uses the Vite proxy:

```text
VITE_API_BASE_URL=/api
VITE_ROUTER_ID=1
```

Start the portal-management backend on port `8091`, then run:

```bash
npm install
npm run dev
```

Open the page with hotspot parameters:

```text
http://localhost:5173/?ip=10.5.50.20&mac=AA:BB:CC:DD:EE:FF&routerId=1
```

The `routerId` query parameter overrides `VITE_ROUTER_ID`.

## Serving the Page from the Hotspot

A client cannot open `localhost:5173` because `localhost` refers to the client device. Use an address reachable from the hotspot network, for example:

```text
http://192.168.88.10:5173/?ip=10.5.50.20&mac=AA:BB:CC:DD:EE:FF&routerId=1
```

Replace `192.168.88.10` with the LAN IP of the computer running Vite.

When the Vite server starts, it binds to `0.0.0.0`. The computer running the frontend must also be allowed by RouterOS IP:

```routeros
/ip hotspot walled-garden
add dst-host=192.168.88.10
```

For production, serve the built frontend on an HTTPS host reachable without captive-portal authentication and add that host to the MikroTik walled garden.

Configure the MikroTik hotspot HTML redirect URL to the frontend address. It should receive at least:

- `ip`
- `mac`
- `routerId`
- `link-login` or `link-login-only`
- `dst`

After activation, the frontend stays on the package page and shows **Continue to the internet**.
That button posts the normalized MAC as both the hotspot username and password to the RouterOS login URL.

## API Integration

On load, the frontend requests:

```http
GET /api/packages/router/{routerId}
```

When the user selects **Buy & Connect**, it creates a pending session:

```http
POST /api/portal-sessions
Content-Type: application/json

{
  "clientIp": "10.5.50.20",
  "clientMac": "AA:BB:CC:DD:EE:FF",
  "routerId": 1,
  "packageId": 1
}
```

It then immediately activates it:

```http
POST /api/portal-sessions/{sessionId}/activate
```

Activation creates the RouterOS hotspot user with the normalized MAC address as both username and password.

## Payment Note

The current frontend activates a package immediately after session creation because the payment integration is not yet connected. Before production, replace this flow with a verified payment step and call activation only after payment confirmation.

## Build

```bash
npm run build
npm run lint
```
