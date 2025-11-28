# Order Execution Engine

A high-performance order execution engine with DEX routing, WebSocket status updates, and concurrent order processing.

## Order Type: Market Orders

**Why Market Orders?**

Market orders were chosen as the initial implementation because they provide the simplest execution model while demonstrating all core system capabilities. They execute immediately at the best available price, making them ideal for showcasing DEX routing, WebSocket streaming, and queue management without the complexity of price monitoring or time-based triggers.

**Extension to Other Order Types:**

- **Limit Orders**: Add a price monitoring worker that polls DEX prices at intervals and triggers execution when the target price is reached, reusing the existing routing and execution pipeline.
- **Sniper Orders**: Implement a blockchain event listener that monitors token launches or migrations and automatically triggers execution upon detecting the specified event, leveraging the same DEX routing logic.

## Features

- **DEX Routing**: Automatically compares prices from Raydium and Meteora, routing to the best execution venue
- **WebSocket Updates**: Real-time order status streaming through HTTP → WebSocket upgrade pattern
- **Concurrent Processing**: Handles up to 10 concurrent orders with throughput of 100 orders/minute
- **Retry Logic**: Exponential backoff with up to 3 retry attempts on failures
- **Order Persistence**: PostgreSQL for order history, Redis for active order state

## Order Lifecycle

1. **pending** - Order received and queued
2. **routing** - Comparing DEX prices
3. **building** - Creating transaction
4. **submitted** - Transaction sent to network
5. **confirmed** - Transaction successful (includes txHash)
6. **failed** - Any step fails (includes error details)

## Architecture

```
POST /api/orders/execute
     ↓
  BullMQ Queue
     ↓
Worker (10 concurrent)
     ↓
DEX Router (Raydium/Meteora)
     ↓
WebSocket Updates (via Redis Pub/Sub)
     ↓
PostgreSQL (order history)
```

## Tech Stack

- **Runtime**: Node.js + TypeScript
- **API**: Fastify (with WebSocket support)
- **Queue**: BullMQ + Redis
- **Database**: PostgreSQL (order history) + Redis (active orders)
- **DEX Integration**: Mock implementation with realistic delays

## Setup

### Prerequisites

- Node.js 18+
- Docker & Docker Compose

### Installation

```bash
npm install
```

### Start Infrastructure

```bash
docker-compose up -d
```

This starts:
- PostgreSQL on port 5432
- Redis on port 6379

### Environment Variables

Create a `.env` file:

```bash
cp .env.example .env
```

### Run the Application

Terminal 1 - Start the API server:
```bash
npm run dev
```

Terminal 2 - Start the worker:
```bash
npm run worker
```

## API Usage

### Submit Order

```bash
curl -X POST http://localhost:3000/api/orders/execute \
  -H "Content-Type: application/json" \
  -d '{
    "tokenIn": "SOL",
    "tokenOut": "USDC",
    "amountIn": 100
  }'
```

Response:
```json
{
  "orderId": "550e8400-e29b-41d4-a716-446655440000"
}
```

### Connect to WebSocket for Updates

```javascript
const ws = new WebSocket('ws://localhost:3000/ws/550e8400-e29b-41d4-a716-446655440000');

ws.onmessage = (event) => {
  const update = JSON.parse(event.data);
  console.log(update);
};
```

Example updates:
```json
{"orderId":"...","status":"pending","timestamp":1234567890}
{"orderId":"...","status":"routing","timestamp":1234567891}
{"orderId":"...","status":"building","dex":"raydium","price":0.049,"amountOut":4.9,"timestamp":1234567894}
{"orderId":"...","status":"submitted","timestamp":1234567895}
{"orderId":"...","status":"confirmed","txHash":"0x...","amountOut":4.897,"dex":"raydium","price":0.04897,"timestamp":1234567898}
```

## DEX Router Implementation

The router queries both Raydium and Meteora in parallel, comparing:
- Price execution
- Expected output amount
- Fee structure

The DEX with the higher output amount is automatically selected. All routing decisions are logged for transparency.

**Mock Implementation**: Simulates realistic network delays (1.5-2.5s for quotes, 2-3s for execution) with 2-5% price variance between DEXs and ~5% random transaction failure rate.

## Error Handling

- Failed orders are retried up to 3 times with exponential backoff (1s, 2s, 4s)
- After max retries, order status is set to `failed` with error details persisted
- All failures are logged for post-mortem analysis

## Database Schema

```sql
orders (
  id VARCHAR(255) PRIMARY KEY,
  token_in VARCHAR(255),
  token_out VARCHAR(255),
  amount_in NUMERIC,
  status VARCHAR(50),
  dex_used VARCHAR(50),
  price NUMERIC,
  amount_out NUMERIC,
  tx_hash VARCHAR(255),
  error TEXT,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
)
```

## Performance

- **Concurrency**: 10 simultaneous orders
- **Throughput**: 100 orders/minute
- **Queue**: Redis-backed with persistence
- **WebSocket**: Individual channels per order via Redis Pub/Sub

## Project Structure

```
src/
├── index.ts          # Fastify server + WebSocket handling
├── worker.ts         # BullMQ worker for order processing
├── queue.ts          # Queue configuration
├── db.ts             # PostgreSQL connection and queries
├── redis.ts          # Redis clients (pub/sub)
├── dex.ts            # DEX routing and swap execution
└── types.ts          # TypeScript type definitions
```

## Development

Build:
```bash
npm run build
```

Production:
```bash
npm start
```
