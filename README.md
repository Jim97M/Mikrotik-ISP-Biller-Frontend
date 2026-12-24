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
